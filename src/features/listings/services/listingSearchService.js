const { Listing, LISTING_STATUS, AVAILABILITY, LISTING_TYPE } = require('../models/listingModel');
const { UserAddress } = require('../../addresses/models/addressModel');

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const publicFilter = () => ({
  deletedAt: null,
  status: LISTING_STATUS.PUBLISHED,
  moderationStatus: 'approved',
  $or: [
    { listingType: LISTING_TYPE.RENT, availability: { $in: [AVAILABILITY.AVAILABLE, AVAILABILITY.RESERVED] } },
    { listingType: { $in: [LISTING_TYPE.SALE, LISTING_TYPE.BOTH] }, availability: AVAILABILITY.AVAILABLE },
  ],
});

const applyCommonFilters = async (filter, query) => {
  if (query.category) filter.category = query.category;
  if (query.subcategory) filter.subcategory = query.subcategory;
  if (query.listingType) {
    filter.listingType = query.listingType === 'both' ? 'both' : { $in: [query.listingType, 'both'] };
  }
  if (query.size) filter.size = String(query.size).toLowerCase();
  if (query.color) filter.color = String(query.color).toLowerCase();
  if (query.condition) filter.condition = query.condition;
  if (query.gender) filter.gender = String(query.gender).toLowerCase();
  if (query.occasion) filter.occasion = String(query.occasion).toLowerCase();

  if (query.minPrice != null || query.maxPrice != null) {
    const range = {};
    if (query.minPrice != null) range.$gte = query.minPrice;
    if (query.maxPrice != null) range.$lte = query.maxPrice;
    filter.$and = [...(filter.$and || []), { $or: [{ salePrice: range }, { rentalPrice: range }] }];
  }

  if (query.q) {
    const tokens = String(query.q)
      .split(/\s+/)
      .map((token) => token.trim())
      .filter(Boolean);
    if (tokens.length) {
      filter.$and = [
        ...(filter.$and || []),
        ...tokens.map((token) => ({
          $or: [
            { title: { $regex: escapeRegex(token), $options: 'i' } },
            { description: { $regex: escapeRegex(token), $options: 'i' } },
          ],
        })),
      ];
    }
  }

  if (query.city || query.area) {
    const addressFilter = {};
    if (query.city) addressFilter.city = new RegExp(`^${escapeRegex(query.city)}$`, 'i');
    if (query.area) addressFilter.area = new RegExp(`^${escapeRegex(query.area)}$`, 'i');
    const addressIds = await UserAddress.find(addressFilter).distinct('_id');
    filter.address = { $in: addressIds };
  }

  if (query.rentalStart && query.rentalEnd) {
    const availabilityService = require('../../availability/services/availabilityService');
    const blockedIds = await availabilityService.unavailableListingIdsForRange(query.rentalStart, query.rentalEnd);
    if (blockedIds.length) filter._id = { $nin: blockedIds };
    filter.listingType = filter.listingType || { $in: [LISTING_TYPE.RENT, LISTING_TYPE.BOTH] };
  }

  return filter;
};

const sortSpec = (sort) => {
  if (sort === 'price_asc') return { salePrice: 1, rentalPrice: 1, publishedAt: -1 };
  if (sort === 'price_desc') return { salePrice: -1, rentalPrice: -1, publishedAt: -1 };
  return { publishedAt: -1, createdAt: -1 };
};

const paginate = async (filter, query) => {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Listing.find(filter)
      .sort(sortSpec(query.sort))
      .skip(skip)
      .limit(limit)
      .populate('owner', 'fullName')
      .populate('address', 'city area'),
    Listing.countDocuments(filter),
  ]);

  return {
    items,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  };
};

const searchPublic = async (query = {}) => paginate(await applyCommonFilters(publicFilter(), query), query);

const listFeatured = (query = {}) =>
  paginate({ ...publicFilter(), isFeatured: true }, { ...query, sort: query.sort || 'recent' });

const listRecent = (query = {}) => paginate(publicFilter(), { ...query, sort: 'recent' });

const listByCategory = async (categoryId, query = {}) =>
  paginate(await applyCommonFilters({ ...publicFilter(), category: categoryId }, query), query);

module.exports = {
  publicFilter,
  searchPublic,
  listFeatured,
  listRecent,
  listByCategory,
  paginate,
  applyCommonFilters,
};
