const APIError = require('../../../utils/apiError');
const { Listing } = require('../../listings/models/listingModel');
const { Favorite } = require('../models/favoriteModel');
const listingSearchService = require('../../listings/services/listingSearchService');
const { listActiveImages } = require('../../listing-images/services/listingImageService');
const { toPublicListing } = require('../../listings/services/listingSerializer');

const addFavorite = async (user, listingId) => {
  const listing = await Listing.findOne({ _id: listingId, deletedAt: null });
  if (!listing) throw new APIError('errors.listingNotFound', 404, { id: listingId });

  try {
    await Favorite.create({ user: user._id, listing: listing._id });
  } catch (err) {
    if (err?.code === 11000) throw new APIError('errors.favoriteAlreadyExists', 409);
    throw err;
  }
  return { listingId: String(listing._id), favorited: true };
};

const removeFavorite = async (user, listingId) => {
  const deleted = await Favorite.findOneAndDelete({ user: user._id, listing: listingId });
  if (!deleted) throw new APIError('errors.favoriteNotFound', 404);
  return { listingId: String(listingId), favorited: false };
};

const getStatus = async (user, listingId) => {
  const exists = await Favorite.exists({ user: user._id, listing: listingId });
  return { listingId: String(listingId), favorited: Boolean(exists) };
};

const listFavorites = async (user, query = {}) => {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const filter = { user: user._id };
  const [rows, total] = await Promise.all([
    Favorite.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate({
        path: 'listing',
        populate: [
          { path: 'owner', select: 'fullName' },
          { path: 'address', select: 'city area' },
        ],
      }),
    Favorite.countDocuments(filter),
  ]);

  const items = [];
  for (const row of rows) {
    if (!row.listing) continue;
    const listing = row.listing;
    const images = await listActiveImages(listing._id);
    const isPublic = Boolean(
      await Listing.exists({ _id: listing._id, ...listingSearchService.publicFilter() })
    );
    items.push({
      id: String(row._id),
      createdAt: row.createdAt,
      available: isPublic,
      listing: {
        ...toPublicListing(listing, images),
        availabilityStatus: isPublic ? 'available' : listing.status,
      },
    });
  }

  return { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 } };
};

module.exports = { addFavorite, removeFavorite, getStatus, listFavorites };
