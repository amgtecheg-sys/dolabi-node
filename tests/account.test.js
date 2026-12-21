const fs = require('fs');
const path = require('path');
const express = require('express');
const { connect, clear, disconnect } = require('./helpers/db');
const { request, app, buildUser, authHeader, codeFor } = require('./helpers/http');
const { setTestEmailFailure, getTestOutbox, clearTestOutbox, DELIVERY_CHANNEL } = require('../src/features/auth/services/authService');
const { EmailDelivery, OtpVerification, User, UserConsent } = require('../src/features/auth/models/authModels');
const { UserAddress } = require('../src/features/addresses/models/addressModel');
const { IdentityVerification } = require('../src/features/identity/models/identityVerificationModel');
const {
  registerObligationChecker,
  resetObligationCheckers,
} = require('../src/features/users/services/obligationRegistry');
const { assertActionAllowed } = require('../src/features/identity/services/identityPolicy');
const { requireAuth } = require('../src/features/auth/middleware/authMiddleware');
const requireVerifiedIdentity = require('../src/middleware/requireVerifiedIdentity');
const errorMiddleware = require('../src/middleware/errorMiddleware');

const readSources = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    return entry.isDirectory() ? readSources(fullPath) : fs.readFileSync(fullPath, 'utf8');
  });

const gateApp = express();
gateApp.use(express.json());
gateApp.post('/api/v1/listings/publish', requireAuth, requireVerifiedIdentity, (_req, res) => {
  res.status(201).json({ status: 'success' });
});
gateApp.post('/api/v1/orders', requireAuth, requireVerifiedIdentity, (_req, res) => {
  res.status(201).json({ status: 'success' });
});
gateApp.use(errorMiddleware);

const register = (payload, language = 'en') =>
  request(app).post('/api/v1/auth/register').set('Accept-Language', language).send(payload);

const verify = (email, code) =>
  request(app).post('/api/v1/auth/verify-email').send({ email, code });

const login = (email, password) =>
  request(app).post('/api/v1/auth/login').send({ email, password });

const openAccount = async (overrides) => {
  const payload = buildUser(overrides);
  const created = await register(payload);
  expect(created.status).toBe(201);
  const code = codeFor(payload.email, 'email_verification');
  const confirmed = await verify(payload.email, code);
  expect(confirmed.status).toBe(200);
  const session = await login(payload.email, payload.password);
  expect(session.status).toBe(200);
  return { payload, session: session.body.data };
};

beforeAll(async () => {
  await connect();
});

afterEach(async () => {
  await clear();
  resetObligationCheckers();
  clearTestOutbox();
  setTestEmailFailure(false);
});

afterAll(async () => {
  await disconnect();
});

