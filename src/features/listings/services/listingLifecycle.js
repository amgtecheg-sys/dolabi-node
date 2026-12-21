const { LISTING_STATUS, MODERATION_STATUS } = require('../models/listingModel');

const MATERIAL_FIELDS = [
  'title',
  'description',
  'category',
  'subcategory',
  'attributes',
  'condition',
  'listingType',
  'salePrice',
  'rentalPrice',
  'currency',
];

const canOwnerEdit = (listing) =>
  ![LISTING_STATUS.SOLD, LISTING_STATUS.ARCHIVED].includes(listing.status);

const requiresReReview = (listing, changedFields) => {
  if (![LISTING_STATUS.PUBLISHED, LISTING_STATUS.PAUSED, LISTING_STATUS.REJECTED].includes(listing.status)) {
    return false;
  }
  return changedFields.some((field) => MATERIAL_FIELDS.includes(field));
};

const assertTransition = (from, to) => {
  const allowed = {
    [LISTING_STATUS.DRAFT]: [LISTING_STATUS.PENDING_REVIEW, LISTING_STATUS.ARCHIVED],
    [LISTING_STATUS.PENDING_REVIEW]: [
      LISTING_STATUS.PUBLISHED,
      LISTING_STATUS.REJECTED,
      LISTING_STATUS.ARCHIVED,
    ],
    [LISTING_STATUS.REJECTED]: [LISTING_STATUS.PENDING_REVIEW, LISTING_STATUS.DRAFT, LISTING_STATUS.ARCHIVED],
    [LISTING_STATUS.PUBLISHED]: [
      LISTING_STATUS.PAUSED,
      LISTING_STATUS.SOLD,
      LISTING_STATUS.UNAVAILABLE,
      LISTING_STATUS.PENDING_REVIEW,
      LISTING_STATUS.ARCHIVED,
    ],
    [LISTING_STATUS.PAUSED]: [
      LISTING_STATUS.PUBLISHED,
      LISTING_STATUS.PENDING_REVIEW,
      LISTING_STATUS.ARCHIVED,
    ],
    [LISTING_STATUS.UNAVAILABLE]: [LISTING_STATUS.PUBLISHED, LISTING_STATUS.ARCHIVED],
    [LISTING_STATUS.SOLD]: [LISTING_STATUS.ARCHIVED],
    [LISTING_STATUS.ARCHIVED]: [],
  };

  return (allowed[from] || []).includes(to);
};

module.exports = {
  MATERIAL_FIELDS,
  canOwnerEdit,
  requiresReReview,
  assertTransition,
  LISTING_STATUS,
  MODERATION_STATUS,
};
