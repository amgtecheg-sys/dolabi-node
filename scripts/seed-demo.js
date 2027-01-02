/**
 * Temporary demo data for local marketplace browsing.
 * Safe to re-run. The financial numbers are placeholders, not an approved policy.
 *
 * Usage: node scripts/seed-demo.js
 */
const path = require('path');
const bcrypt = require('bcrypt');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const { ensureDns } = require('../src/config/database');

dotenv.config({ path: path.join(__dirname, '..', 'config.env') });
ensureDns();

const DEMO_PASSWORD = 'Demo1234';
const DEMO_REASON = 'temporary demo data, not an approved business policy';

const { User, ACCOUNT_STATUS, IDENTITY_STATUS } = require('../src/features/auth/models/authModels');
const Category = require('../src/features/category/models/categoryModel');
const { UserAddress } = require('../src/features/addresses/models/addressModel');
const { Listing, LISTING_STATUS, MODERATION_STATUS, AVAILABILITY } = require('../src/features/listings/models/listingModel');
const { ListingImage } = require('../src/features/listing-images/models/listingImageModel');
const { Favorite } = require('../src/features/favorites/models/favoriteModel');
const { AdminAccount, ROLE_PERMISSIONS } = require('../src/features/admin/models/adminModels');
const { TEST_POLICY, upsertSetting } = require('../src/features/settings/services/settingsService');
const { Order } = require('../src/features/orders/models/orderModels');
const { createOrder } = require('../src/features/orders/services/orderService');
const { RentalReservation, RESERVATION_STATUS } = require('../src/features/availability/models/rentalReservationModel');
const { Notification } = require('../src/features/notifications/models/notificationModels');

