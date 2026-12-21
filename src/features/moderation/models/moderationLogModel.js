const mongoose = require('mongoose');

const moderationLogSchema = new mongoose.Schema(
  {
    listing: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', required: true, index: true },
    source: { type: String, enum: ['gemini', 'admin', 'system'], required: true },
    decision: {
      type: String,
      enum: ['approved', 'rejected', 'needs_human_review', 'failed'],
      required: true,
    },
    reasons: { type: [String], default: [] },
    rawResult: { type: mongoose.Schema.Types.Mixed, default: null },
    errorMessage: { type: String, maxlength: 500, default: null },
    reviewedBy: { type: String, default: null },
  },
  { timestamps: true }
);

moderationLogSchema.index({ listing: 1, createdAt: -1 });

const ModerationLog =
  mongoose.models.ModerationLog || mongoose.model('ModerationLog', moderationLogSchema);

module.exports = { ModerationLog };
