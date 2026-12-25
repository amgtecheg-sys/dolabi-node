jest.mock('../src/features/moderation/services/geminiModerationService', () => ({
  moderateListing: jest.fn(),
}));

const { connect, clear, disconnect } = require('./helpers/db');
const { request, app, buildUser, authHeader, codeFor } = require('./helpers/http');
const generateToken = require('../src/utils/generateToken');
const { User } = require('../src/features/auth/models/authModels');
const { Listing } = require('../src/features/listings/models/listingModel');
const { holdPeriodSafe } = require('../src/features/availability/services/availabilityService');
const { signMockPayload } = require('../src/features/payments/services/kashier.service');
const { processExpiredDeadlines } = require('../src/shared/jobs/deadlineJob');
const { OrderDeadline } = require('../src/features/orders/models/orderModels');
const { notifyUser, OTP_TYPES } = require('../src/features/notifications/services/notificationService');
const geminiModerationService = require('../src/features/moderation/services/geminiModerationService');

const adminToken = () => generateToken({ uid: 'admin-test', email: 'admin@dolabi.test' });
const adminHeader = () => ({ Authorization: `Bearer ${adminToken()}` });

const register = (payload) => request(app).post('/api/v1/auth/register').send(payload);
const verify = (email, code) => request(app).post('/api/v1/auth/verify-email').send({ email, code });
const login = (email, password) => request(app).post('/api/v1/auth/login').send({ email, password });

const openAccount = async (overrides) => {
  const payload = buildUser(overrides);
  const created = await register(payload);
  expect(created.status).toBe(201);
  const confirmed = await verify(payload.email, codeFor(payload.email, 'email_verification'));
  expect(confirmed.status).toBe(200);
  const session = await login(payload.email, payload.password);
  expect(session.status).toBe(200);
  return { payload, token: session.body.data.accessToken, user: session.body.data.user };
};

const verifyIdentity = async (userId) => {
  await User.updateOne({ _id: userId }, { $set: { identityVerificationStatus: 'verified' } });
};

const createCategory = (body) => request(app).post('/api/v1/admin/categories').set(adminHeader()).send(body);

const jpegBuffer = () =>
  require('sharp')({
    create: { width: 32, height: 32, channels: 3, background: { r: 180, g: 40, b: 80 } },
  })
    .jpeg()
    .toBuffer();

beforeAll(async () => {
  await connect();
});

afterEach(async () => {
  await clear();
  geminiModerationService.moderateListing.mockReset();
});

afterAll(async () => {
  await disconnect();
});