const upsertUser = async ({ email, fullName, phoneNumber }) => {
  const password = await bcrypt.hash(DEMO_PASSWORD, 8);
  return User.findOneAndUpdate(
    { email },
    {
      $set: {
        fullName,
        email,
        password,
        phoneNumber,
        emailVerified: true,
        accountStatus: ACCOUNT_STATUS.ACTIVE,
        identityVerificationStatus: IDENTITY_STATUS.VERIFIED,
        roles: ['user'],
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );
};

const upsertAddress = async (userId, payload) =>
  UserAddress.findOneAndUpdate(
    { user: userId, label: payload.label },
    { $set: { ...payload, user: userId, isDefault: true } },
    { upsert: true, returnDocument: 'after' }
  );

const upsertCategory = async (payload) =>
  Category.findOneAndUpdate(
    { slug: payload.slug },
    { $set: { ...payload, isActive: true, deletedAt: null } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

const upsertListing = async (payload) =>
  Listing.findOneAndUpdate(
    { owner: payload.owner, physicalItemKey: payload.physicalItemKey },
    {
      $set: {
        ...payload,
        status: LISTING_STATUS.PUBLISHED,
        moderationStatus: MODERATION_STATUS.APPROVED,
        availability: payload.availability || AVAILABILITY.AVAILABLE,
        deletedAt: null,
        publishedAt: payload.publishedAt || new Date(),
        submittedAt: new Date(),
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

const seed = async () => {
  const uri = process.env.DB_URI || process.env.MONGODB_URI;
  if (!uri) throw new Error('DB_URI is not set');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });

  for (const key of ['currency', 'commission', 'deposit', 'shipping', 'deadlines', 'inspection', 'payout', 'reviews']) {
    await upsertSetting({
      key: `marketplace.${key}`,
      value: TEST_POLICY[key],
      approved: true,
      actor: 'seed-demo',
      reason: DEMO_REASON,
    });
  }

  const owner = await upsertUser({
    email: 'sara.owner@dolabi.test',
    fullName: 'سارة عادل',
    phoneNumber: '+201000000001',
  });
  const buyer = await upsertUser({
    email: 'omar.buyer@dolabi.test',
    fullName: 'عمر حسن',
    phoneNumber: '+201000000002',
  });

  const ownerAddress = await upsertAddress(owner._id, {
    label: 'المنزل',
    city: 'Cairo',
    area: 'Maadi',
    street: 'شارع 9',
    building: '12',
  });
  const buyerAddress = await upsertAddress(buyer._id, {
    label: 'المنزل',
    city: 'Giza',
    area: 'Dokki',
    street: 'شارع التحرير',
    building: '4',
  });

  const women = await upsertCategory({
    nameEn: 'Women',
    nameAr: 'نساء',
    slug: 'demo-women',
    descriptionEn: 'Temporary demo category',
    descriptionAr: 'تصنيف تجريبي مؤقت',
    image: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=800&q=80',
    sortOrder: 1,
  });
  const dresses = await upsertCategory({
    nameEn: 'Dresses',
    nameAr: 'فساتين',
    slug: 'demo-dresses',
    parent: women._id,
    image: 'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=800&q=80',
    sortOrder: 1,
  });
  const men = await upsertCategory({
    nameEn: 'Men',
    nameAr: 'رجال',
    slug: 'demo-men',
    image: 'https://images.unsplash.com/photo-1617137968427-85924c800a22?auto=format&fit=crop&w=800&q=80',
    sortOrder: 2,
  });
  const suits = await upsertCategory({
    nameEn: 'Suits',
    nameAr: 'بدل',
    slug: 'demo-suits',
    parent: men._id,
    image: 'https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=800&q=80',
    sortOrder: 1,
  });

  const upsertListingImage = async ({ listing, owner, storageKey, url, sortOrder = 0, isPrimary = false }) =>
    ListingImage.findOneAndUpdate(
      { listing, storageKey },
      {
        $set: {
          listing,
          owner,
          storageProvider: 'remote',
          storageKey,
          url,
          mimeType: 'image/jpeg',
          size: 1,
          width: 800,
          height: 1000,
          sortOrder,
          isPrimary,
          moderationStatus: 'approved',
          deletedAt: null,
        },
      },
      { upsert: true, returnDocument: 'after' }
    );

  const dress = await upsertListing({
    owner: owner._id,
    physicalItemKey: 'demo-red-dress',
    category: women._id,
    subcategory: dresses._id,
    title: 'فستان سهرة أحمر',
    description: 'فستان مناسبات تجريبي بحالة ممتازة، متاح للبيع أو التأجير.',
    size: 'm',
    color: 'red',
    gender: 'women',
    occasion: 'wedding',
    brand: 'Demo Atelier',
    condition: 'used',
    listingType: 'both',
    salePrice: 3500,
    rentalPrice: 900,
    currency: 'EGP',
    address: ownerAddress._id,
    isFeatured: true,
  });
  const suit = await upsertListing({
    owner: owner._id,
    physicalItemKey: 'demo-black-suit',
    category: men._id,
    subcategory: suits._id,
    title: 'بدلة رجالي سوداء',
    description: 'بدلة مناسبات تجريبية للبيع فقط.',
    size: 'l',
    color: 'black',
    gender: 'men',
    occasion: 'formal',
    condition: 'new',
    listingType: 'sale',
    salePrice: 4200,
    currency: 'EGP',
    address: ownerAddress._id,
    isFeatured: false,
  });
  const abaya = await upsertListing({
    owner: owner._id,
    physicalItemKey: 'demo-beige-abaya',
    category: women._id,
    subcategory: dresses._id,
    title: 'عباية بيج للمناسبات',
    description: 'قطعة تجريبية للإيجار فقط.',
    size: 'm',
    color: 'beige',
    gender: 'women',
    occasion: 'engagement',
    condition: 'used',
    listingType: 'rent',
    rentalPrice: 650,
    currency: 'EGP',
    address: ownerAddress._id,
  });

  await upsertListingImage({
    listing: dress._id,
    owner: owner._id,
    storageKey: 'demo-red-dress-1',
    url: 'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=800&q=80',
    sortOrder: 0,
    isPrimary: true,
  });
  await upsertListingImage({
    listing: dress._id,
    owner: owner._id,
    storageKey: 'demo-red-dress-2',
    url: 'https://images.unsplash.com/photo-1566174053879-31528523f8ae?auto=format&fit=crop&w=800&q=80',
    sortOrder: 1,
  });
  await upsertListingImage({
    listing: suit._id,
    owner: owner._id,
    storageKey: 'demo-black-suit-1',
    url: 'https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=800&q=80',
    sortOrder: 0,
    isPrimary: true,
  });
  await upsertListingImage({
    listing: abaya._id,
    owner: owner._id,
    storageKey: 'demo-beige-abaya-1',
    url: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80',
    sortOrder: 0,
    isPrimary: true,
  });

  await Favorite.updateOne(
    { user: buyer._id, listing: dress._id },
    { $setOnInsert: { user: buyer._id, listing: dress._id } },
    { upsert: true }
  );

  const existingOrder = await Order.findOne({ buyer: buyer._id, listing: suit._id });
  let order = existingOrder;
  if (!order) {
    const buyerDoc = await User.findById(buyer._id);
    order = await createOrder(buyerDoc, {
      listingId: String(suit._id),
      orderType: 'sale',
      addressId: String(buyerAddress._id),
    });
  }

  const rentalStart = new Date('2026-12-24T00:00:00.000Z');
  const rentalEnd = new Date('2026-12-27T00:00:00.000Z');
  await RentalReservation.updateOne(
    { bookingReference: 'DEMO-RSV-ABAYA' },
    {
      $setOnInsert: {
        listing: abaya._id,
        bookingReference: 'DEMO-RSV-ABAYA',
        startDate: rentalStart,
        endDate: rentalEnd,
        status: RESERVATION_STATUS.CONFIRMED,
        createdBy: buyer._id,
      },
    },
    { upsert: true }
  );

  await Notification.updateOne(
    { idempotencyKey: 'demo:order.created:owner' },
    {
      $setOnInsert: {
        user: owner._id,
        title: 'طلب جديد',
        body: 'وصلك طلب تجريبي على بدلة رجالي سوداء.',
        type: 'order.created',
        data: { orderId: String(order._id) },
        channel: 'in_app',
        sentStatus: 'sent',
        idempotencyKey: 'demo:order.created:owner',
        sentAt: new Date(),
      },
    },
    { upsert: true }
  );

  const adminPassword = await bcrypt.hash(DEMO_PASSWORD, 8);
  await AdminAccount.updateOne(
    { email: 'admin@dolabi.test' },
    {
      $set: {
        email: 'admin@dolabi.test',
        password: adminPassword,
        fullName: 'Demo Admin',
        role: 'super_admin',
        permissions: ROLE_PERMISSIONS.super_admin,
        status: 'active',
      },
    },
    { upsert: true }
  );

  console.log('Demo data ready.');
  console.log('Password for all demo accounts: Demo1234');
  console.log('Owner: sara.owner@dolabi.test');
  console.log('Buyer: omar.buyer@dolabi.test');
  console.log('Admin: admin@dolabi.test');
  console.log(`Listings: ${dress.title}, ${suit.title}, ${abaya.title}`);
  console.log(`Sample order: ${order.orderNumber || order.id || order._id}`);
};

seed()
  .catch((err) => {
    console.error('Demo seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });
