jest.mock('../src/features/moderation/services/geminiModerationService', () => ({
  moderateListing: jest.fn(),
}));

const fs = require('fs');
const os = require('os');
const path = require('path');
const sharp = require('sharp');
const { connect, clear, disconnect } = require('./helpers/db');
const { request, app, buildUser, authHeader, codeFor } = require('./helpers/http');
const generateToken = require('../src/utils/generateToken');
const { User } = require('../src/features/auth/models/authModels');
const { Listing } = require('../src/features/listings/models/listingModel');
const { reserveForOrder } = require('../src/features/listings/services/listingAvailabilityService');
const geminiModerationService = require('../src/features/moderation/services/geminiModerationService');

const adminToken = () => generateToken({ uid: 'admin-test', email: 'admin@dolabi.test' });
const adminHeader = () => ({ Authorization: `Bearer ${adminToken()}` });

const uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dolabi-listings-'));
process.env.UPLOADS_PATH = uploadsDir;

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

const createCategory = (body) =>
  request(app).post('/api/v1/admin/categories').set(adminHeader()).send(body);

const jpegBuffer = () =>
  sharp({
    create: { width: 32, height: 32, channels: 3, background: { r: 180, g: 40, b: 80 } },
  })
    .jpeg()
    .toBuffer();

const listingPayload = (categoryId, overrides = {}) => ({
  physicalItemKey: `item-${Date.now()}-${Math.random().toString(16).slice(2)}`,
  categoryId,
  title: 'فستان سهرة أحمر',
  description: 'فستان مناسبات بحالة ممتازة وجاهز للبيع أو التأجير.',
  condition: 'used',
  listingType: 'sale',
  salePrice: 1500,
  currency: 'EGP',
  attributes: {},
  ...overrides,
});

beforeAll(async () => {
  await connect();
});

afterEach(async () => {
  await clear();
  geminiModerationService.moderateListing.mockReset();
});

afterAll(async () => {
  await disconnect();
  fs.rmSync(uploadsDir, { recursive: true, force: true });
});

