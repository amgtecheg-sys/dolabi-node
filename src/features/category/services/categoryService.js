const APIError = require('../../../utils/apiError');
const slugify = require('../../../utils/slugify');
const { recordAudit } = require('../../auth/services/authService');
const Category = require('../models/categoryModel');
const { saveCategoryImage, deleteCategoryImage } = require('./categoryImageService');

const activeFilter = { isActive: true, deletedAt: null };

const getListingModel = () => {
  try {
    return require('../../listings/models/listingModel');
  } catch (_err) {
    return null;
  }
};

const findActiveById = async (id) => {
  const category = await Category.findOne({ _id: id, ...activeFilter });
  if (!category) throw new APIError('errors.categoryNotFound', 404, { id });
  return category;
};

const findAdminById = async (id) => {
  const category = await Category.findOne({ _id: id, deletedAt: null });
  if (!category) throw new APIError('errors.categoryNotFound', 404, { id });
  return category;
};

const assertParentExists = async (parentId, { allowInactive = false } = {}) => {
  if (!parentId) return null;
  const parent = await Category.findOne({
    _id: parentId,
    deletedAt: null,
    ...(allowInactive ? {} : { isActive: true }),
  });
  if (!parent) throw new APIError('errors.categoryParentNotFound', 400, { id: parentId });
  return parent;
};

const assertNoCycle = async (categoryId, parentId) => {
  if (!parentId) return;
  if (String(categoryId) === String(parentId)) {
    throw new APIError('errors.categoryCycle', 400);
  }

  let currentId = parentId;
  const visited = new Set([String(categoryId)]);

  while (currentId) {
    const key = String(currentId);
    if (visited.has(key)) throw new APIError('errors.categoryCycle', 400);
    visited.add(key);
    const current = await Category.findById(currentId).select('parent');
    currentId = current?.parent || null;
  }
};

const assertSlugAvailable = async (slug, excludeId) => {
  const existing = await Category.findOne({
    slug,
    deletedAt: null,
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  }).select('_id');
  if (existing) throw new APIError('errors.categorySlugTaken', 409);
};

const resolveSlug = (payload, fallbackName) => {
  const slug = slugify(payload.slug || fallbackName);
  if (!slug) throw new APIError('errors.categorySlugInvalid', 400);
  return slug;
};

const listPublic = async (query = {}) => {
  const filter = { ...activeFilter };
  if (query.parent === '' || query.parent === null) filter.parent = null;
  else if (query.parent) filter.parent = query.parent;
  return Category.find(filter).sort({ sortOrder: 1, createdAt: 1 });
};

const getPublicTree = async () =>
  Category.find(activeFilter).sort({ sortOrder: 1, createdAt: 1 });

const getPublicById = async (id) => findActiveById(id);

const getPublicChildren = async (id) => {
  await findActiveById(id);
  return Category.find({ parent: id, ...activeFilter }).sort({ sortOrder: 1, createdAt: 1 });
};

const createCategory = async (payload, admin, meta, file) => {
  await assertParentExists(payload.parent, { allowInactive: true });
  const slug = resolveSlug(payload, payload.nameEn);
  await assertSlugAvailable(slug);
  const image = file ? await saveCategoryImage(file) : payload.image || null;

  const category = await Category.create({
    nameEn: payload.nameEn,
    nameAr: payload.nameAr,
    slug,
    descriptionEn: payload.descriptionEn || '',
    descriptionAr: payload.descriptionAr || '',
    parent: payload.parent || null,
    image,
    icon: payload.icon || null,
    isActive: payload.isActive !== false,
    sortOrder: payload.sortOrder || 0,
  });

  await recordAudit(meta, {
    action: 'admin.category_created',
    targetType: 'category',
    targetId: category._id,
    metadata: { adminUid: admin.uid, slug: category.slug },
  });

  return category;
};

const updateCategory = async (id, payload = {}, admin, meta, file) => {
  const category = await findAdminById(id);
  const previousImage = category.image;

  if (payload.parent !== undefined) {
    await assertParentExists(payload.parent, { allowInactive: true });
    await assertNoCycle(category._id, payload.parent);
    category.parent = payload.parent || null;
  }

  if (payload.slug || payload.nameEn) {
    const slug = resolveSlug({ slug: payload.slug || category.slug }, payload.nameEn || category.nameEn);
    await assertSlugAvailable(slug, category._id);
    category.slug = slug;
  }

  ['nameEn', 'nameAr', 'descriptionEn', 'descriptionAr', 'icon', 'isActive', 'sortOrder'].forEach((field) => {
    if (payload[field] !== undefined) category[field] = payload[field];
  });

  if (file) category.image = await saveCategoryImage(file);
  else if (payload.image !== undefined) category.image = payload.image || null;

  await category.save();
  if (previousImage && previousImage !== category.image) {
    await deleteCategoryImage(previousImage);
  }
  await recordAudit(meta, {
    action: 'admin.category_updated',
    targetType: 'category',
    targetId: category._id,
    metadata: { adminUid: admin.uid, fields: Object.keys(payload) },
  });
  return category;
};

const countLinkedListings = async (categoryId) => {
  const Listing = getListingModel();
  if (!Listing) return 0;
  return Listing.countDocuments({
    $or: [{ category: categoryId }, { subcategory: categoryId }],
    deletedAt: null,
    status: { $nin: ['archived'] },
  });
};

const deleteCategory = async (id, admin, meta) => {
  const category = await findAdminById(id);
  const childCount = await Category.countDocuments({ parent: category._id, deletedAt: null });
  if (childCount) throw new APIError('errors.categoryHasChildren', 409);

  const listingCount = await countLinkedListings(category._id);
  if (listingCount) {
    category.isActive = false;
    await category.save();
    await recordAudit(meta, {
      action: 'admin.category_deactivated',
      targetType: 'category',
      targetId: category._id,
      metadata: { adminUid: admin.uid, listingCount, reason: 'linked_listings' },
    });
    return { category, deactivated: true, listingCount };
  }

  category.isActive = false;
  category.deletedAt = new Date();
  await category.save();
  await recordAudit(meta, {
    action: 'admin.category_deleted',
    targetType: 'category',
    targetId: category._id,
    metadata: { adminUid: admin.uid },
  });
  return { category, deactivated: false, listingCount: 0 };
};

const toggleCategoryStatus = async (id, isActive, admin, meta) => {
  const category = await findAdminById(id);
  category.isActive = typeof isActive === 'boolean' ? isActive : !category.isActive;
  await category.save();
  await recordAudit(meta, {
    action: 'admin.category_updated',
    targetType: 'category',
    targetId: category._id,
    metadata: { adminUid: admin.uid, fields: ['isActive'], isActive: category.isActive },
  });
  return category;
};

const listAdmin = async () =>
  Category.find({ deletedAt: null }).sort({ sortOrder: 1, createdAt: 1 });

module.exports = {
  listPublic,
  getPublicTree,
  getPublicById,
  getPublicChildren,
  createCategory,
  updateCategory,
  toggleCategoryStatus,
  deleteCategory,
  listAdmin,
  findAdminById,
  findActiveById,
};
