const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const APIError = require('../../../utils/apiError');
const withTransaction = require('../../../utils/withTransaction');
const {
  authConfig,
  getJwtSecret,
  ACCOUNT_STATUS,
  IDENTITY_STATUS,
  OTP_PURPOSE,
  CONSENT_TYPE,
  DELIVERY_CHANNEL,
  User,
  OtpVerification,
  RefreshSession,
  UserConsent,
  EmailDelivery,
  AuditLog,
} = require('../models/authModels');

const HOUR_MS = 60 * 60 * 1000;
const MAIL_ATTEMPTS = 3;
const outbox = [];
let testShouldFail = false;
let dummyHash;
let transport;

const toProfile = (user) => ({
  id: String(user._id),
  fullName: user.fullName,
  email: user.email,
  emailVerified: user.emailVerified,
  phoneNumber: user.phoneNumber || null,
  accountStatus: user.accountStatus,
  identityVerificationStatus: user.identityVerificationStatus,
  roles: user.roles,
  pendingEmail: user.pendingEmail || null,
  lastLoginAt: user.lastLoginAt || null,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

const hashPassword = (plain) => bcrypt.hash(plain, authConfig.bcryptCost);

const getDummyHash = () => {
  if (!dummyHash) dummyHash = bcrypt.hashSync('not-a-real-password', authConfig.bcryptCost);
  return dummyHash;
};

const recordAudit = async (meta, entry) => {
  await AuditLog.create({
    actorId: entry.actorId || undefined,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId ? String(entry.targetId) : undefined,
    metadata: entry.metadata || {},
    ip: meta.ip,
    userAgent: meta.userAgent,
  });
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const fill = (template, variables) =>
  String(template).replace(/\{\{\s*(\w+)\s*\}\}/g, (match, name) =>
    variables[name] !== undefined ? String(variables[name]) : match
  );

const mailCopy = {
  email_verification: {
    ar: ['رمز التحقق من بريدك في دولابي', 'تأكيد البريد الإلكتروني', 'استخدم الرمز التالي لتفعيل حسابك في دولابي.', 'صلاحية الرمز {{minutes}} دقائق، ويمكن استخدامه مرة واحدة.', 'إذا لم تنشئ هذا الحساب، تجاهل هذه الرسالة.'],
    en: ['Your Dolabi verification code', 'Confirm your email', 'Use the code below to activate your Dolabi account.', 'This code expires in {{minutes}} minutes and can be used once.', 'If you did not create this account, you can ignore this email.'],
  },
  password_reset: {
    ar: ['رمز استعادة كلمة المرور في دولابي', 'استعادة كلمة المرور', 'استخدم الرمز التالي لتعيين كلمة مرور جديدة.', 'صلاحية الرمز {{minutes}} دقائق، ويمكن استخدامه مرة واحدة.', 'إذا لم تطلب استعادة كلمة المرور، تجاهل هذه الرسالة.'],
    en: ['Your Dolabi password reset code', 'Reset your password', 'Use the code below to choose a new password.', 'This code expires in {{minutes}} minutes and can be used once.', 'If you did not request a reset, you can ignore this email.'],
  },
  email_change: {
    ar: ['رمز تأكيد بريدك الجديد في دولابي', 'تأكيد البريد الجديد', 'استخدم الرمز التالي لاعتماد هذا البريد كوسيلة الدخول لحسابك.', 'صلاحية الرمز {{minutes}} دقائق، ويمكن استخدامه مرة واحدة.', 'إذا لم تطلب تغيير البريد، تجاهل هذه الرسالة.'],
    en: ['Confirm your new Dolabi email', 'Confirm your new email', 'Use the code below to make this address your sign-in email.', 'This code expires in {{minutes}} minutes and can be used once.', 'If you did not request this change, you can ignore this email.'],
  },
  security_password_changed: {
    ar: ['تم تغيير كلمة مرور حساب دولابي', 'تنبيه أمني', 'تم تغيير كلمة مرور حسابك وإلغاء الجلسات السابقة.', '', 'إذا لم تقم بهذا التغيير، تواصل مع دعم دولابي من داخل المنصة.'],
    en: ['Your Dolabi password was changed', 'Security notice', 'Your password was changed and previous sessions were revoked.', '', 'If you did not make this change, contact Dolabi support inside the platform.'],
  },
  security_email_changed: {
    ar: ['تم تغيير بريد الدخول في دولابي', 'تنبيه أمني', 'لم يعد هذا البريد مستخدماً لتسجيل الدخول. البريد الجديد أصبح وسيلة الدخول الوحيدة.', '', 'إذا لم تطلب هذا التغيير، تواصل مع دعم دولابي من داخل المنصة.'],
    en: ['Your Dolabi sign-in email was changed', 'Security notice', 'This address can no longer be used to sign in. The new address is now the only sign-in email.', '', 'If you did not request this change, contact Dolabi support inside the platform.'],
  },
  security_sessions_revoked: {
    ar: ['تم تسجيل الخروج من كل جلسات دولابي', 'تنبيه أمني', 'تم إلغاء كل الجلسات المرتبطة بحسابك.', '', 'إذا لم تطلب ذلك، غيّر كلمة المرور وتواصل مع دعم دولابي من داخل المنصة.'],
    en: ['All Dolabi sessions were signed out', 'Security notice', 'Every session linked to your account was revoked.', '', 'If you did not do this, change your password and contact Dolabi support inside the platform.'],
  },
  marketplace_notice: {
    ar: ['{{title}}', '{{title}}', '{{body}}', '', 'هذه رسالة تشغيلية من دولابي.'],
    en: ['{{title}}', '{{title}}', '{{body}}', '', 'This is an operational message from Dolabi.'],
  },
};

const renderTemplate = (templateName, locale, variables = {}) => {
  const language = locale === 'ar' ? 'ar' : 'en';
  const direction = language === 'ar' ? 'rtl' : 'ltr';
  const row = mailCopy[templateName]?.[language];
  if (!row) throw new Error(`Unknown email template: ${templateName}`);
  const [subjectTemplate, heading, intro, expiry, ignore] = row;
  const subject = fill(subjectTemplate, variables);
  const codeBlock = variables.code
    ? `<p style="margin:24px 0;font-size:32px;letter-spacing:8px;font-weight:700;text-align:center;">${escapeHtml(variables.code)}</p>`
    : '';
  const html = `<!DOCTYPE html><html lang="${language}" dir="${direction}"><body style="margin:0;padding:0;background:#f6f3ef;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f6f3ef;padding:24px 12px;"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#ffffff;border-radius:16px;padding:32px 24px;font-family:Tahoma,Arial,sans-serif;color:#1f1a17;"><tr><td dir="${direction}" style="text-align:${direction === 'rtl' ? 'right' : 'left'};"><p style="margin:0 0 8px;font-size:13px;letter-spacing:1px;color:#8a7364;">DOLABI</p><h1 style="margin:0 0 16px;font-size:22px;line-height:1.4;">${escapeHtml(heading)}</h1><p style="margin:0 0 12px;font-size:16px;line-height:1.7;">${escapeHtml(fill(intro, variables))}</p>${codeBlock}${expiry ? `<p style="margin:0 0 12px;font-size:14px;line-height:1.7;color:#5c514a;">${escapeHtml(fill(expiry, variables))}</p>` : ''}<p style="margin:24px 0 0;font-size:13px;line-height:1.7;color:#5c514a;">${escapeHtml(ignore)}</p></td></tr></table></td></tr></table></body></html>`;
  const text = [heading, fill(intro, variables), variables.code || '', expiry ? fill(expiry, variables) : '', ignore].filter(Boolean).join('\n\n');
  return { subject, html, text, locale: language };
};

const createTransport = () => {
  if (process.env.NODE_ENV === 'test' || process.env.EMAIL_TRANSPORT === 'json') {
    return nodemailer.createTransport({ jsonTransport: true });
  }
  if (!process.env.SMTP_HOST) {
    return { sendMail: async () => { throw new Error('SMTP is not configured'); } };
  }
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
};

transport = createTransport();

const setTestEmailFailure = (value) => {
  testShouldFail = Boolean(value);
};

const getTestOutbox = () => outbox;
const clearTestOutbox = () => {
  outbox.length = 0;
};

const sendEmail = async ({ to, template, locale = 'en', userId, variables = {} }) => {
  if (typeof to !== 'string' || !to.includes('@')) {
    throw new Error('Verification messages can only be sent to an email address');
  }
  const rendered = renderTemplate(template, locale, variables);
  const fromName = process.env.EMAIL_FROM_NAME || 'Dolabi';
  const fromAddress = process.env.EMAIL_FROM;
  const delivery = await EmailDelivery.create({
    user: userId,
    to,
    channel: DELIVERY_CHANNEL,
    template,
    locale: rendered.locale,
    status: 'queued',
    attempts: 0,
  });

  let lastError = 'EMAIL_FROM is not configured';
  for (let attempt = 1; attempt <= MAIL_ATTEMPTS; attempt += 1) {
    delivery.attempts = attempt;
    if (!fromAddress) {
      delivery.status = 'failed';
      delivery.lastError = lastError;
      await delivery.save();
      break;
    }
    try {
      if (process.env.NODE_ENV === 'test' && testShouldFail) {
        throw new Error('Simulated email provider failure');
      }
      await transport.sendMail({
        from: `"${fromName}" <${fromAddress}>`,
        to,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      });
      delivery.status = 'sent';
      delivery.lastError = undefined;
      await delivery.save();
      if (process.env.NODE_ENV === 'test') {
        outbox.push({
          to,
          template,
          locale: rendered.locale,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
          channel: DELIVERY_CHANNEL,
        });
      }
      return { sent: true, deliveryId: delivery._id };
    } catch (err) {
      lastError = String(err.message || 'Email delivery failed').slice(0, 500);
      delivery.status = 'failed';
      delivery.lastError = lastError;
      await delivery.save();
    }
  }

  if (process.env.NODE_ENV !== 'test') {
    console.error(`Email delivery failed for template ${template}: ${lastError}`);
  }
  return { sent: false, deliveryId: delivery._id };
};

const notify = (payload) => sendEmail(payload).catch(() => ({ sent: false }));

const assertSendAllowed = async (userId, purpose) => {
  const recentCount = await OtpVerification.countDocuments({
    user: userId,
    purpose,
    createdAt: { $gte: new Date(Date.now() - HOUR_MS) },
  });
  if (recentCount >= authConfig.otpMaxSendsPerHour) throw new APIError('errors.otpSendLimit', 429);
  const latest = await OtpVerification.findOne({ user: userId, purpose }).sort({ createdAt: -1 });
  if (latest && Date.now() - latest.createdAt.getTime() < authConfig.otpResendCooldownMs) {
    throw new APIError('errors.otpResendCooldown', 429);
  }
};

const issueOtp = async ({ user, destinationEmail, purpose, template, locale }) => {
  await assertSendAllowed(user._id, purpose);
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const otp = await OtpVerification.create({
    user: user._id,
    destinationEmail,
    purpose,
    codeHash: await bcrypt.hash(code, authConfig.bcryptCost),
    expiresAt: new Date(Date.now() + authConfig.otpTtlMs),
    maxAttempts: authConfig.otpMaxAttempts,
  });
  const delivery = await sendEmail({
    to: destinationEmail,
    template,
    locale,
    userId: user._id,
    variables: { name: user.fullName, code, minutes: String(Math.round(authConfig.otpTtlMs / 60000)) },
  });
  if (!delivery.sent) {
    await OtpVerification.deleteOne({ _id: otp._id });
    return { sent: false };
  }
  await OtpVerification.updateMany(
    { user: user._id, purpose, _id: { $ne: otp._id }, usedAt: null, invalidatedAt: null },
    { $set: { invalidatedAt: new Date() } }
  );
  return { sent: true };
};

const verifyOtp = async ({ userId, purpose, destinationEmail, code }) => {
  const otp = await OtpVerification.findOne({ user: userId, purpose, destinationEmail, invalidatedAt: null })
    .select('+codeHash')
    .sort({ createdAt: -1 });
  if (!otp) throw new APIError('errors.otpInvalid', 400);
  if (otp.usedAt) throw new APIError('errors.otpAlreadyUsed', 400);
  if (otp.attempts >= otp.maxAttempts) throw new APIError('errors.otpTooManyAttempts', 429);
  if (otp.expiresAt.getTime() <= Date.now()) throw new APIError('errors.otpExpired', 400);
  const matches = await bcrypt.compare(String(code), otp.codeHash);
  if (!matches) {
    otp.attempts += 1;
    if (otp.attempts >= otp.maxAttempts) otp.invalidatedAt = new Date();
    await otp.save();
    if (otp.invalidatedAt) throw new APIError('errors.otpTooManyAttempts', 429);
    throw new APIError('errors.otpInvalid', 400);
  }
  otp.usedAt = new Date();
  await otp.save();
  return otp;
};

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const signAccessToken = (user, sessionId) =>
  jwt.sign(
    { sub: String(user._id), sid: String(sessionId), tv: user.tokenVersion, type: 'access' },
    getJwtSecret(),
    { expiresIn: authConfig.accessTokenTtl }
  );

const createSession = async (user, meta, familyId = crypto.randomUUID()) => {
  const refreshToken = crypto.randomBytes(32).toString('hex');
  const session = await RefreshSession.create({
    user: user._id,
    familyId,
    tokenHash: hashToken(refreshToken),
    tokenVersion: user.tokenVersion,
    expiresAt: new Date(Date.now() + authConfig.refreshTokenTtlMs),
    userAgent: meta.userAgent,
    ip: meta.ip,
  });
  return { accessToken: signAccessToken(user, session._id), refreshToken, sessionId: String(session._id) };
};

const revokeFamily = async (familyId) => {
  await RefreshSession.updateMany({ familyId, revokedAt: null }, { $set: { revokedAt: new Date() } });
};

const revokeSessionById = async (sessionId) => {
  await RefreshSession.updateOne({ _id: sessionId, revokedAt: null }, { $set: { revokedAt: new Date() } });
};

const revokeAllForUser = async (userId) => {
  await RefreshSession.updateMany({ user: userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
};

const rotateSession = async (rawToken, meta) => {
  if (!rawToken) throw new APIError('errors.refreshTokenInvalid', 401);
  const session = await RefreshSession.findOne({ tokenHash: hashToken(rawToken) });
  if (!session) throw new APIError('errors.refreshTokenInvalid', 401);
  if (session.revokedAt || session.replacedBySessionId) {
    await revokeFamily(session.familyId);
    throw new APIError('errors.refreshTokenInvalid', 401);
  }
  if (session.expiresAt.getTime() <= Date.now()) throw new APIError('errors.refreshTokenInvalid', 401);
  const user = await User.findById(session.user);
  if (!user || user.accountStatus !== ACCOUNT_STATUS.ACTIVE || user.tokenVersion !== session.tokenVersion) {
    await revokeFamily(session.familyId);
    throw new APIError('errors.refreshTokenInvalid', 401);
  }
  const next = await createSession(user, meta, session.familyId);
  session.revokedAt = new Date();
  session.replacedBySessionId = next.sessionId;
  await session.save();
  return { user, ...next };
};

const recordRegistrationConsents = async (userId, consents, meta, session) => {
  const acceptedAt = new Date();
  const docs = [
    { type: CONSENT_TYPE.TERMS, accepted: true, documentVersion: authConfig.termsVersion },
    { type: CONSENT_TYPE.PRIVACY, accepted: true, documentVersion: authConfig.privacyVersion },
    { type: CONSENT_TYPE.MARKETING, accepted: Boolean(consents.marketing), documentVersion: authConfig.marketingConsentVersion },
  ].map((entry) => ({ ...entry, user: userId, acceptedAt, ip: meta.ip, userAgent: meta.userAgent }));
  await UserConsent.insertMany(docs, session ? { session } : {});
};

const register = async (input, meta) => {
  if (await User.findOne({ email: input.email })) throw new APIError('errors.emailAlreadyRegistered', 409);
  const password = await hashPassword(input.password);
  let user;
  try {
    user = await withTransaction(async (session) => {
      const options = session ? { session } : {};
      const [created] = await User.create([{
        fullName: input.fullName,
        email: input.email,
        phoneNumber: input.phoneNumber || undefined,
        password,
        accountStatus: ACCOUNT_STATUS.PENDING_VERIFICATION,
        emailVerified: false,
        identityVerificationStatus: IDENTITY_STATUS.NOT_STARTED,
        roles: ['user'],
        passwordChangedAt: new Date(),
      }], options);
      await recordRegistrationConsents(created._id, input.consents, meta, session);
      return created;
    });
  } catch (err) {
    if (err?.code === 11000) throw new APIError('errors.emailAlreadyRegistered', 409);
    throw err;
  }
  const delivery = await issueOtp({
    user,
    destinationEmail: user.email,
    purpose: OTP_PURPOSE.EMAIL_VERIFICATION,
    template: 'email_verification',
    locale: meta.locale,
  });
  await recordAudit(meta, {
    actorId: user._id,
    action: 'user.registered',
    targetType: 'user',
    targetId: user._id,
    metadata: { emailSent: delivery.sent },
  });
  return { user: toProfile(user), emailSent: delivery.sent };
};

const verifyEmail = async ({ email, code }, meta) => {
  const user = await User.findOne({ email });
  if (!user) throw new APIError('errors.otpInvalid', 400);
  await verifyOtp({
    userId: user._id,
    purpose: OTP_PURPOSE.EMAIL_VERIFICATION,
    destinationEmail: user.email,
    code,
  });
  if (user.accountStatus === ACCOUNT_STATUS.SUSPENDED) throw new APIError('errors.accountSuspended', 403);
  if (user.accountStatus === ACCOUNT_STATUS.CLOSED) throw new APIError('errors.accountClosed', 403);
  user.emailVerified = true;
  if (user.accountStatus === ACCOUNT_STATUS.PENDING_VERIFICATION) user.accountStatus = ACCOUNT_STATUS.ACTIVE;
  await user.save();
  await recordAudit(meta, { actorId: user._id, action: 'user.email_verified', targetType: 'user', targetId: user._id });
  return { user: toProfile(user) };
};

const resendOtp = async (email, locale) => {
  const user = await User.findOne({ email });
  if (!user || user.emailVerified || user.accountStatus !== ACCOUNT_STATUS.PENDING_VERIFICATION) return { sent: false };
  return issueOtp({
    user,
    destinationEmail: user.email,
    purpose: OTP_PURPOSE.EMAIL_VERIFICATION,
    template: 'email_verification',
    locale,
  });
};

const login = async ({ email, password }, meta) => {
  const user = await User.findOne({ email }).select('+password +failedLoginAttempts +lockUntil');
  if (!user) {
    await bcrypt.compare(password, getDummyHash());
    throw new APIError('errors.invalidCredentials', 401);
  }
  if (user.lockUntil && user.lockUntil.getTime() > Date.now()) throw new APIError('errors.accountLocked', 429);
  const matches = await user.comparePassword(password);
  if (!matches) {
    user.failedLoginAttempts += 1;
    if (user.failedLoginAttempts >= authConfig.loginMaxFailures) {
      user.lockUntil = new Date(Date.now() + authConfig.loginLockMs);
    }
    await user.save();
    if (user.lockUntil && user.lockUntil.getTime() > Date.now()) throw new APIError('errors.accountLocked', 429);
    throw new APIError('errors.invalidCredentials', 401);
  }
  if (user.accountStatus === ACCOUNT_STATUS.SUSPENDED) throw new APIError('errors.accountSuspended', 403);
  if (user.accountStatus === ACCOUNT_STATUS.CLOSED) throw new APIError('errors.accountClosed', 403);
  if (!user.emailVerified || user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    throw new APIError('errors.emailNotVerified', 403);
  }
  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  user.lastLoginAt = new Date();
  await user.save();
  const tokens = await createSession(user, meta);
  await recordAudit(meta, { actorId: user._id, action: 'user.login', targetType: 'user', targetId: user._id });
  return {
    user: toProfile(user),
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    accessTokenExpiresIn: authConfig.accessTokenTtl,
  };
};

const applyNewPassword = async (user, newPassword) => {
  if (await user.comparePassword(newPassword)) throw new APIError('errors.passwordUnchanged', 400);
  user.password = await hashPassword(newPassword);
  user.passwordChangedAt = new Date();
  user.tokenVersion += 1;
  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  await user.save();
  await revokeAllForUser(user._id);
};

const forgotPassword = async (email, meta) => {
  const user = await User.findOne({ email }).select('+password');
  if (!user || !user.emailVerified || user.accountStatus !== ACCOUNT_STATUS.ACTIVE) return;
  await issueOtp({
    user,
    destinationEmail: user.email,
    purpose: OTP_PURPOSE.PASSWORD_RESET,
    template: 'password_reset',
    locale: meta.locale,
  });
};

const resetPassword = async ({ email, code, newPassword }, meta) => {
  const user = await User.findOne({ email }).select('+password');
  if (!user || !user.emailVerified || user.accountStatus !== ACCOUNT_STATUS.ACTIVE) {
    throw new APIError('errors.otpInvalid', 400);
  }
  await verifyOtp({ userId: user._id, purpose: OTP_PURPOSE.PASSWORD_RESET, destinationEmail: user.email, code });
  await applyNewPassword(user, newPassword);
  await notify({ to: user.email, template: 'security_password_changed', locale: meta.locale, userId: user._id, variables: { name: user.fullName } });
  await recordAudit(meta, { actorId: user._id, action: 'user.password_reset', targetType: 'user', targetId: user._id });
};

const changePassword = async (userId, { currentPassword, newPassword }, meta) => {
  const user = await User.findById(userId).select('+password');
  if (!user) throw new APIError('errors.invalidToken', 401);
  if (!(await user.comparePassword(currentPassword))) throw new APIError('errors.currentPasswordIncorrect', 401);
  await applyNewPassword(user, newPassword);
  await notify({ to: user.email, template: 'security_password_changed', locale: meta.locale, userId: user._id, variables: { name: user.fullName } });
  await recordAudit(meta, { actorId: user._id, action: 'user.password_changed', targetType: 'user', targetId: user._id });
};

module.exports = {
  toProfile,
  recordAudit,
  sendEmail,
  issueOtp,
  verifyOtp,
  revokeAllForUser,
  revokeSessionById,
  rotateSession,
  register,
  verifyEmail,
  resendOtp,
  login,
  forgotPassword,
  resetPassword,
  changePassword,
  OTP_PURPOSE,
  DELIVERY_CHANNEL,
  getTestOutbox,
  clearTestOutbox,
  setTestEmailFailure,
};
