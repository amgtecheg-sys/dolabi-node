const requestMeta = require('../../../utils/requestMeta');
const listingService = require('../services/listingService');
const listingSearchService = require('../services/listingSearchService');
const listingImageService = require('../../listing-images/services/listingImageService');
const { listActiveImages, listActiveImagesByListingIds } = listingImageService;
const { toPublicListing, toOwnerListing, toAdminListing, toPublicImage } = require('../services/listingSerializer');
const { ModerationLog } = require('../../moderation/models/moderationLogModel');
const { ListingChangeLog } = require('../models/listingChangeLogModel');
const moderationService = require('../../moderation/services/moderationService');
const { recordAudit } = require('../../auth/services/authService');
const APIError = require('../../../utils/apiError');
const { IDENTITY_STATUS } = require('../../auth/models/authModels');
const { Listing, LISTING_STATUS } = require('../models/listingModel');
const availabilityService = require('../../availability/services/availabilityService');

const withPublicImages = async (listings) =>
  Promise.all(
    listings.map(async (listing) => toPublicListing(listing, await listActiveImages(listing._id)))
  );

const withOwnerImages = async (listings) =>
  Promise.all(
    listings.map(async (listing) => toOwnerListing(listing, await listActiveImages(listing._id)))
  );

exports.listPublic = async (req, res) => {
  const result = await listingSearchService.searchPublic(req.validatedQuery || {});
  res.status(200).json({
    status: 'success',
    results: result.items.length,
    pagination: result.pagination,
    data: { listings: await withPublicImages(result.items) },
  });
};

exports.search = exports.listPublic;

exports.featured = async (req, res) => {
  const result = await listingSearchService.listFeatured(req.validatedQuery || {});
  res.status(200).json({
    status: 'success',
    results: result.items.length,
    pagination: result.pagination,
    data: { listings: await withPublicImages(result.items) },
  });
};

exports.recent = async (req, res) => {
  const result = await listingSearchService.listRecent(req.validatedQuery || {});
  res.status(200).json({
    status: 'success',
    results: result.items.length,
    pagination: result.pagination,
    data: { listings: await withPublicImages(result.items) },
  });
};

exports.byCategory = async (req, res) => {
  const result = await listingSearchService.listByCategory(req.params.categoryId, req.validatedQuery || {});
  res.status(200).json({
    status: 'success',
    results: result.items.length,
    pagination: result.pagination,
    data: { listings: await withPublicImages(result.items) },
  });
};

exports.getPublic = async (req, res) => {
  const { listing, images } = await listingService.getPublicListing(req.params.id);
  res.status(200).json({ status: 'success', data: { listing: toPublicListing(listing, images) } });
};

exports.availability = async (req, res) => {
  const result = await availabilityService.checkAvailability(req.params.listingId, req.query);
  res.status(200).json({ status: 'success', data: result });
};

exports.calendar = async (req, res) => {
  const result = await availabilityService.getCalendar(req.params.listingId, req.query);
  res.status(200).json({ status: 'success', data: result });
};

exports.checkAvailability = async (req, res) => {
  const result = await availabilityService.checkAvailability(req.params.listingId, req.body || {});
  res.status(200).json({ status: 'success', data: result });
};

exports.create = async (req, res) => {
  const listing = await listingService.createListing(req.user, req.body, requestMeta(req));
  const images = await listActiveImages(listing._id);
  res.status(201).json({
    status: 'success',
    message: req.t('messages.listingCreated'),
    data: { listing: toOwnerListing(listing, images) },
  });
};

exports.update = async (req, res) => {
  const listing = await listingService.updateListing(req.user, req.params.id, req.body, requestMeta(req));
  const images = await listActiveImages(listing._id);
  res.status(200).json({
    status: 'success',
    message: req.t('messages.listingUpdated'),
    data: { listing: toOwnerListing(listing, images) },
  });
};

exports.remove = async (req, res) => {
  await listingService.archiveListing(req.user, req.params.id, requestMeta(req));
  res.status(200).json({ status: 'success', message: req.t('messages.listingArchived') });
};

exports.submit = async (req, res) => {
  const listing = await listingService.loadOwnedListing(req.params.id, req.user._id);
  const submitted = await listingService.submitForReview(listing, req.user, requestMeta(req));
  const images = await listActiveImages(submitted._id);
  res.status(200).json({
    status: 'success',
    message: req.t('messages.listingSubmitted'),
    data: { listing: toOwnerListing(submitted, images) },
  });
};

exports.pause = async (req, res) => {
  const listing = await listingService.pauseListing(req.user, req.params.id, requestMeta(req));
  res.status(200).json({
    status: 'success',
    message: req.t('messages.listingPaused'),
    data: { listing: toOwnerListing(listing, await listActiveImages(listing._id)) },
  });
};

exports.resume = async (req, res) => {
  const listing = await listingService.resumeListing(req.user, req.params.id, requestMeta(req));
  res.status(200).json({
    status: 'success',
    message: req.t('messages.listingResumed'),
    data: { listing: toOwnerListing(listing, await listActiveImages(listing._id)) },
  });
};

exports.listMine = async (req, res) => {
  const result = await listingService.listMine(req.user, req.validatedQuery || {});
  res.status(200).json({
    status: 'success',
    results: result.items.length,
    pagination: result.pagination,
    data: { listings: await withOwnerImages(result.items) },
  });
};

exports.getMine = async (req, res) => {
  const { listing, images } = await listingService.getOwnerListing(req.user, req.params.id);
  res.status(200).json({ status: 'success', data: { listing: toOwnerListing(listing, images) } });
};

