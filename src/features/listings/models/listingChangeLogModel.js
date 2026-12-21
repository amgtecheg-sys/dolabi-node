const mongoose = require('mongoose');

const listingChangeLogSchema = new mongoose.Schema(
  {
    listing: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', required: true, index: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, default: null },
    actorType: { type: String, enum: ['user', 'admin', 'system'], required: true },
    action: { type: String, required: true },
    changes: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

listingChangeLogSchema.index({ listing: 1, createdAt: -1 });

const ListingChangeLog =
  mongoose.models.ListingChangeLog || mongoose.model('ListingChangeLog', listingChangeLogSchema);

module.exports = { ListingChangeLog };