describe('categories', () => {
  test('creates a category and rejects duplicate slugs', async () => {
    const created = await createCategory({ nameEn: 'Women', nameAr: 'نساء', slug: 'women' });
    expect(created.status).toBe(201);
    expect(created.body.data.category.slug).toBe('women');

    const duplicate = await createCategory({ nameEn: 'Women 2', nameAr: 'نساء 2', slug: 'women' });
    expect(duplicate.status).toBe(409);
  });

  test('creates a subcategory and rejects a missing parent', async () => {
    const parent = await createCategory({ nameEn: 'Women', nameAr: 'نساء', slug: 'women' });
    const child = await createCategory({
      nameEn: 'Dresses',
      nameAr: 'فساتين',
      slug: 'women-dresses',
      parent: parent.body.data.category.id,
    });
    expect(child.status).toBe(201);
    expect(child.body.data.category.parent).toBe(parent.body.data.category.id);

    const missing = await createCategory({
      nameEn: 'Suits',
      nameAr: 'بدل',
      parent: '64b0f0f0f0f0f0f0f0f0f0f0',
    });
    expect(missing.status).toBe(400);
  });

  test('returns only active public categories', async () => {
    const active = await createCategory({ nameEn: 'Men', nameAr: 'رجال', slug: 'men' });
    const hidden = await createCategory({ nameEn: 'Kids', nameAr: 'أطفال', slug: 'kids', isActive: false });
    expect(hidden.status).toBe(201);

    const list = await request(app).get('/api/v1/categories');
    expect(list.status).toBe(200);
    const ids = list.body.data.categories.map((item) => item.id);
    expect(ids).toContain(active.body.data.category.id);
    expect(ids).not.toContain(hidden.body.data.category.id);

    const tree = await request(app).get('/api/v1/categories/tree');
    expect(tree.status).toBe(200);
    expect(tree.body.data.categories[0].children).toEqual([]);
  });

  test('uploads a category image from the dashboard and returns it to users', async () => {
    const created = await request(app)
      .post('/api/v1/admin/categories')
      .set(adminHeader())
      .field('nameEn', 'Women')
      .field('nameAr', 'نساء')
      .field('isActive', 'true')
      .attach('image', await jpegBuffer(), 'women.jpg');

    expect(created.status).toBe(201);
    expect(created.body.data.category.image).toMatch(/\/uploads\/categories\//);
    expect(created.body.data.category.imageUrl).toBe(created.body.data.category.image);
    expect(created.body.data.category._id).toBe(created.body.data.category.id);

    const publicList = await request(app).get('/api/v1/categories');
    const publicCategory = publicList.body.data.categories.find((item) => item.id === created.body.data.category.id);
    expect(publicCategory.image).toBe(created.body.data.category.image);

    const updated = await request(app)
      .put(`/api/v1/admin/categories/${created.body.data.category.id}`)
      .set(adminHeader())
      .field('nameEn', 'Women')
      .field('nameAr', 'نساء')
      .field('isActive', 'true')
      .attach('image', await jpegBuffer(), 'women-updated.jpg');

    expect(updated.status).toBe(200);
    expect(updated.body.data.category.image).toMatch(/\/uploads\/categories\//);
    expect(updated.body.data.category.image).not.toBe(created.body.data.category.image);

    const toggled = await request(app)
      .patch(`/api/v1/admin/categories/${created.body.data.category.id}/status`)
      .set(adminHeader());
    expect(toggled.status).toBe(200);
    expect(toggled.body.data.category.isActive).toBe(false);
  });
});

describe('listings', () => {
  const setupCatalog = async () => {
    const women = await createCategory({ nameEn: 'Women', nameAr: 'نساء', slug: 'women' });
    const dresses = await createCategory({
      nameEn: 'Dresses',
      nameAr: 'فساتين',
      slug: 'dresses',
      parent: women.body.data.category.id,
    });
    const size = await request(app)
      .post('/api/v1/admin/attributes')
      .set(adminHeader())
      .send({
        key: 'size',
        nameEn: 'Size',
        nameAr: 'المقاس',
        type: 'select',
        options: [
          { key: 'm', labelEn: 'M', labelAr: 'م' },
          { key: 'l', labelEn: 'L', labelAr: 'ل' },
        ],
      });
    await request(app)
      .post(`/api/v1/admin/attributes/categories/${dresses.body.data.category.id}`)
      .set(adminHeader())
      .send({ attributeId: size.body.data.attribute.id, required: true, sortOrder: 1 });

    return {
      categoryId: women.body.data.category.id,
      subcategoryId: dresses.body.data.category.id,
    };
  };

  test('rejects listing creation without authentication', async () => {
    const catalog = await setupCatalog();
    const response = await request(app).post('/api/v1/listings').send(listingPayload(catalog.categoryId));
    expect(response.status).toBe(401);
  });

  test('creates a draft without identity verification and blocks publishing', async () => {
    const catalog = await setupCatalog();
    const account = await openAccount();
    const created = await request(app)
      .post('/api/v1/listings')
      .set(authHeader(account.token))
      .send(
        listingPayload(catalog.categoryId, {
          subcategoryId: catalog.subcategoryId,
          attributes: { size: 'm' },
        })
      );

    expect(created.status).toBe(201);
    expect(created.body.data.listing.status).toBe('draft');

    const publish = await request(app)
      .post(`/api/v1/listings/${created.body.data.listing.id}/submit`)
      .set(authHeader(account.token));
    expect(publish.status).toBe(403);
  });

  test('rejects incomplete listing data and unbound attributes', async () => {
    const catalog = await setupCatalog();
    const account = await openAccount();

    const incomplete = await request(app)
      .post('/api/v1/listings')
      .set(authHeader(account.token))
      .send({ categoryId: catalog.categoryId, title: 'قصير' });
    expect(incomplete.status).toBe(400);

    const unbound = await request(app)
      .post('/api/v1/listings')
      .set(authHeader(account.token))
      .send(
        listingPayload(catalog.categoryId, {
          subcategoryId: catalog.subcategoryId,
          attributes: { size: 'm', material: 'silk' },
        })
      );
    expect(unbound.status).toBe(400);
  });

  test('rejects invalid images and accepts a valid image', async () => {
    const catalog = await setupCatalog();
    const account = await openAccount();
    const created = await request(app)
      .post('/api/v1/listings')
      .set(authHeader(account.token))
      .send(
        listingPayload(catalog.categoryId, {
          subcategoryId: catalog.subcategoryId,
          attributes: { size: 'm' },
        })
      );

    const invalid = await request(app)
      .post(`/api/v1/listings/${created.body.data.listing.id}/images`)
      .set(authHeader(account.token))
      .attach('images', Buffer.from('not-an-image'), { filename: 'note.txt', contentType: 'text/plain' });
    expect(invalid.status).toBe(400);

    const valid = await request(app)
      .post(`/api/v1/listings/${created.body.data.listing.id}/images`)
      .set(authHeader(account.token))
      .attach('images', await jpegBuffer(), { filename: 'dress.jpg', contentType: 'image/jpeg' });
    expect(valid.status).toBe(201);
    expect(valid.body.data.images).toHaveLength(1);
    expect(valid.body.data.images[0].url).toBeTruthy();
    expect(valid.body.data.images[0].storageKey).toBeUndefined();

    const adminList = await request(app).get('/api/v1/admin/listings').set(adminHeader());
    expect(adminList.status).toBe(200);
    const listed = adminList.body.data.listings.find((item) => item.id === created.body.data.listing.id);
    expect(listed).toBeTruthy();
    expect(listed.images).toHaveLength(1);
    expect(listed.coverImage).toBe(valid.body.data.images[0].url);
    expect(listed.imageCount).toBe(1);
  });

  test('updates own listing and blocks editing another user listing', async () => {
    const catalog = await setupCatalog();
    const owner = await openAccount();
    const stranger = await openAccount();
    const created = await request(app)
      .post('/api/v1/listings')
      .set(authHeader(owner.token))
      .send(
        listingPayload(catalog.categoryId, {
          subcategoryId: catalog.subcategoryId,
          attributes: { size: 'm' },
        })
      );

    const updated = await request(app)
      .patch(`/api/v1/listings/${created.body.data.listing.id}`)
      .set(authHeader(owner.token))
      .send({ title: 'فستان سهرة معدل' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.listing.title).toBe('فستان سهرة معدل');

    const forbidden = await request(app)
      .patch(`/api/v1/listings/${created.body.data.listing.id}`)
      .set(authHeader(stranger.token))
      .send({ title: 'محاولة سرقة' });
    expect(forbidden.status).toBe(403);
  });

  test('archives a listing and keeps transaction-linked listings', async () => {
    const catalog = await setupCatalog();
    const owner = await openAccount();
    const created = await request(app)
      .post('/api/v1/listings')
      .set(authHeader(owner.token))
      .send(
        listingPayload(catalog.categoryId, {
          subcategoryId: catalog.subcategoryId,
          attributes: { size: 'm' },
        })
      );

    const archived = await request(app)
      .delete(`/api/v1/listings/${created.body.data.listing.id}`)
      .set(authHeader(owner.token));
    expect(archived.status).toBe(200);

    const stored = await Listing.findById(created.body.data.listing.id);
    expect(stored.status).toBe('archived');
    expect(stored.deletedAt).toBeTruthy();

    const second = await request(app)
      .post('/api/v1/listings')
      .set(authHeader(owner.token))
      .send(
        listingPayload(catalog.categoryId, {
          subcategoryId: catalog.subcategoryId,
          attributes: { size: 'l' },
        })
      );
    await Listing.updateOne(
      { _id: second.body.data.listing.id },
      { $set: { activeOrderId: second.body.data.listing.id, status: 'published' } }
    );
    const archivedLinked = await request(app)
      .delete(`/api/v1/listings/${second.body.data.listing.id}`)
      .set(authHeader(owner.token));
    expect(archivedLinked.status).toBe(200);
    const linked = await Listing.findById(second.body.data.listing.id);
    expect(linked).toBeTruthy();
    expect(linked.status).toBe('archived');
  });

  test('prevents duplicate listings for the same physical item', async () => {
    const catalog = await setupCatalog();
    const owner = await openAccount();
    const payload = listingPayload(catalog.categoryId, {
      subcategoryId: catalog.subcategoryId,
      attributes: { size: 'm' },
      physicalItemKey: 'dress-001',
    });

    const first = await request(app).post('/api/v1/listings').set(authHeader(owner.token)).send(payload);
    expect(first.status).toBe(201);
    const second = await request(app).post('/api/v1/listings').set(authHeader(owner.token)).send(payload);
    expect(second.status).toBe(409);
  });

  test('handles Gemini failure, rejection, approval, and pending visibility', async () => {
    const catalog = await setupCatalog();
    const owner = await openAccount();
    await verifyIdentity(owner.user.id);

    const createReadyListing = async (key) => {
      const created = await request(app)
        .post('/api/v1/listings')
        .set(authHeader(owner.token))
        .send(
          listingPayload(catalog.categoryId, {
            subcategoryId: catalog.subcategoryId,
            attributes: { size: 'm' },
            physicalItemKey: key,
          })
        );
      await request(app)
        .post(`/api/v1/listings/${created.body.data.listing.id}/images`)
        .set(authHeader(owner.token))
        .attach('images', await jpegBuffer(), { filename: 'dress.jpg', contentType: 'image/jpeg' });
      return created.body.data.listing.id;
    };

    geminiModerationService.moderateListing.mockRejectedValueOnce(new Error('Gemini unavailable'));
    const failedId = await createReadyListing('gemini-fail');
    const failed = await request(app).post(`/api/v1/listings/${failedId}/submit`).set(authHeader(owner.token));
    expect(failed.status).toBe(200);
    expect(failed.body.data.listing.status).toBe('pending_review');

    const publicPending = await request(app).get(`/api/v1/listings/${failedId}`);
    expect(publicPending.status).toBe(404);

    geminiModerationService.moderateListing.mockResolvedValueOnce({
      decision: 'rejected',
      reasons: ['الصورة غير مناسبة'],
      flags: ['unsafe'],
    });
    const rejectedId = await createReadyListing('gemini-reject');
    const rejected = await request(app).post(`/api/v1/listings/${rejectedId}/submit`).set(authHeader(owner.token));
    expect(rejected.body.data.listing.status).toBe('rejected');
    expect(rejected.body.data.listing.rejectionReason).toContain('الصورة غير مناسبة');

    geminiModerationService.moderateListing.mockResolvedValueOnce({
      decision: 'approved',
      reasons: [],
      flags: [],
    });
    const approvedId = await createReadyListing('gemini-approve');
    const submitted = await request(app).post(`/api/v1/listings/${approvedId}/submit`).set(authHeader(owner.token));
    expect(submitted.body.data.listing.status).toBe('pending_review');

    const approve = await request(app).post(`/api/v1/admin/listings/${approvedId}/approve`).set(adminHeader());
    expect(approve.status).toBe(200);
    expect(approve.body.data.listing.status).toBe('published');

    const publicApproved = await request(app).get(`/api/v1/listings/${approvedId}`);
    expect(publicApproved.status).toBe(200);
    expect(publicApproved.body.data.listing.owner.email).toBeUndefined();
    expect(publicApproved.body.data.listing.owner.phoneNumber).toBeUndefined();
    expect(JSON.stringify(publicApproved.body)).not.toContain(owner.payload.email);
  });

  test('searches published listings and hides drafts', async () => {
    const catalog = await setupCatalog();
    const owner = await openAccount();
    await verifyIdentity(owner.user.id);

    const draft = await request(app)
      .post('/api/v1/listings')
      .set(authHeader(owner.token))
      .send(
        listingPayload(catalog.categoryId, {
          subcategoryId: catalog.subcategoryId,
          attributes: { size: 'm' },
          physicalItemKey: 'draft-item',
        })
      );

    geminiModerationService.moderateListing.mockResolvedValue({
      decision: 'needs_human_review',
      reasons: [],
      flags: [],
    });
    const published = await request(app)
      .post('/api/v1/listings')
      .set(authHeader(owner.token))
      .send(
        listingPayload(catalog.categoryId, {
          subcategoryId: catalog.subcategoryId,
          attributes: { size: 'l' },
          physicalItemKey: 'published-item',
          title: 'بدلة رجالي سوداء',
        })
      );
    await request(app)
      .post(`/api/v1/listings/${published.body.data.listing.id}/images`)
      .set(authHeader(owner.token))
      .attach('images', await jpegBuffer(), { filename: 'suit.jpg', contentType: 'image/jpeg' });
    await request(app).post(`/api/v1/listings/${published.body.data.listing.id}/submit`).set(authHeader(owner.token));
    await request(app).post(`/api/v1/admin/listings/${published.body.data.listing.id}/approve`).set(adminHeader());

    const search = await request(app).get('/api/v1/listings/search').query({ q: 'بدلة', size: 'l' });
    expect(search.status).toBe(200);
    const ids = search.body.data.listings.map((item) => item.id);
    expect(ids).toContain(published.body.data.listing.id);
    expect(ids).not.toContain(draft.body.data.listing.id);

    const publicList = await request(app).get('/api/v1/listings');
    expect(publicList.body.data.listings.every((item) => item.status === undefined)).toBe(true);
  });

  test('prevents race conditions when reserving a listing', async () => {
    const catalog = await setupCatalog();
    const owner = await openAccount();
    const created = await request(app)
      .post('/api/v1/listings')
      .set(authHeader(owner.token))
      .send(
        listingPayload(catalog.categoryId, {
          subcategoryId: catalog.subcategoryId,
          attributes: { size: 'm' },
        })
      );

    await Listing.updateOne(
      { _id: created.body.data.listing.id },
      {
        $set: {
          status: 'published',
          moderationStatus: 'approved',
          availability: 'available',
          publishedAt: new Date(),
        },
      }
    );

    const results = await Promise.allSettled([
      reserveForOrder(created.body.data.listing.id, created.body.data.listing.id),
      reserveForOrder(created.body.data.listing.id, owner.user.id),
    ]);

    const fulfilled = results.filter((item) => item.status === 'fulfilled');
    const rejected = results.filter((item) => item.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
  });
});
