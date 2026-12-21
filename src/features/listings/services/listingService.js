const APIError = require('../../../utils/apiError');
const { IDENTITY_STATUS } = require('../../auth/models/authModels');
const { recordAudit } = require('../../auth/services/authService');
const { assertActionAllowed } = require('../../identity/services/identityPolicy');
const Category = require('../../category/models/categoryModel');
const { UserAddress } = require('../../addresses/models/addressModel');
const { validateListingAttributes } = require('../../attributes/services/attributeService');
const { ListingImage } = require('../../listing-images/models/listingImageModel');
const { listActiveImages } = require('../../listing-images/services/listingImageService');
const { runGeminiReview } = require('../../moderation/services/moderationService');
const {
  Listing,
  LISTING_STATUS,
  MODERATION_STATUS,
} = require('../models/listingModel');
const { ListingChangeLog } = require('../models/listingChangeLogModel');
const { normalizePricing } = require('./listingPricing');
const { canOwnerEdit, requiresReReview } = require('./listingLifecycle');
const listingSearchService = require('./listingSearchService');

const logChange = async (listingId, actor, action, changes) => {
  await ListingChangeLog.create({
    listing: listingId,
    actorId: actor?.id || actor?._id || null,
    actorType: actor?.type || 'user',
    action,
    changes,
  });
};

const extractIndexedAttributes = (attributes) => ({
  size: attributes.size || null,
  color: attributes.color || null,
  gender: attributes.gender || attributes.target_audience || null,
  occasion: attributes.occasion || null,
  brand: attributes.brand || null,
});

const assertCategories = async (categoryId, subcategoryId) => {
  const category = await Category.findOne({ _id: categoryId, isActive: true, deletedAt: null });
  if (!category) throw new APIError('errors.categoryNotFound', 404, { id: categoryId });
  if (category.parent) throw new APIError('errors.listingCategoryMustBeRoot', 400);

  if (!subcategoryId) return { category, subcategory: null };

  const subcategory = await Category.findOne({ _id: subcategoryId, isActive: true, deletedAt: null });
  if (!subcategory) throw new APIError('errors.categoryNotFound', 404, { id: subcategoryId });
  if (String(subcategory.parent) !== String(category._id)) {
    throw new APIError('errors.listingSubcategoryMismatch', 400);
  }
  return { category, subcategory };
};

const assertAddressOwnership = async (userId, addressId) => {
  if (!addressId) return null;
  const address = await UserAddress.findOne({ _id: addressId, user: userId });
  if (!address) throw new APIError('errors.addressNotFound', 404);
  return address;
};

const assertPhysicalItemAvailable = async (ownerId, physicalItemKey, excludeId) => {
  const existing = await Listing.findOne({
    owner: ownerId,
    physicalItemKey,
    deletedAt: null,
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  }).select('_id');
  if (existing) throw new APIError('errors.listingDuplicateItem', 409);
};

const loadOwnedListing = async (listingId, userId) => {
  const listing = await Listing.findOne({ _id: listingId, deletedAt: null });
  if (!listing) throw new APIError('errors.listingNotFound', 404, { id: listingId });
  if (String(listing.owner) !== String(userId)) throw new APIError('errors.listingForbidden', 403);
  return listing;
};

const assertReadyForReview = async (listing) => {
  const imageCount = await ListingImage.countDocuments({ listing: listing._id, deletedAt: null });
  if (!imageCount) throw new APIError('errors.listingImagesRequired', 400);
  normalizePricing(listing);
  await validateListingAttributes(listing.category, listing.subcategory, Object.fromEntries(listing.attributes || []));
};

const submitForReview = async (listing, user, meta) => {
  assertActionAllowed(user, 'publish_listing');
  if (![LISTING_STATUS.DRAFT, LISTING_STATUS.REJECTED, LISTING_STATUS.PENDING_REVIEW].includes(listing.status)) {
    throw new APIError('errors.listingCannotSubmit', 409);
  }

  await assertReadyForReview(listing);
  listing.status = LISTING_STATUS.PENDING_REVIEW;
  listing.moderationStatus = MODERATION_STATUS.PENDING;
  listing.rejectionReason = null;
  listing.submittedAt = new Date();
  listing.publishedAt = null;
  await listing.save();

  await logChange(listing._id, { id: user._id, type: 'user' }, 'listing.submitted', {
    status: listing.status,
  });
  await recordAudit(meta, {
    actorId: user._id,
    action: 'listing.submitted',
    targetType: 'listing',
    targetId: listing._id,
  });

  await runGeminiReview(listing);
  return Listing.findById(listing._id);
};

