const crypto = require('crypto');
const mongoose = require('mongoose');
const APIError = require('../../../utils/apiError');
const { getStorageProvider } = require('../../../services/storage');
const { Listing, LISTING_STATUS } = require('../../listings/models/listingModel');
const { ListingImage } = require('../models/listingImageModel');
const { processListingImage } = require('./imageProcessor');

const maxImages = () => {
  const value = Number(process.env.LISTING_MAX_IMAGES);
  return Number.isFinite(value) && value > 0 ? value : 10;
};

const orphanTtlMs = () => {
  const hours = Number(process.env.ORPHAN_IMAGE_TTL_HOURS);
  return (Number.isFinite(hours) && hours > 0 ? hours : 24) * 60 * 60 * 1000;
};

const listActiveImages = (listingId) =>
  ListingImage.find({ listing: listingId, deletedAt: null }).sort({ sortOrder: 1, createdAt: 1 });

const listActiveImagesByListingIds = async (listingIds) => {
  if (!listingIds?.length) return new Map();
  const images = await ListingImage.find({ listing: { $in: listingIds }, deletedAt: null }).sort({
    sortOrder: 1,
    createdAt: 1,
  });
  const byListing = new Map();
  for (const image of images) {
    const key = String(image.listing);
    const current = byListing.get(key) || [];
    current.push(image);
    byListing.set(key, current);
  }
  return byListing;
};

const assertOwnerListing = async (listingId, userId) => {
  const listing = await Listing.findOne({ _id: listingId, deletedAt: null });
  if (!listing) throw new APIError('errors.listingNotFound', 404, { id: listingId });
  if (String(listing.owner) !== String(userId)) throw new APIError('errors.listingForbidden', 403);
  if ([LISTING_STATUS.SOLD, LISTING_STATUS.ARCHIVED].includes(listing.status)) {
    throw new APIError('errors.listingNotEditable', 409);
  }
  return listing;
};

const markListingForReviewIfNeeded = async (listing) => {
  if ([LISTING_STATUS.PUBLISHED, LISTING_STATUS.PAUSED, LISTING_STATUS.REJECTED].includes(listing.status)) {
    listing.status = LISTING_STATUS.PENDING_REVIEW;
    listing.moderationStatus = 'pending';
    listing.rejectionReason = null;
    listing.publishedAt = null;
    await listing.save();
  }
};

const uploadImages = async (listingId, user, files) => {
  const listing = await assertOwnerListing(listingId, user._id);
  if (!files?.length) throw new APIError('errors.listingImagesRequired', 400);

  const existingCount = await ListingImage.countDocuments({ listing: listing._id, deletedAt: null });
  if (existingCount + files.length > maxImages()) {
    throw new APIError('errors.listingImagesLimit', 400, { max: maxImages() });
  }

  const storage = getStorageProvider();
  const created = [];

  for (const [index, file] of files.entries()) {
    const processed = await processListingImage(file);
    const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${processed.extension}`;
    const uploaded = await storage.upload({
      buffer: processed.buffer,
      folder: 'listings',
      filename,
      mimeType: processed.mimeType,
    });

    const image = await ListingImage.create({
      listing: listing._id,
      owner: user._id,
      storageProvider: uploaded.storageProvider,
      storageKey: uploaded.storageKey,
      url: uploaded.url,
      mimeType: processed.mimeType,
      size: processed.size,
      width: processed.width,
      height: processed.height,
      sortOrder: existingCount + index,
      isPrimary: existingCount === 0 && index === 0,
      moderationStatus: 'pending',
    });
    created.push(image);
  }

  await markListingForReviewIfNeeded(listing);
  return created;
};

const deleteImage = async (listingId, imageId, user) => {
  const listing = await assertOwnerListing(listingId, user._id);
  const image = await ListingImage.findOne({ _id: imageId, listing: listing._id, deletedAt: null });
  if (!image) throw new APIError('errors.listingImageNotFound', 404);

  image.deletedAt = new Date();
  image.isPrimary = false;
  await image.save();

  const remaining = await listActiveImages(listing._id);
  if (remaining.length && !remaining.some((item) => item.isPrimary)) {
    remaining[0].isPrimary = true;
    await remaining[0].save();
  }

  await markListingForReviewIfNeeded(listing);

  try {
    await getStorageProvider().delete(image.storageKey);
  } catch (_err) {
    // Keep DB state consistent even if remote deletion is delayed; cleanup job can retry.
  }

  return remaining;
};

const reorderImages = async (listingId, user, orderedIds) => {
  const listing = await assertOwnerListing(listingId, user._id);
  const images = await listActiveImages(listing._id);
  if (orderedIds.length !== images.length) throw new APIError('errors.listingImageOrderInvalid', 400);

  const currentIds = new Set(images.map((image) => String(image._id)));
  if (orderedIds.some((id) => !currentIds.has(String(id)))) {
    throw new APIError('errors.listingImageOrderInvalid', 400);
  }

  await Promise.all(
    orderedIds.map((id, index) => ListingImage.updateOne({ _id: id }, { $set: { sortOrder: index } }))
  );
  return listActiveImages(listing._id);
};

const setPrimaryImage = async (listingId, imageId, user) => {
  const listing = await assertOwnerListing(listingId, user._id);
  const image = await ListingImage.findOne({ _id: imageId, listing: listing._id, deletedAt: null });
  if (!image) throw new APIError('errors.listingImageNotFound', 404);

  await ListingImage.updateMany({ listing: listing._id, deletedAt: null }, { $set: { isPrimary: false } });
  image.isPrimary = true;
  await image.save();
  return listActiveImages(listing._id);
};

const cleanupOrphanImages = async () => {
  if (mongoose.connection.readyState !== 1) return;
  const cutoff = new Date(Date.now() - orphanTtlMs());
  const orphans = await ListingImage.find({
    deletedAt: null,
    listing: null,
    createdAt: { $lte: cutoff },
  });

  const storage = getStorageProvider();
  for (const image of orphans) {
    image.deletedAt = new Date();
    await image.save();
    try {
      await storage.delete(image.storageKey);
    } catch (_err) {
      // Retry on the next cleanup run.
    }
  }
  return orphans.length;
};

module.exports = {
  listActiveImages,
  listActiveImagesByListingIds,
  uploadImages,
  deleteImage,
  reorderImages,
  setPrimaryImage,
  cleanupOrphanImages,
  maxImages,
};