describe('registration and email OTP', () => {
  test('registers a new email and sends the code to that email only', async () => {
    const payload = buildUser({ phoneNumber: '+201001112233' });
    const response = await register(payload, 'ar');

    expect(response.status).toBe(201);
    expect(response.body.data.user.accountStatus).toBe('pending_verification');
    expect(response.body.data.user.emailVerified).toBe(false);
    expect(response.body.data.user.password).toBeUndefined();
    expect(response.body.data.emailSent).toBe(true);

    const message = getTestOutbox().find((item) => item.to === payload.email);
    expect(message.channel).toBe('email');
    expect(message.template).toBe('email_verification');
    expect(message.html).toContain('dir="rtl"');
    expect(message.to).not.toBe(payload.phoneNumber);
    expect(response.text).not.toContain(codeFor(payload.email, 'email_verification'));
  });

  test('rejects a duplicate email', async () => {
    const payload = buildUser();
    expect((await register(payload)).status).toBe(201);
    const duplicate = await register(payload);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('errors.emailAlreadyRegistered');
  });

  test('never sends verification through a phone channel', async () => {
    const source = readSources(path.join(__dirname, '../src/features/auth')).join('\n').toLowerCase();
    expect(source).not.toMatch(/twilio|whatsapp|vonage|nexmo/);
    expect(DELIVERY_CHANNEL).toBe('email');

    const payload = buildUser({ phoneNumber: '+201009998877' });
    await register(payload);
    const deliveries = await EmailDelivery.find({});
    expect(deliveries.length).toBeGreaterThan(0);
    deliveries.forEach((delivery) => {
      expect(delivery.channel).toBe('email');
      expect(delivery.to).toContain('@');
      expect(delivery.to).not.toContain('010');
    });
  });

  test('activates the account for a valid code and rejects reuse', async () => {
    const payload = buildUser();
    await register(payload);
    const code = codeFor(payload.email, 'email_verification');

    const confirmed = await verify(payload.email, code);
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data.user.emailVerified).toBe(true);
    expect(confirmed.body.data.user.accountStatus).toBe('active');

    const reused = await verify(payload.email, code);
    expect(reused.status).toBe(400);
    expect(reused.body.code).toBe('errors.otpAlreadyUsed');
  });

  test('rejects a wrong code without activating the account', async () => {
    const payload = buildUser();
    await register(payload);
    const real = codeFor(payload.email, 'email_verification');
    const wrong = real === '000000' ? '111111' : '000000';

    const response = await verify(payload.email, wrong);
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('errors.otpInvalid');
    const user = await User.findOne({ email: payload.email });
    expect(user.emailVerified).toBe(false);
    expect(user.accountStatus).toBe('pending_verification');
  });

  test('rejects an expired code', async () => {
    const payload = buildUser();
    await register(payload);
    const code = codeFor(payload.email, 'email_verification');
    await OtpVerification.updateOne(
      { destinationEmail: payload.email },
      { $set: { expiresAt: new Date(Date.now() - 1000) } }
    );

    const response = await verify(payload.email, code);
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('errors.otpExpired');
    const user = await User.findOne({ email: payload.email });
    expect(user.emailVerified).toBe(false);
  });

  test('locks the code after too many attempts', async () => {
    const payload = buildUser();
    await register(payload);
    const real = codeFor(payload.email, 'email_verification');
    const wrong = real === '000000' ? '111111' : '000000';

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      expect((await verify(payload.email, wrong)).status).toBe(400);
    }
    const blocked = await verify(payload.email, wrong);
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe('errors.otpTooManyAttempts');

    const afterLock = await verify(payload.email, real);
    expect(afterLock.status).not.toBe(200);
    const user = await User.findOne({ email: payload.email });
    expect(user.emailVerified).toBe(false);
  });

  test('keeps the account unverified when email delivery fails', async () => {
    setTestEmailFailure(true);
    const payload = buildUser();
    const response = await register(payload);

    expect(response.status).toBe(201);
    expect(response.body.data.emailSent).toBe(false);
    expect(response.body.data.user.emailVerified).toBe(false);
    expect(response.body.data.user.accountStatus).toBe('pending_verification');
    const delivery = await EmailDelivery.findOne({ to: payload.email });
    expect(delivery.status).toBe('failed');
    expect(delivery.channel).toBe('email');
    expect(getTestOutbox()).toHaveLength(0);
  });

  test('resends a new code and invalidates the previous one', async () => {
    const payload = buildUser();
    await register(payload);
    const first = codeFor(payload.email, 'email_verification');

    const tooSoon = await request(app).post('/api/v1/auth/resend-otp').send({ email: payload.email });
    expect(tooSoon.status).toBe(429);
    expect(tooSoon.body.code).toBe('errors.otpResendCooldown');

    await OtpVerification.collection.updateMany(
      { destinationEmail: payload.email },
      { $set: { createdAt: new Date(Date.now() - 2 * 60 * 1000) } }
    );

    const resent = await request(app).post('/api/v1/auth/resend-otp').send({ email: payload.email });
    expect(resent.status).toBe(200);
    const second = codeFor(payload.email, 'email_verification');
    expect(second).not.toBe(first);
    expect((await verify(payload.email, first)).status).not.toBe(200);
    expect((await verify(payload.email, second)).status).toBe(200);
  });

  test('stores a declined marketing consent and still creates the account', async () => {
    const payload = buildUser({ consents: { terms: true, privacy: true, marketing: false } });
    const response = await register(payload);
    expect(response.status).toBe(201);

    const user = await User.findOne({ email: payload.email });
    const marketing = await UserConsent.findOne({ user: user._id, type: 'marketing' });
    const terms = await UserConsent.findOne({ user: user._id, type: 'terms' });
    expect(marketing.accepted).toBe(false);
    expect(marketing.documentVersion).toBe('1.0');
    expect(terms.accepted).toBe(true);
    expect(terms.acceptedAt).toBeInstanceOf(Date);
  });

  test('rejects registration without the required consents', async () => {
    const payload = buildUser({ consents: { terms: false, privacy: true, marketing: false } });
    const response = await register(payload);
    expect(response.status).toBe(400);
    expect(await User.countDocuments()).toBe(0);
  });
});