const setupPublishedListing = async ({ listingType = 'sale', rentalPrice, salePrice } = {}) => {
  const women = await createCategory({ nameEn: 'Women', nameAr: 'نساء', slug: `women-${Date.now()}` });
  const owner = await openAccount();
  const buyer = await openAccount();
  await verifyIdentity(owner.user.id);
  await verifyIdentity(buyer.user.id);

  const ownerAddress = await request(app)
    .post('/api/v1/users/me/addresses')
    .set(authHeader(owner.token))
    .send({
      label: 'Home',
      city: 'Cairo',
      area: 'Maadi',
      street: 'Street 9',
      isDefault: true,
    });
  const buyerAddress = await request(app)
    .post('/api/v1/users/me/addresses')
    .set(authHeader(buyer.token))
    .send({
      label: 'Home',
      city: 'Giza',
      area: 'Dokki',
      street: 'Street 1',
      isDefault: true,
    });

  geminiModerationService.moderateListing.mockResolvedValue({ decision: 'approved', reasons: [], flags: [] });
  const created = await request(app)
    .post('/api/v1/listings')
    .set(authHeader(owner.token))
    .send({
      physicalItemKey: `item-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      categoryId: women.body.data.category.id,
      title: 'فستان سهرة أحمر',
      description: 'فستان مناسبات بحالة ممتازة وجاهز للبيع أو التأجير.',
      condition: 'used',
      listingType,
      salePrice: listingType === 'rent' ? undefined : salePrice || 1500,
      rentalPrice: listingType === 'sale' ? undefined : rentalPrice || 400,
      currency: 'EGP',
      addressId: ownerAddress.body.data.address.id,
      attributes: {},
    });

  await request(app)
    .post(`/api/v1/listings/${created.body.data.listing.id}/images`)
    .set(authHeader(owner.token))
    .attach('images', await jpegBuffer(), { filename: 'dress.jpg', contentType: 'image/jpeg' });
  await request(app).post(`/api/v1/listings/${created.body.data.listing.id}/submit`).set(authHeader(owner.token));
  await request(app).post(`/api/v1/admin/listings/${created.body.data.listing.id}/approve`).set(adminHeader());

  return {
    owner,
    buyer,
    listingId: created.body.data.listing.id,
    ownerAddressId: ownerAddress.body.data.address.id,
    buyerAddressId: buyerAddress.body.data.address.id,
  };
};

describe('search and favorites', () => {
  test('searches published listings by partial Arabic text and hides drafts', async () => {
    const ctx = await setupPublishedListing();
    const search = await request(app).get('/api/v1/search').query({ q: 'فستان سهرة', city: 'Cairo' });
    expect(search.status).toBe(200);
    expect(search.body.data.listings.map((item) => item.id)).toContain(ctx.listingId);
    expect(search.body.data.listings[0].owner.email).toBeUndefined();
  });

  test('manages favorites for an authenticated user', async () => {
    const ctx = await setupPublishedListing();
    const unauth = await request(app).post(`/api/v1/favorites/${ctx.listingId}`);
    expect(unauth.status).toBe(401);

    const added = await request(app).post(`/api/v1/favorites/${ctx.listingId}`).set(authHeader(ctx.buyer.token));
    expect(added.status).toBe(201);

    const duplicate = await request(app).post(`/api/v1/favorites/${ctx.listingId}`).set(authHeader(ctx.buyer.token));
    expect(duplicate.status).toBe(409);

    const status = await request(app).get(`/api/v1/favorites/${ctx.listingId}/status`).set(authHeader(ctx.buyer.token));
    expect(status.body.data.favorited).toBe(true);

    const list = await request(app).get('/api/v1/favorites').set(authHeader(ctx.buyer.token));
    expect(list.body.data.favorites).toHaveLength(1);

    const removed = await request(app).delete(`/api/v1/favorites/${ctx.listingId}`).set(authHeader(ctx.buyer.token));
    expect(removed.status).toBe(200);
  });
});

describe('availability', () => {
  test('prevents overlapping rental holds', async () => {
    const ctx = await setupPublishedListing({ listingType: 'rent' });
    const start = new Date('2026-12-24T00:00:00.000Z');
    const end = new Date('2026-12-26T00:00:00.000Z');
    await holdPeriodSafe({
      listingId: ctx.listingId,
      orderId: ctx.listingId,
      startDate: start,
      endDate: end,
      userId: ctx.buyer.user.id,
    });

    const check = await request(app).post(`/api/v1/listings/${ctx.listingId}/availability/check`).send({
      startDate: '2026-12-25T00:00:00.000Z',
      endDate: '2026-12-27T00:00:00.000Z',
      orderType: 'rent',
    });
    expect(check.status).toBe(200);
    expect(check.body.data.available).toBe(false);

    await expect(
      holdPeriodSafe({
        listingId: ctx.listingId,
        orderId: ctx.owner.user.id,
        startDate: start,
        endDate: end,
        userId: ctx.owner.user.id,
      })
    ).rejects.toBeTruthy();
  });
});

describe('orders payments shipping', () => {
  test('rejects order creation without auth or identity', async () => {
    const ctx = await setupPublishedListing();
    const unauth = await request(app).post('/api/v1/orders').send({
      listingId: ctx.listingId,
      orderType: 'sale',
      addressId: ctx.buyerAddressId,
    });
    expect(unauth.status).toBe(401);

    const unverified = await openAccount();
    const address = await request(app)
      .post('/api/v1/users/me/addresses')
      .set(authHeader(unverified.token))
      .send({ label: 'Home', city: 'Cairo', area: 'Nasr City', street: 'Street 2', isDefault: true });
    const blocked = await request(app)
      .post('/api/v1/orders')
      .set(authHeader(unverified.token))
      .send({ listingId: ctx.listingId, orderType: 'sale', addressId: address.body.data.address.id });
    expect(blocked.status).toBe(403);
  });

  test('completes sale flow from order to review', async () => {
    const ctx = await setupPublishedListing();
    const own = await request(app)
      .post('/api/v1/orders')
      .set(authHeader(ctx.owner.token))
      .send({ listingId: ctx.listingId, orderType: 'sale', addressId: ctx.ownerAddressId });
    expect(own.status).toBe(409);

    const created = await request(app)
      .post('/api/v1/orders')
      .set(authHeader(ctx.buyer.token))
      .send({ listingId: ctx.listingId, orderType: 'sale', addressId: ctx.buyerAddressId });
    expect(created.status).toBe(201);
    const orderId = created.body.data.order.id;
    expect(created.body.data.order.totalAmount).toBeGreaterThan(created.body.data.order.itemPrice);

    const stranger = await openAccount();
    const hidden = await request(app).get(`/api/v1/orders/${orderId}`).set(authHeader(stranger.token));
    expect(hidden.status).toBe(403);

    const approved = await request(app).post(`/api/v1/orders/${orderId}/approve`).set(authHeader(ctx.owner.token));
    expect(approved.status).toBe(200);
    expect(approved.body.data.order.status).toBe('awaiting_payment');

    const session = await request(app)
      .post('/api/v1/payments/create-session')
      .set(authHeader(ctx.buyer.token))
      .send({ orderId });
    expect(session.status).toBe(201);

    const payment = await request(app).get(`/api/v1/payments/${session.body.data.payment.id}`).set(authHeader(ctx.buyer.token));
    const Payment = require('../src/features/finance/models/financeModels').Payment;
    const stored = await Payment.findById(session.body.data.payment.id);
    const data = {
      amount: stored.amount.toString(),
      currency: stored.currency,
      merchantOrderId: stored.providerOrderId,
      transactionId: 'TX-TEST-1',
      status: 'SUCCESS',
      signatureKeys: ['amount', 'currency', 'merchantOrderId', 'transactionId', 'status'],
    };
    const webhook = await request(app)
      .post('/api/v1/payments/webhooks/kashier')
      .set('x-kashier-signature', signMockPayload(data))
      .send({ event: 'pay', data });
    expect([200, 409]).toContain(webhook.status);

    const duplicate = await request(app)
      .post('/api/v1/payments/webhooks/kashier')
      .set('x-kashier-signature', signMockPayload(data))
      .send({ event: 'pay', data });
    expect(duplicate.status).toBe(409);

    const badSig = await request(app)
      .post('/api/v1/payments/webhooks/kashier')
      .set('x-kashier-signature', 'deadbeef')
      .send({ event: 'pay', data });
    expect(badSig.status).toBe(401);

    const shipped = await request(app).post(`/api/v1/orders/${orderId}/shipping`).set(authHeader(ctx.owner.token));
    expect(shipped.status).toBe(201);
    expect(JSON.stringify(shipped.body)).not.toContain('Street 9');

    const tracking = shipped.body.data.shipment.trackingNumber;
    await request(app).post('/api/v1/shipping/webhooks/mock').send({
      trackingNumber: tracking,
      status: 'picked_up',
      eventId: 'evt-1',
    });
    await request(app).post('/api/v1/shipping/webhooks/mock').send({
      trackingNumber: tracking,
      status: 'in_transit',
      eventId: 'evt-2',
    });
    await request(app).post('/api/v1/shipping/webhooks/mock').send({
      trackingNumber: tracking,
      status: 'out_for_delivery',
      eventId: 'evt-3',
    });
    const delivered = await request(app).post('/api/v1/shipping/webhooks/mock').send({
      trackingNumber: tracking,
      status: 'delivered',
      eventId: 'evt-4',
    });
    expect(delivered.status).toBe(200);

    const replay = await request(app).post('/api/v1/shipping/webhooks/mock').send({
      trackingNumber: tracking,
      status: 'delivered',
      eventId: 'evt-4',
    });
    expect(replay.status).toBe(200);

    const earlyReview = await request(app)
      .post(`/api/v1/orders/${orderId}/reviews`)
      .set(authHeader(ctx.buyer.token))
      .send({ rating: 5, comment: 'ممتاز' });
    expect(earlyReview.status).toBe(409);

    const accepted = await request(app)
      .post(`/api/v1/orders/${orderId}/inspection/accept`)
      .set(authHeader(ctx.buyer.token))
      .send({ notes: 'مطابق' });
    expect(accepted.status).toBe(200);

    const review = await request(app)
      .post(`/api/v1/orders/${orderId}/reviews`)
      .set(authHeader(ctx.buyer.token))
      .send({ rating: 5, comment: 'ممتاز' });
    expect(review.status).toBe(201);

    const duplicateReview = await request(app)
      .post(`/api/v1/orders/${orderId}/reviews`)
      .set(authHeader(ctx.buyer.token))
      .send({ rating: 4 });
    expect(duplicateReview.status).toBe(409);

    const payouts = await request(app).get('/api/v1/users/me/payouts').set(authHeader(ctx.owner.token));
    expect(payouts.status).toBe(200);
    expect(payouts.body.data.payouts.length).toBeGreaterThan(0);
  });

  test('expires owner approval deadline idempotently', async () => {
    const ctx = await setupPublishedListing();
    const created = await request(app)
      .post('/api/v1/orders')
      .set(authHeader(ctx.buyer.token))
      .send({ listingId: ctx.listingId, orderType: 'sale', addressId: ctx.buyerAddressId });
    await OrderDeadline.updateOne(
      { order: created.body.data.order.id, type: 'owner_approval' },
      { $set: { dueAt: new Date(Date.now() - 1000) } }
    );
    await processExpiredDeadlines();
    await processExpiredDeadlines();
    const order = await request(app).get(`/api/v1/orders/${created.body.data.order.id}`).set(authHeader(ctx.buyer.token));
    expect(order.body.data.order.status).toBe('cancelled');
  });
});

describe('disputes notifications admin', () => {
  test('opens a dispute only for order parties and hides evidence from strangers', async () => {
    const ctx = await setupPublishedListing();
    const created = await request(app)
      .post('/api/v1/orders')
      .set(authHeader(ctx.buyer.token))
      .send({ listingId: ctx.listingId, orderType: 'sale', addressId: ctx.buyerAddressId });
    const orderId = created.body.data.order.id;
    const stranger = await openAccount();
    const forbidden = await request(app)
      .post(`/api/v1/orders/${orderId}/disputes`)
      .set(authHeader(stranger.token))
      .send({ category: 'shipping', description: 'محاولة فتح نزاع من مستخدم غير مشارك.' });
    expect(forbidden.status).toBe(403);

    const dispute = await request(app)
      .post(`/api/v1/orders/${orderId}/disputes`)
      .set(authHeader(ctx.buyer.token))
      .send({ category: 'shipping', description: 'الشحنة تأخرت ولم تصل في الموعد المتفق عليه.' });
    expect(dispute.status).toBe(201);

    const evidence = await request(app)
      .get(`/api/v1/disputes/${dispute.body.data.dispute._id}/evidence`)
      .set(authHeader(stranger.token));
    expect(evidence.status).toBe(403);
  });

  test('creates in-app notifications and blocks OTP over SMS', async () => {
    const ctx = await setupPublishedListing();
    await request(app)
      .post('/api/v1/orders')
      .set(authHeader(ctx.buyer.token))
      .send({ listingId: ctx.listingId, orderType: 'sale', addressId: ctx.buyerAddressId });

    await new Promise((resolve) => setTimeout(resolve, 50));
    const notifications = await request(app).get('/api/v1/notifications').set(authHeader(ctx.owner.token));
    expect(notifications.status).toBe(200);
    expect(notifications.body.data.notifications.length).toBeGreaterThan(0);

    await expect(notifyUser({ userId: ctx.owner.user.id, type: 'otp' })).rejects.toBeTruthy();
    expect(OTP_TYPES.has('otp')).toBe(true);
  });

  test('reports database health', async () => {
    const health = await request(app).get('/api/v1/health');
    expect(health.status).toBe(200);
    expect(health.body.data.database).toBe('connected');
  });

  test('logs in dashboard admin with email and password', async () => {
    const bcrypt = require('bcrypt');
    const { AdminAccount, ROLE_PERMISSIONS } = require('../src/features/admin/models/adminModels');
    await AdminAccount.create({
      email: 'dash.admin@dolabi.test',
      password: await bcrypt.hash('Demo1234', 10),
      fullName: 'Dash Admin',
      role: 'super_admin',
      permissions: ROLE_PERMISSIONS.super_admin,
    });

    const loginRes = await request(app)
      .post('/api/v1/admin/auth/login')
      .send({ email: 'dash.admin@dolabi.test', password: 'Demo1234' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.token).toBeTruthy();

    const overview = await request(app)
      .get('/api/v1/admin/dashboard/overview')
      .set({ Authorization: `Bearer ${loginRes.body.data.token}` });
    expect(overview.status).toBe(200);

    const listings = await request(app)
      .get('/api/v1/admin/listings')
      .set({ Authorization: `Bearer ${loginRes.body.data.token}` });
    expect(listings.status).toBe(200);
    expect(Array.isArray(listings.body.data.listings)).toBe(true);
  });

  test('protects admin dashboard and records settings audit', async () => {
    const denied = await request(app).get('/api/v1/admin/dashboard/overview');
    expect(denied.status).toBe(401);

    const overview = await request(app).get('/api/v1/admin/dashboard/overview').set(adminHeader());
    expect(overview.status).toBe(200);
    expect(overview.body.data.totalUsers).toBeGreaterThanOrEqual(0);

    const settings = await request(app)
      .patch('/api/v1/admin/settings')
      .set(adminHeader())
      .send({ key: 'marketplace.commission', value: { salePercent: 12 }, approved: false, reason: 'draft' });
    expect(settings.status).toBe(200);

    const logs = await request(app).get('/api/v1/admin/audit-logs').set(adminHeader());
    expect(logs.status).toBe(200);
  });
});