exports.uploadImages = async (req, res) => {
  const files = req.files || [];
  const images = await listingImageService.uploadImages(req.params.id, req.user, files);
  res.status(201).json({
    status: 'success',
    message: req.t('messages.listingImagesUploaded'),
    data: { images: images.map(toPublicImage) },
  });
};

exports.deleteImage = async (req, res) => {
  const images = await listingImageService.deleteImage(req.params.id, req.params.imageId, req.user);
  res.status(200).json({
    status: 'success',
    message: req.t('messages.listingImageDeleted'),
    data: { images: images.map(toPublicImage) },
  });
};

exports.reorderImages = async (req, res) => {
  const images = await listingImageService.reorderImages(req.params.id, req.user, req.body.orderedIds);
  res.status(200).json({
    status: 'success',
    data: { images: images.map(toPublicImage) },
  });
};

exports.setPrimaryImage = async (req, res) => {
  const images = await listingImageService.setPrimaryImage(req.params.id, req.params.imageId, req.user);
  res.status(200).json({
    status: 'success',
    data: { images: images.map(toPublicImage) },
  });
};

exports.adminList = async (req, res) => {
  const result = await listingService.listAdmin(req.validatedQuery || {});
  const imagesByListing = await listActiveImagesByListingIds(result.items.map((listing) => listing._id));
  res.status(200).json({
    status: 'success',
    results: result.items.length,
    pagination: result.pagination,
    data: {
      listings: result.items.map((listing) => toAdminListing(listing, imagesByListing.get(String(listing._id)) || [])),
    },
  });
};

exports.adminGet = async (req, res) => {
  const { listing, images } = await listingService.getAdminListing(req.params.id);
  const logs = await ModerationLog.find({ listing: listing._id }).sort({ createdAt: -1 }).limit(50);
  const changes = await ListingChangeLog.find({ listing: listing._id }).sort({ createdAt: -1 }).limit(50);
  res.status(200).json({
    status: 'success',
    data: {
      listing: toAdminListing(listing, images),
      moderationLogs: logs,
      changeLogs: changes,
    },
  });
};

exports.adminApprove = async (req, res) => {
  const listing = await Listing.findOne({ _id: req.params.id, deletedAt: null }).populate('owner');
  if (!listing) throw new APIError('errors.listingNotFound', 404, { id: req.params.id });
  if (listing.status !== LISTING_STATUS.PENDING_REVIEW) {
    throw new APIError('errors.listingCannotApprove', 409);
  }
  if (listing.owner?.identityVerificationStatus !== IDENTITY_STATUS.VERIFIED) {
    throw new APIError('errors.identityVerificationRequired', 403);
  }
  const approved = await moderationService.adminApprove(listing, req.admin, requestMeta(req), req.body?.note);
  res.status(200).json({
    status: 'success',
    message: req.t('messages.listingApproved'),
    data: { listing: toAdminListing(approved, await listActiveImages(approved._id)) },
  });
};

exports.adminReject = async (req, res) => {
  const listing = await Listing.findOne({ _id: req.params.id, deletedAt: null });
  if (!listing) throw new APIError('errors.listingNotFound', 404, { id: req.params.id });
  const rejected = await moderationService.adminReject(listing, req.admin, requestMeta(req), req.body.reason);
  res.status(200).json({
    status: 'success',
    message: req.t('messages.listingRejected'),
    data: { listing: toAdminListing(rejected, await listActiveImages(rejected._id)) },
  });
};

exports.adminPause = async (req, res) => {
  const listing = await Listing.findOne({ _id: req.params.id, deletedAt: null });
  if (!listing) throw new APIError('errors.listingNotFound', 404, { id: req.params.id });
  if (listing.status !== LISTING_STATUS.PUBLISHED) throw new APIError('errors.listingCannotPause', 409);
  listing.status = LISTING_STATUS.PAUSED;
  await listing.save();
  await recordAudit(requestMeta(req), {
    action: 'admin.listing_paused',
    targetType: 'listing',
    targetId: listing._id,
    metadata: { adminUid: req.admin.uid },
  });
  res.status(200).json({
    status: 'success',
    message: req.t('messages.listingPaused'),
    data: { listing: toAdminListing(listing, await listActiveImages(listing._id)) },
  });
};

exports.adminResubmit = async (req, res) => {
  const listing = await Listing.findOne({ _id: req.params.id, deletedAt: null });
  if (!listing) throw new APIError('errors.listingNotFound', 404, { id: req.params.id });
  listing.status = LISTING_STATUS.PENDING_REVIEW;
  listing.moderationStatus = 'pending';
  listing.rejectionReason = null;
  await listing.save();
  await moderationService.runGeminiReview(listing);
  await recordAudit(requestMeta(req), {
    action: 'admin.listing_resubmitted',
    targetType: 'listing',
    targetId: listing._id,
    metadata: { adminUid: req.admin.uid },
  });
  const fresh = await Listing.findById(listing._id);
  res.status(200).json({
    status: 'success',
    message: req.t('messages.listingSubmitted'),
    data: { listing: toAdminListing(fresh, await listActiveImages(fresh._id)) },
  });
};

exports.adminFeature = async (req, res) => {
  const listing = await Listing.findOne({ _id: req.params.id, deletedAt: null });
  if (!listing) throw new APIError('errors.listingNotFound', 404, { id: req.params.id });
  listing.isFeatured = req.body.isFeatured === true;
  await listing.save();
  await recordAudit(requestMeta(req), {
    action: 'admin.listing_featured',
    targetType: 'listing',
    targetId: listing._id,
    metadata: { adminUid: req.admin.uid, isFeatured: listing.isFeatured },
  });
  res.status(200).json({
    status: 'success',
    data: { listing: toAdminListing(listing, await listActiveImages(listing._id)) },
  });
};
