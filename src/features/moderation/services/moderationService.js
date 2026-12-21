const fs = require('fs/promises');
const path = require('path');
const { Listing, LISTING_STATUS, MODERATION_STATUS } = require('../../listings/models/listingModel');
const { ListingImage } = require('../../listing-images/models/listingImageModel');
const { ModerationLog } = require('../models/moderationLogModel');
const geminiModerationService = require('./geminiModerationService');
const { recordAudit } = require('../../auth/services/authService');
const { getUploadsRoot } = require('../../../config/uploadsPath');

const loadImagePayloads = async (listingId) => {
  const images = await ListingImage.find({ listing: listingId, deletedAt: null }).sort({ sortOrder: 1 });
  const payloads = [];

  for (const image of images.slice(0, 4)) {
    try {
      let buffer;
      if (image.storageProvider === 'local') {
        buffer = await fs.readFile(path.join(getUploadsRoot(), image.storageKey));
      } else if (image.url) {
        const response = await fetch(image.url);
        if (!response.ok) continue;
        buffer = Buffer.from(await response.arrayBuffer());
      }
      if (buffer) payloads.push({ mimeType: image.mimeType, base64: buffer.toString('base64') });
    } catch (_err) {
      // Skip unreadable images; Gemini failure handling stays with the caller.
    }
  }

  return payloads;
};

const applyGeminiResult = async (listing, result) => {
  if (result.decision === 'rejected') {
    listing.status = LISTING_STATUS.REJECTED;
    listing.moderationStatus = MODERATION_STATUS.REJECTED;
    listing.rejectionReason = result.reasons.join(' ') || 'Listing rejected by content review.';
  } else if (result.decision === 'approved') {
    listing.moderationStatus = MODERATION_STATUS.PENDING;
    listing.rejectionReason = null;
  } else {
    listing.moderationStatus = MODERATION_STATUS.PENDING;
  }
  await listing.save();
};

const runGeminiReview = async (listing) => {
  try {
    const images = await loadImagePayloads(listing._id);
    const result = await geminiModerationService.moderateListing({
      title: listing.title,
      description: listing.description,
      attributes: listing.attributes instanceof Map ? Object.fromEntries(listing.attributes) : listing.attributes,
      images,
    });

    await ModerationLog.create({
      listing: listing._id,
      source: 'gemini',
      decision: result.decision,
      reasons: result.reasons,
      rawResult: { decision: result.decision, reasons: result.reasons, flags: result.flags },
    });

    await applyGeminiResult(listing, result);
    return result;
  } catch (err) {
    await ModerationLog.create({
      listing: listing._id,
      source: 'gemini',
      decision: 'failed',
      reasons: [],
      errorMessage: String(err.message || 'Gemini moderation failed').slice(0, 500),
    });
    listing.status = LISTING_STATUS.PENDING_REVIEW;
    listing.moderationStatus = MODERATION_STATUS.PENDING;
    await listing.save();
    return { decision: 'failed', reasons: [], error: err.message };
  }
};

const adminApprove = async (listing, admin, meta, note) => {
  listing.moderationStatus = MODERATION_STATUS.APPROVED;
  listing.rejectionReason = null;
  listing.status = LISTING_STATUS.PUBLISHED;
  listing.publishedAt = new Date();
  listing.availability = 'available';
  await listing.save();

  await ListingImage.updateMany(
    { listing: listing._id, deletedAt: null },
    { $set: { moderationStatus: 'approved' } }
  );

  await ModerationLog.create({
    listing: listing._id,
    source: 'admin',
    decision: 'approved',
    reasons: note ? [note] : [],
    reviewedBy: admin.uid,
  });

  await recordAudit(meta, {
    action: 'admin.listing_approved',
    targetType: 'listing',
    targetId: listing._id,
    metadata: { adminUid: admin.uid },
  });

  return listing;
};

const adminReject = async (listing, admin, meta, reason) => {
  listing.status = LISTING_STATUS.REJECTED;
  listing.moderationStatus = MODERATION_STATUS.REJECTED;
  listing.rejectionReason = reason;
  listing.publishedAt = null;
  await listing.save();

  await ListingImage.updateMany(
    { listing: listing._id, deletedAt: null },
    { $set: { moderationStatus: 'rejected' } }
  );

  await ModerationLog.create({
    listing: listing._id,
    source: 'admin',
    decision: 'rejected',
    reasons: [reason],
    reviewedBy: admin.uid,
  });

  await recordAudit(meta, {
    action: 'admin.listing_rejected',
    targetType: 'listing',
    targetId: listing._id,
    metadata: { adminUid: admin.uid, reason },
  });

  return listing;
};

module.exports = {
  runGeminiReview,
  adminApprove,
  adminReject,
};
