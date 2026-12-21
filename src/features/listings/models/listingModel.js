const mongoose = require('mongoose');

const LISTING_STATUS = Object.freeze({
  DRAFT: 'draft',
  PENDING_REVIEW: 'pending_review',
  PUBLISHED: 'published',
  PAUSED: 'paused',
  SOLD: 'sold',
  UNAVAILABLE: 'unavailable',
  ARCHIVED: 'archived',
  REJECTED: 'rejected',
});

const MODERATION_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
});

const LISTING_TYPE = Object.freeze({
  SALE: 'sale',
  RENT: 'rent',
  BOTH: 'both',
});

const CONDITION = Object.freeze({
  NEW: 'new',
  USED: 'used',
});

const AVAILABILITY = Object.freeze({
  AVAILABLE: 'available',
  RESERVED: 'reserved',
  UNAVAILABLE: 'unavailable',
});

const listingSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    physicalItemKey: { type: String, required: true, trim: true, maxlength: 80 },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    subcategory: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 4000 },
    attributes: { type: Map, of: mongoose.Schema.Types.Mixed, default: {} },
    size: { type: String, trim: true, lowercase: true, maxlength: 80, default: null },
    color: { type: String, trim: true, lowercase: true, maxlength: 80, default: null },
    gender: { type: String, trim: true, lowercase: true, maxlength: 80, default: null },
    occasion: { type: String, trim: true, lowercase: true, maxlength: 80, default: null },
    brand: { type: String, trim: true, maxlength: 80, default: null },
    condition: { type: String, enum: Object.values(CONDITION), required: true },
    listingType: { type: String, enum: Object.values(LISTING_TYPE), required: true },
    salePrice: { type: Number, min: 0, default: null },
    rentalPrice: { type: Number, min: 0, default: null },
    currency: { type: String, trim: true, uppercase: true, minlength: 3, maxlength: 3, default: null },
    address: { type: mongoose.Schema.Types.ObjectId, ref: 'UserAddress', default: null },
    status: { type: String, enum: Object.values(LISTING_STATUS), default: LISTING_STATUS.DRAFT, index: true },
    moderationStatus: {
      type: String,
      enum: Object.values(MODERATION_STATUS),
      default: MODERATION_STATUS.PENDING,
      index: true,
    },
    rejectionReason: { type: String, maxlength: 1000, default: null },
    availability: {
      type: String,
      enum: Object.values(AVAILABILITY),
      default: AVAILABILITY.AVAILABLE,
      index: true,
    },
    activeOrderId: { type: mongoose.Schema.Types.ObjectId, default: null },
    isFeatured: { type: Boolean, default: false, index: true },
    publishedAt: { type: Date, default: null },
    submittedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

listingSchema.index(
  { owner: 1, physicalItemKey: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } }
);
listingSchema.index({ status: 1, availability: 1, publishedAt: -1 });
listingSchema.index({ category: 1, status: 1, listingType: 1 });
listingSchema.index({ subcategory: 1, status: 1 });
listingSchema.index({ size: 1, color: 1, condition: 1, gender: 1, occasion: 1 });
listingSchema.index({ salePrice: 1, rentalPrice: 1 });
listingSchema.index({ title: 'text', description: 'text' }, { default_language: 'none' });

const Listing = mongoose.models.Listing || mongoose.model('Listing', listingSchema);

module.exports = {
  Listing,
  LISTING_STATUS,
  MODERATION_STATUS,
  LISTING_TYPE,
  CONDITION,
  AVAILABILITY,
};
