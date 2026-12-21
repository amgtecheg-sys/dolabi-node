const APIError = require('../../../utils/apiError');
const { User, IDENTITY_STATUS } = require('../../auth/models/authModels');
const { IdentityVerification } = require('../models/identityVerificationModel');
const { getIdentityProvider, isIdentityProviderConfigured } = require('../providers/providerRegistry');
const { recordAudit } = require('../../auth/services/authService');

const getStatus = async (user) => {
  const latest = await IdentityVerification.findOne({ user: user._id }).sort({ createdAt: -1 });
  return {
    identityVerificationStatus: user.identityVerificationStatus,
    providerConfigured: isIdentityProviderConfigured(),
    canBrowse: true,
    canSaveDraft: true,
    canPublishListing: user.identityVerificationStatus === IDENTITY_STATUS.VERIFIED,
    canCreateOrder: user.identityVerificationStatus === IDENTITY_STATUS.VERIFIED,
    verification: latest
      ? {
          id: String(latest._id),
          status: latest.status,
          documentType: latest.documentType,
          country: latest.country,
          provider: latest.provider,
          submittedAt: latest.submittedAt || null,
          reviewedAt: latest.reviewedAt || null,
          rejectionReason: latest.rejectionReason || null,
        }
      : null,
  };
};

const submit = async (user, payload, meta) => {
  const provider = getIdentityProvider();
  const result = await provider.submit(user, payload);
  if (result?.providerReference) {
    await IdentityVerification.create({
      user: user._id,
      status: IDENTITY_STATUS.PENDING,
      documentType: payload.documentType,
      country: payload.country,
      provider: provider.name,
      providerReference: result.providerReference,
      submittedAt: new Date(),
    });
    user.identityVerificationStatus = IDENTITY_STATUS.PENDING;
    await user.save();
  }
  await recordAudit(meta, {
    actorId: user._id,
    action: 'identity.submitted',
    targetType: 'user',
    targetId: user._id,
    metadata: { provider: provider.name },
  });
  return getStatus(user);
};

const applyProviderResult = async (event) => {
  if (![IDENTITY_STATUS.VERIFIED, IDENTITY_STATUS.REJECTED].includes(event.status)) {
    throw new APIError('errors.identityWebhookRejected', 400);
  }

  const user = await User.findById(event.userId);
  if (!user) throw new APIError('errors.identityWebhookRejected', 400);

  const record = await IdentityVerification.findOneAndUpdate(
    { user: user._id, providerReference: event.providerReference },
    {
      user: user._id,
      status: event.status,
      documentType: event.documentType,
      country: event.country,
      provider: event.provider,
      providerReference: event.providerReference,
      reviewedAt: new Date(),
      rejectionReason: event.reason,
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  user.identityVerificationStatus = event.status;
  await user.save();
  return record;
};

const handleWebhook = async (req) => {
  const provider = getIdentityProvider();
  const event = await provider.parseWebhook(req);
  const record = await applyProviderResult({ ...event, provider: provider.name });
  return { id: String(record._id), status: record.status };
};

module.exports = { getStatus, submit, handleWebhook };
