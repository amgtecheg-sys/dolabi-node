const mongoose = require('mongoose');

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const numberFromEnv = (name, fallback) => {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
};

const authConfig = {
  get accessTokenTtl() {
    return process.env.JWT_ACCESS_EXPIRE || '15m';
  },
  get refreshTokenTtlMs() {
    return numberFromEnv('JWT_REFRESH_TTL_DAYS', 30) * DAY_MS;
  },
  get bcryptCost() {
    return numberFromEnv('BCRYPT_COST', process.env.NODE_ENV === 'test' ? 4 : 12);
  },
  get otpTtlMs() {
    return numberFromEnv('OTP_TTL_MINUTES', 10) * MINUTE_MS;
  },
  get otpMaxAttempts() {
    return numberFromEnv('OTP_MAX_ATTEMPTS', 5);
  },
  get otpResendCooldownMs() {
    return numberFromEnv('OTP_RESEND_COOLDOWN_SECONDS', 60) * 1000;
  },
  get otpMaxSendsPerHour() {
    return numberFromEnv('OTP_MAX_SENDS_PER_HOUR', 5);
  },
  get loginMaxFailures() {
    return numberFromEnv('LOGIN_MAX_FAILURES', 5);
  },
  get loginLockMs() {
    return numberFromEnv('LOGIN_LOCK_MINUTES', 15) * MINUTE_MS;
  },
  get termsVersion() {
    return process.env.TERMS_VERSION || '1.0';
  },
  get privacyVersion() {
    return process.env.PRIVACY_VERSION || '1.0';
  },
  get marketingConsentVersion() {
    return process.env.MARKETING_CONSENT_VERSION || '1.0';
  },
};

const getJwtSecret = () => {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'test') return 'test-only-jwt-secret';
  throw new Error('JWT_SECRET is required');
};

const ACCOUNT_STATUS = Object.freeze({
  PENDING_VERIFICATION: 'pending_verification',
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  CLOSED: 'closed',
});

const IDENTITY_STATUS = Object.freeze({
  NOT_STARTED: 'not_started',
  PENDING: 'pending',
  VERIFIED: 'verified',
  REJECTED: 'rejected',
});

const OTP_PURPOSE = Object.freeze({
  EMAIL_VERIFICATION: 'email_verification',
  PASSWORD_RESET: 'password_reset',
  EMAIL_CHANGE: 'email_change',
});

const CONSENT_TYPE = Object.freeze({
  TERMS: 'terms',
  PRIVACY: 'privacy',
  MARKETING: 'marketing',
});

const DELIVERY_CHANNEL = 'email';

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    emailVerified: { type: Boolean, default: false },
    pendingEmail: { type: String, lowercase: true, trim: true, maxlength: 254 },
    phoneNumber: { type: String, trim: true, maxlength: 16 },
    password: { type: String, required: true, select: false },
    accountStatus: {
      type: String,
      enum: Object.values(ACCOUNT_STATUS),
      default: ACCOUNT_STATUS.PENDING_VERIFICATION,
    },
    identityVerificationStatus: {
      type: String,
      enum: Object.values(IDENTITY_STATUS),
      default: IDENTITY_STATUS.NOT_STARTED,
    },
    roles: { type: [{ type: String, enum: ['user'] }], default: ['user'] },
    tokenVersion: { type: Number, default: 0 },
    passwordChangedAt: { type: Date },
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, default: null, select: false },
    lastLoginAt: { type: Date },
    closedAt: { type: Date },
    closeReason: { type: String, maxlength: 500 },
  },
  { timestamps: true }
);

userSchema.index(
  { pendingEmail: 1 },
  { unique: true, partialFilterExpression: { pendingEmail: { $type: 'string' } } }
);

userSchema.methods.comparePassword = function comparePassword(plain) {
  return require('bcrypt').compare(plain, this.password);
};

userSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.password;
    delete ret.failedLoginAttempts;
    delete ret.lockUntil;
    delete ret.__v;
    return ret;
  },
});

const otpSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    destinationEmail: { type: String, required: true, lowercase: true, trim: true },
    purpose: { type: String, enum: Object.values(OTP_PURPOSE), required: true },
    codeHash: { type: String, required: true, select: false },
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, required: true },
    usedAt: { type: Date, default: null },
    invalidatedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

otpSchema.index({ user: 1, purpose: 1, createdAt: -1 });
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const refreshSessionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    familyId: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    tokenVersion: { type: Number, required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    replacedBySessionId: { type: mongoose.Schema.Types.ObjectId, default: null },
    userAgent: { type: String, maxlength: 300 },
    ip: { type: String, maxlength: 64 },
  },
  { timestamps: true }
);

refreshSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const consentSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: Object.values(CONSENT_TYPE), required: true },
    documentVersion: { type: String, required: true },
    accepted: { type: Boolean, required: true },
    acceptedAt: { type: Date, required: true },
    ip: { type: String, maxlength: 64 },
    userAgent: { type: String, maxlength: 300 },
  },
  { timestamps: true }
);

consentSchema.index({ user: 1, type: 1, createdAt: -1 });

const emailDeliverySchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    to: { type: String, required: true, lowercase: true, trim: true },
    channel: { type: String, enum: [DELIVERY_CHANNEL], required: true, default: DELIVERY_CHANNEL },
    template: { type: String, required: true },
    locale: { type: String, enum: ['ar', 'en'], required: true },
    status: { type: String, enum: ['queued', 'sent', 'failed'], default: 'queued' },
    attempts: { type: Number, default: 0 },
    lastError: { type: String, maxlength: 500 },
  },
  { timestamps: true }
);

const auditLogSchema = new mongoose.Schema(
  {
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    action: { type: String, required: true },
    targetType: { type: String, required: true },
    targetId: { type: String },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    ip: { type: String, maxlength: 64 },
    userAgent: { type: String, maxlength: 300 },
  },
  { timestamps: true }
);

auditLogSchema.index({ actorId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });

const User = mongoose.model('User', userSchema);
const OtpVerification = mongoose.model('OtpVerification', otpSchema);
const RefreshSession = mongoose.model('RefreshSession', refreshSessionSchema);
const UserConsent = mongoose.model('UserConsent', consentSchema);
const EmailDelivery = mongoose.model('EmailDelivery', emailDeliverySchema);
const AuditLog = mongoose.model('AuditLog', auditLogSchema);

module.exports = {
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
};