describe('login and sessions', () => {
  test('blocks login before email confirmation and allows it after', async () => {
    const payload = buildUser();
    await register(payload);

    const blocked = await login(payload.email, payload.password);
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('errors.emailNotVerified');

    await verify(payload.email, codeFor(payload.email, 'email_verification'));
    const allowed = await login(payload.email, payload.password);
    expect(allowed.status).toBe(200);
    expect(allowed.body.data.accessToken).toEqual(expect.any(String));
    expect(allowed.body.data.refreshToken).toEqual(expect.any(String));
  });

  test('rotates the refresh token and rejects reuse of the old one', async () => {
    const { session } = await openAccount();
    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: session.refreshToken });

    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.refreshToken).not.toBe(session.refreshToken);

    const me = await request(app)
      .get('/api/v1/users/me')
      .set(authHeader(refreshed.body.data.accessToken));
    expect(me.status).toBe(200);

    const reuse = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: session.refreshToken });
    expect(reuse.status).toBe(401);

    const compromised = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: refreshed.body.data.refreshToken });
    expect(compromised.status).toBe(401);
  });

  test('logout revokes the current session', async () => {
    const { session } = await openAccount();
    const response = await request(app)
      .post('/api/v1/auth/logout')
      .set(authHeader(session.accessToken));
    expect(response.status).toBe(200);

    const me = await request(app).get('/api/v1/users/me').set(authHeader(session.accessToken));
    expect(me.status).toBe(401);
    const refresh = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: session.refreshToken });
    expect(refresh.status).toBe(401);
  });

  test('logout-all revokes every session', async () => {
    const { payload, session } = await openAccount();
    const second = await login(payload.email, payload.password);
    const response = await request(app)
      .post('/api/v1/auth/logout-all')
      .set(authHeader(session.accessToken));
    expect(response.status).toBe(200);

    expect((await request(app).get('/api/v1/users/me').set(authHeader(session.accessToken))).status).toBe(401);
    expect((await request(app).get('/api/v1/users/me').set(authHeader(second.body.data.accessToken))).status).toBe(401);
  });
});

