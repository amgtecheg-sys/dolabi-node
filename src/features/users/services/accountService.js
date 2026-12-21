const APIError = require('../../../utils/apiError');
const { User, ACCOUNT_STATUS } = require('../../auth/models/authModels');
const {
  toProfile,
  issueOtp,
  verifyOtp,
  OTP_PURPOSE,
  revokeAllForUser,
  sendEmail,
  recordAudit,
} = require('../../auth/services/authService');
const { collectObligations } = require('./obligationRegistry');

const notify = (payload) => sendEmail(payload).catch(() => ({ sent: false }));

const updateProfile = async (user, payload, meta) => {
  const changed = [];
  if (payload.fullName !== undefined) {
    user.fullName = payload.fullName;
    changed.push('fullName');
  }
  if (payload.phoneNumber !== undefined) {
    user.phoneNumber = payload.phoneNumber || undefined;
    changed.push('phoneNumber');
  }
  await user.save();
  if (changed.length) {
    await recordAudit(meta, {
      actorId: user._id,
      action: 'user.profile_updated',
      targetType: 'user',
      targetId: user._id,
      metadata: { fields: changed },
    });
  }
  return toProfile(user);
};

const requestEmailChange = async (user, newEmail, meta) => {
  if (newEmail === user.email) throw new APIError('errors.emailSameAsCurrent', 400);

  const taken = await User.findOne({
    _id: { $ne: user._id },
    $or: [{ email: newEmail }, { pendingEmail: newEmail }],
  });
  if (taken) throw new APIError('errors.emailInUse', 409);

  const delivery = await issueOtp({
    user,
    destinationEmail: newEmail,
    purpose: OTP_PURPOSE.EMAIL_CHANGE,
    template: 'email_change',
    locale: meta.locale,
  });
  if (!delivery.sent) throw new APIError('errors.emailDeliveryFailed', 503);

  await User.updateOne({ _id: user._id }, { $set: { pendingEmail: newEmail } });
  await recordAudit(meta, {
    actorId: user._id,
    action: 'user.email_change_requested',
    targetType: 'user',
    targetId: user._id,
  });

  const fresh = await User.findById(user._id);
  return toProfile(fresh);
};

const confirmEmailChange = async (user, code, meta) => {
  if (!user.pendingEmail) throw new APIError('errors.noPendingEmailChange', 400);
  const nextEmail = user.pendingEmail;
  const previousEmail = user.email;

  await verifyOtp({
    userId: user._id,
    purpose: OTP_PURPOSE.EMAIL_CHANGE,
    destinationEmail: nextEmail,
    code,
  });

  const taken = await User.findOne({ _id: { $ne: user._id }, email: nextEmail });
  if (taken) throw new APIError('errors.emailInUse', 409);

  const tokenVersion = user.tokenVersion + 1;
  try {
    await User.updateOne(
      { _id: user._id },
      {
        $set: { email: nextEmail, emailVerified: true, tokenVersion },
        $unset: { pendingEmail: 1 },
      }
    );
  } catch (err) {
    if (err?.code === 11000) throw new APIError('errors.emailInUse', 409);
    throw err;
  }

  await revokeAllForUser(user._id);
  await notify({
    to: previousEmail,
    template: 'security_email_changed',
    locale: meta.locale,
    userId: user._id,
    variables: { name: user.fullName },
  });
  await recordAudit(meta, {
    actorId: user._id,
    action: 'user.email_changed',
    targetType: 'user',
    targetId: user._id,
  });

  const fresh = await User.findById(user._id);
  return toProfile(fresh);
};

const closeAccount = async (user, { currentPassword, reason }, meta) => {
  const withPassword = await User.findById(user._id).select('+password');
  const matches = await withPassword.comparePassword(currentPassword);
  if (!matches) throw new APIError('errors.currentPasswordIncorrect', 401);

  const obligations = await collectObligations(user._id);
  if (obligations.length) {
    await recordAudit(meta, {
      actorId: user._id,
      action: 'user.close_blocked',
      targetType: 'user',
      targetId: user._id,
      metadata: { obligationCodes: obligations.map((item) => item.code) },
    });
    throw new APIError('errors.accountHasObligations', 409, {}, { obligations });
  }

  user.accountStatus = ACCOUNT_STATUS.CLOSED;
  user.closedAt = new Date();
  user.closeReason = reason || undefined;
  user.tokenVersion += 1;
  await user.save();
  await revokeAllForUser(user._id);
  await recordAudit(meta, {
    actorId: user._id,
    action: 'user.closed',
    targetType: 'user',
    targetId: user._id,
  });

  return toProfile(user);
};

module.exports = { updateProfile, requestEmailChange, confirmEmailChange, closeAccount };