const createListing = async (user, payload, meta) => {
  assertActionAllowed(user, 'save_listing_draft');
  await assertCategories(payload.categoryId, payload.subcategoryId);
  await assertAddressOwnership(user._id, payload.addressId);
  await assertPhysicalItemAvailable(user._id, payload.physicalItemKey);

  const attributes = await validateListingAttributes(
    payload.categoryId,
    payload.subcategoryId,
    payload.attributes || {}
  );
  const pricing = normalizePricing(payload);

  let listing;
  try {
    listing = await Listing.create({
      owner: user._id,
      physicalItemKey: payload.physicalItemKey,
      category: payload.categoryId,
      subcategory: payload.subcategoryId || null,
      title: payload.title,
      description: payload.description,
      attributes,
      ...extractIndexedAttributes(attributes),
      condition: payload.condition,
      ...pricing,
      address: payload.addressId || null,
      status: LISTING_STATUS.DRAFT,
      moderationStatus: MODERATION_STATUS.PENDING,
    });
  } catch (err) {
    if (err?.code === 11000) throw new APIError('errors.listingDuplicateItem', 409);
    throw err;
  }

  await logChange(listing._id, { id: user._id, type: 'user' }, 'listing.created', { status: listing.status });
  await recordAudit(meta, {
    actorId: user._id,
    action: 'listing.created',
    targetType: 'listing',
    targetId: listing._id,
  });

  if (payload.submitForReview) {
    if (user.identityVerificationStatus !== IDENTITY_STATUS.VERIFIED) {
      throw new APIError('errors.identityVerificationRequired', 403);
    }
    listing = await submitForReview(listing, user, meta);
  }

  return listing;
};

const updateListing = async (user, listingId, payload, meta) => {
  const listing = await loadOwnedListing(listingId, user._id);
  if (!canOwnerEdit(listing)) throw new APIError('errors.listingNotEditable', 409);

  const nextCategory = payload.categoryId || listing.category;
  const nextSubcategory = payload.subcategoryId !== undefined ? payload.subcategoryId : listing.subcategory;
  if (payload.categoryId || payload.subcategoryId !== undefined) {
    await assertCategories(nextCategory, nextSubcategory);
  }
  if (payload.addressId !== undefined) await assertAddressOwnership(user._id, payload.addressId);
  if (payload.physicalItemKey) {
    await assertPhysicalItemAvailable(user._id, payload.physicalItemKey, listing._id);
  }

  const merged = {
    listingType: payload.listingType || listing.listingType,
    salePrice: payload.salePrice !== undefined ? payload.salePrice : listing.salePrice,
    rentalPrice: payload.rentalPrice !== undefined ? payload.rentalPrice : listing.rentalPrice,
    currency: payload.currency !== undefined ? payload.currency : listing.currency,
  };
  const pricing = normalizePricing(merged);

  let attributes = Object.fromEntries(listing.attributes || []);
  if (payload.attributes || payload.categoryId || payload.subcategoryId !== undefined) {
    attributes = await validateListingAttributes(nextCategory, nextSubcategory, payload.attributes || attributes);
  }

  const changedFields = [];
  const assign = (field, value) => {
    if (value !== undefined && String(listing[field]) !== String(value)) {
      listing[field] = value;
      changedFields.push(field);
    }
  };

  assign('physicalItemKey', payload.physicalItemKey);
  assign('category', payload.categoryId);
  if (payload.subcategoryId !== undefined) assign('subcategory', payload.subcategoryId);
  assign('title', payload.title);
  assign('description', payload.description);
  assign('condition', payload.condition);
  assign('listingType', pricing.listingType);
  assign('salePrice', pricing.salePrice);
  assign('rentalPrice', pricing.rentalPrice);
  assign('currency', pricing.currency);
  if (payload.addressId !== undefined) assign('address', payload.addressId);
  if (payload.attributes || payload.categoryId || payload.subcategoryId !== undefined) {
    listing.attributes = attributes;
    Object.assign(listing, extractIndexedAttributes(attributes));
    changedFields.push('attributes');
  }

  if (requiresReReview(listing, changedFields) || payload.submitForReview) {
    if (payload.submitForReview || listing.status !== LISTING_STATUS.DRAFT) {
      await listing.save();
      return submitForReview(listing, user, meta);
    }
  }

  await listing.save();
  await logChange(listing._id, { id: user._id, type: 'user' }, 'listing.updated', { fields: changedFields });
  await recordAudit(meta, {
    actorId: user._id,
    action: 'listing.updated',
    targetType: 'listing',
    targetId: listing._id,
    metadata: { fields: changedFields },
  });
  return listing;
};

