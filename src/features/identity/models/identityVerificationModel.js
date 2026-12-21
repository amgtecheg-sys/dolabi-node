const mongoose = require('mongoose');
const { IDENTITY_STATUS } = require('../../auth/models/authModels');

const identityVerificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: { type: String, enum: Object.values(IDENTITY_STATUS), required: true },
    documentType: { type: String, enum: ['national_id', 'passport'], required: true },
    country: { type: String, required: true, trim: true, maxlength: 60 },
    provider: { type: String, required: true },
    providerReference: { type: String },
    submittedAt: { type: Date },
    reviewedAt: { type: Date },
    rejectionReason: { type: String, maxlength: 500 },
  },
  { timestamps: true }
);

const IdentityVerification = mongoose.model('IdentityVerification', identityVerificationSchema);

module.exports = { IdentityVerification };
