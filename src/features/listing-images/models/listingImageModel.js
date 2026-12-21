const mongoose = require('mongoose');

const listingImageSchema = new mongoose.Schema(
  {
    listing: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', default: null, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    storageProvider: { type: String, required: true },
    storageKey: { type: String, required: true },
    url: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    width: { type: Number, default: null },
    height: { type: Number, default: null },
    sortOrder: { type: Number, default: 0 },
    isPrimary: { type: Boolean, default: false },
    moderationStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

listingImageSchema.index({ listing: 1, sortOrder: 1 });
listingImageSchema.index({ listing: 1, deletedAt: 1, createdAt: 1 });

const ListingImage =
  mongoose.models.ListingImage || mongoose.model('ListingImage', listingImageSchema);

module.exports = { ListingImage };