const archiveListing = async (user, listingId, meta) => {
  const listing = await loadOwnedListing(listingId, user._id);
  listing.status = LISTING_STATUS.ARCHIVED;
  listing.deletedAt = new Date();
  listing.availability = 'unavailable';
  await listing.save();
  await logChange(listing._id, { id: user._id, type: 'user' }, 'listing.archived', {});
  await recordAudit(meta, {
    actorId: user._id,
    action: 'listing.archived',
    targetType: 'listing',
    targetId: listing._id,
  });
  return listing;
};

const pauseListing = async (user, listingId, meta) => {
  const listing = await loadOwnedListing(listingId, user._id);
  if (listing.status !== LISTING_STATUS.PUBLISHED) throw new APIError('errors.listingCannotPause', 409);
  listing.status = LISTING_STATUS.PAUSED;
  await listing.save();
  await recordAudit(meta, {
    actorId: user._id,
    action: 'listing.paused',
    targetType: 'listing',
    targetId: listing._id,
  });
  return listing;
};

const resumeListing = async (user, listingId, meta) => {
  const listing = await loadOwnedListing(listingId, user._id);
  if (listing.status !== LISTING_STATUS.PAUSED) throw new APIError('errors.listingCannotResume', 409);
  if (listing.moderationStatus !== MODERATION_STATUS.APPROVED) {
    throw new APIError('errors.listingNeedsReview', 409);
  }
  assertActionAllowed(user, 'publish_listing');
  listing.status = LISTING_STATUS.PUBLISHED;
  await listing.save();
  await recordAudit(meta, {
    actorId: user._id,
    action: 'listing.resumed',
    targetType: 'listing',
    targetId: listing._id,
  });
  return listing;
};

const getPublicListing = async (id) => {
  const listing = await Listing.findOne({ _id: id, ...listingSearchService.publicFilter() })
    .populate('owner', 'fullName')
    .populate('address', 'city area');
  if (!listing) throw new APIError('errors.listingNotFound', 404, { id });
  const images = await listActiveImages(listing._id);
  return { listing, images };
};

const getOwnerListing = async (user, id) => {
  const listing = await loadOwnedListing(id, user._id);
  await listing.populate('owner', 'fullName');
  await listing.populate('address', 'city area');
  const images = await listActiveImages(listing._id);
  return { listing, images };
};

const listMine = async (user, query) => {
  const filter = { owner: user._id, deletedAt: null };
  if (query.status) filter.status = query.status;
  const page = query.page || 1;
  const limit = query.limit || 20;
  const [items, total] = await Promise.all([
    Listing.find(filter)
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('address', 'city area'),
    Listing.countDocuments(filter),
  ]);
  return { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 } };
};

const listAdmin = async (query) => {
  const filter = { deletedAt: null };
  if (query.status) filter.status = query.status;
  if (query.moderationStatus) filter.moderationStatus = query.moderationStatus;
  return listingSearchService.paginate(filter, query);
};

const getAdminListing = async (id) => {
  const listing = await Listing.findOne({ _id: id, deletedAt: null })
    .populate('owner', 'fullName')
    .populate('address', 'city area');
  if (!listing) throw new APIError('errors.listingNotFound', 404, { id });
  const images = await ListingImage.find({ listing: listing._id, deletedAt: null }).sort({ sortOrder: 1 });
  return { listing, images };
};

module.exports = {
  createListing,
  updateListing,
  archiveListing,
  submitForReview,
  pauseListing,
  resumeListing,
  getPublicListing,
  getOwnerListing,
  listMine,
  listAdmin,
  getAdminListing,
  loadOwnedListing,
};