describe('password and profile', () => {
  test('resets the password from an email code and revokes old sessions', async () => {
    const { payload, session } = await openAccount();
    const requested = await request(app).post('/api/v1/auth/forgot-password').send({ email: payload.email });
    expect(requested.status).toBe(200);
    expect(codeFor(payload.email, 'password_reset')).toMatch(/^\d{6}$/);

    const reset = await request(app).post('/api/v1/auth/reset-password').send({
      email: payload.email,
      code: codeFor(payload.email, 'password_reset'),
      newPassword: 'Changed12',
    });
    expect(reset.status).toBe(200);
    expect((await login(payload.email, payload.password)).status).toBe(401);
    expect((await login(payload.email, 'Changed12')).status).toBe(200);
    expect((await request(app).post('/api/v1/auth/refresh').send({ refreshToken: session.refreshToken })).status).toBe(401);
  });

  test('changes the password only when the current password is correct', async () => {
    const { payload, session } = await openAccount();
    const wrong = await request(app)
      .post('/api/v1/auth/change-password')
      .set(authHeader(session.accessToken))
      .send({ currentPassword: 'Wrong12', newPassword: 'Changed12' });
    expect(wrong.status).toBe(401);

    const changed = await request(app)
      .post('/api/v1/auth/change-password')
      .set(authHeader(session.accessToken))
      .send({ currentPassword: payload.password, newPassword: 'Changed12' });
    expect(changed.status).toBe(200);
    expect((await request(app).get('/api/v1/users/me').set(authHeader(session.accessToken))).status).toBe(401);
    expect((await login(payload.email, 'Changed12')).status).toBe(200);
  });

  test('changes the sign-in email only after the new inbox confirms the code', async () => {
    const { payload, session } = await openAccount();
    const newEmail = `new.${payload.email}`;
    const started = await request(app)
      .post('/api/v1/users/me/change-email')
      .set(authHeader(session.accessToken))
      .send({ newEmail });
    expect(started.status).toBe(200);
    expect(started.body.data.user.email).toBe(payload.email);
    expect(started.body.data.user.pendingEmail).toBe(newEmail);

    const codeMessage = getTestOutbox().filter((item) => item.template === 'email_change');
    expect(codeMessage).toHaveLength(1);
    expect(codeMessage[0].to).toBe(newEmail);

    const confirmed = await request(app)
      .post('/api/v1/users/me/confirm-email-change')
      .set(authHeader(session.accessToken))
      .send({ code: codeFor(newEmail, 'email_change') });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data.user.email).toBe(newEmail);

    expect((await login(payload.email, payload.password)).status).toBe(401);
    expect((await login(newEmail, payload.password)).status).toBe(200);
  });

  test('changes the phone number without creating or sending a verification code', async () => {
    const { session } = await openAccount({ phoneNumber: '+201001112233' });
    const otpBefore = await OtpVerification.countDocuments();
    const mailBefore = getTestOutbox().length;

    const response = await request(app)
      .patch('/api/v1/users/me')
      .set(authHeader(session.accessToken))
      .send({ phoneNumber: '+201112223344', roles: ['admin'], accountStatus: 'suspended' });

    expect(response.status).toBe(200);
    expect(response.body.data.user.phoneNumber).toBe('+201112223344');
    expect(response.body.data.user.roles).toEqual(['user']);
    expect(response.body.data.user.accountStatus).toBe('active');
    expect(await OtpVerification.countDocuments()).toBe(otpBefore);
    expect(getTestOutbox()).toHaveLength(mailBefore);
  });
});

