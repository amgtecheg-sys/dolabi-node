const mongoose = require('mongoose');

const disputeSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    openedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    againstUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    category: { type: String, required: true },
    description: { type: String, required: true, maxlength: 4000 },
    status: {
      type: String,
      enum: ['open', 'under_review', 'awaiting_evidence', 'awaiting_response', 'resolved', 'rejected', 'closed'],
      default: 'open',
      index: true,
    },
    assignedAdmin: { type: String, default: null },
    resolution: { type: String, default: null },
    resolutionNotes: { type: String, maxlength: 2000, default: null },
    closedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const evidenceSchema = new mongoose.Schema(
  {
    dispute: { type: mongoose.Schema.Types.ObjectId, ref: 'Dispute', required: true, index: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    storageKey: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
  },
  { timestamps: true }
);

const Dispute = mongoose.models.Dispute || mongoose.model('Dispute', disputeSchema);
const DisputeEvidence = mongoose.models.DisputeEvidence || mongoose.model('DisputeEvidence', evidenceSchema);

module.exports = { Dispute, DisputeEvidence };