describe('addresses, identity, and closure', () => {
  test('creates, updates, and deletes only the signed-in user addresses', async () => {
    const first = await openAccount();
    const second = await openAccount();

    const created = await request(app)
      .post('/api/v1/users/me/addresses')
      .set(authHeader(first.session.accessToken))
      .send({ label: 'Home', city: 'Cairo', area: 'Nasr City', street: 'Abbas El Akkad', building: '12' });
    expect(created.status).toBe(201);
    expect(created.body.data.address.isDefault).toBe(true);

    const updated = await request(app)
      .patch(`/api/v1/users/me/addresses/${created.body.data.address.id}`)
      .set(authHeader(first.session.accessToken))
      .send({ floor: '3', apartment: '8' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.address.floor).toBe('3');

    const stolen = await request(app)
      .patch(`/api/v1/users/me/addresses/${created.body.data.address.id}`)
      .set(authHeader(second.session.accessToken))
      .send({ city: 'Giza' });
    expect(stolen.status).toBe(404);
    expect(stolen.body.code).toBe('errors.addressNotFound');
    expect(await UserAddress.countDocuments({ city: 'Giza' })).toBe(0);

    const removed = await request(app)
      .delete(`/api/v1/users/me/addresses/${created.body.data.address.id}`)
      .set(authHeader(first.session.accessToken));
    expect(removed.status).toBe(200);
    expect((await request(app).get('/api/v1/users/me/addresses').set(authHeader(first.session.accessToken))).body.results).toBe(0);
  });

  test('does not expose another user profile or contact data', async () => {
    const first = await openAccount({ phoneNumber: '+201001110000' });
    const second = await openAccount({ phoneNumber: '+201002220000' });
    const other = await User.findOne({ email: second.payload.email });

    const hidden = await request(app)
      .get(`/api/v1/users/${other._id}`)
      .set(authHeader(first.session.accessToken));
    expect(hidden.status).toBe(404);

    const mine = await request(app).get('/api/v1/users/me').set(authHeader(first.session.accessToken));
    expect(mine.body.data.user.email).toBe(first.payload.email);
    expect(mine.body.data.user.phoneNumber).not.toBe(second.payload.phoneNumber);
  });

  test('blocks publishing and ordering until identity is verified', async () => {
    const { payload, session } = await openAccount();
    const user = await User.findOne({ email: payload.email });
    expect(user.identityVerificationStatus).toBe('not_started');
    expect(() => assertActionAllowed(user, 'save_listing_draft')).not.toThrow();
    expect(() => assertActionAllowed(user, 'publish_listing')).toThrow();

    const publish = await request(gateApp)
      .post('/api/v1/listings/publish')
      .set(authHeader(session.accessToken));
    const order = await request(gateApp)
      .post('/api/v1/orders')
      .set(authHeader(session.accessToken));
    expect(publish.status).toBe(403);
    expect(publish.body.code).toBe('errors.identityVerificationRequired');
    expect(order.status).toBe(403);
    expect(order.body.code).toBe('errors.identityVerificationRequired');
  });

  test('does not verify identity or store documents when no provider is configured', async () => {
    const { payload, session } = await openAccount();
    const submitted = await request(app)
      .post('/api/v1/identity/submit')
      .set(authHeader(session.accessToken))
      .send({ documentType: 'national_id', country: 'EG', idImage: 'secret-image' });
    expect(submitted.status).toBe(400);

    const withoutImage = await request(app)
      .post('/api/v1/identity/submit')
      .set(authHeader(session.accessToken))
      .send({ documentType: 'national_id', country: 'EG' });
    expect(withoutImage.status).toBe(503);
    expect(withoutImage.body.code).toBe('errors.identityProviderNotConfigured');

    const webhook = await request(app)
      .post('/api/v1/identity/webhook')
      .send({ userId: 'fake', status: 'verified' });
    expect(webhook.status).toBe(503);

    const status = await request(app).get('/api/v1/identity/status').set(authHeader(session.accessToken));
    expect(status.body.data.identityVerificationStatus).toBe('not_started');
    expect(status.body.data.canPublishListing).toBe(false);
    expect(status.body.data.canSaveDraft).toBe(true);
    expect(await IdentityVerification.countDocuments()).toBe(0);
    expect((await User.findOne({ email: payload.email })).identityVerificationStatus).toBe('not_started');
  });

  test('refuses to close an account that still has obligations and keeps its records', async () => {
    const { payload, session } = await openAccount();
    registerObligationChecker('open-commitment', async () => [
      { code: 'open_commitment', message: 'An open commitment must be settled first.' },
    ]);

    const blocked = await request(app)
      .post('/api/v1/users/me/close-account')
      .set(authHeader(session.accessToken))
      .send({ currentPassword: payload.password });
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe('errors.accountHasObligations');
    expect(blocked.body.details.obligations[0].code).toBe('open_commitment');
    expect((await User.findOne({ email: payload.email })).accountStatus).toBe('active');
    expect((await login(payload.email, payload.password)).status).toBe(200);

    resetObligationCheckers();
    const consentsBefore = await UserConsent.countDocuments();
    const closed = await request(app)
      .post('/api/v1/users/me/close-account')
      .set(authHeader(session.accessToken))
      .send({ currentPassword: payload.password });
    expect(closed.status).toBe(200);
    expect(closed.body.data.user.accountStatus).toBe('closed');
    expect(await User.countDocuments({ email: payload.email })).toBe(1);
    expect(await UserConsent.countDocuments()).toBe(consentsBefore);
    expect((await login(payload.email, payload.password)).status).toBe(403);
  });

  test('keeps the existing Google sign-in route available', async () => {
    const response = await request(app).post('/api/v1/auth/google').send({});
    expect(response.status).toBe(401);
    expect(response.body.code).toBe('errors.tokenRequired');
  });
});
