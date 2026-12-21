const APIError = require('../../../utils/apiError');
const { recordAudit } = require('../../auth/services/authService');
const Category = require('../../category/models/categoryModel');
const { Attribute } = require('../models/attributeModel');
const { CategoryAttribute } = require('../models/categoryAttributeModel');

const findAttribute = async (id) => {
  const attribute = await Attribute.findOne({ _id: id, deletedAt: null });
  if (!attribute) throw new APIError('errors.attributeNotFound', 404, { id });
  return attribute;
};

const assertOptionsForType = (type, options = []) => {
  if (['select', 'multi_select'].includes(type) && !options.length) {
    throw new APIError('errors.attributeOptionsRequired', 400);
  }
};

const createAttribute = async (payload, admin, meta) => {
  assertOptionsForType(payload.type, payload.options);
  const existing = await Attribute.findOne({ key: payload.key, deletedAt: null });
  if (existing) throw new APIError('errors.attributeKeyTaken', 409);

  const attribute = await Attribute.create({
    key: payload.key,
    nameEn: payload.nameEn,
    nameAr: payload.nameAr,
    type: payload.type,
    options: payload.options || [],
    isActive: payload.isActive !== false,
  });

  await recordAudit(meta, {
    action: 'admin.attribute_created',
    targetType: 'attribute',
    targetId: attribute._id,
    metadata: { adminUid: admin.uid, key: attribute.key },
  });
  return attribute;
};

const updateAttribute = async (id, payload, admin, meta) => {
  const attribute = await findAttribute(id);
  if (payload.key && payload.key !== attribute.key) {
    const taken = await Attribute.findOne({ key: payload.key, deletedAt: null, _id: { $ne: id } });
    if (taken) throw new APIError('errors.attributeKeyTaken', 409);
    attribute.key = payload.key;
  }

  ['nameEn', 'nameAr', 'type', 'options', 'isActive'].forEach((field) => {
    if (payload[field] !== undefined) attribute[field] = payload[field];
  });
  assertOptionsForType(attribute.type, attribute.options);
  await attribute.save();

  await recordAudit(meta, {
    action: 'admin.attribute_updated',
    targetType: 'attribute',
    targetId: attribute._id,
    metadata: { adminUid: admin.uid, fields: Object.keys(payload) },
  });
  return attribute;
};

const deactivateAttribute = async (id, admin, meta) => {
  const attribute = await findAttribute(id);
  attribute.isActive = false;
  await attribute.save();
  await recordAudit(meta, {
    action: 'admin.attribute_deactivated',
    targetType: 'attribute',
    targetId: attribute._id,
    metadata: { adminUid: admin.uid },
  });
  return attribute;
};

const listAttributes = async ({ includeInactive = false } = {}) =>
  Attribute.find({
    deletedAt: null,
    ...(includeInactive ? {} : { isActive: true }),
  }).sort({ key: 1 });

const assertCategoryExists = async (categoryId) => {
  const category = await Category.findOne({ _id: categoryId, deletedAt: null });
  if (!category) throw new APIError('errors.categoryNotFound', 404, { id: categoryId });
  return category;
};

const bindToCategory = async (categoryId, payload, admin, meta) => {
  await assertCategoryExists(categoryId);
  const attribute = await findAttribute(payload.attributeId);
  if (!attribute.isActive) throw new APIError('errors.attributeInactive', 400);

  const binding = await CategoryAttribute.findOneAndUpdate(
    { category: categoryId, attribute: attribute._id },
    {
      $set: {
        required: payload.required === true,
        sortOrder: payload.sortOrder || 0,
        isActive: payload.isActive !== false,
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  await recordAudit(meta, {
    action: 'admin.category_attribute_bound',
    targetType: 'category',
    targetId: categoryId,
    metadata: { adminUid: admin.uid, attributeId: String(attribute._id) },
  });
  return binding.populate('attribute');
};

const updateCategoryBinding = async (categoryId, attributeId, payload, admin, meta) => {
  const binding = await CategoryAttribute.findOne({ category: categoryId, attribute: attributeId });
  if (!binding) throw new APIError('errors.categoryAttributeNotFound', 404);
  ['required', 'sortOrder', 'isActive'].forEach((field) => {
    if (payload[field] !== undefined) binding[field] = payload[field];
  });
  await binding.save();
  await recordAudit(meta, {
    action: 'admin.category_attribute_updated',
    targetType: 'category',
    targetId: categoryId,
    metadata: { adminUid: admin.uid, attributeId },
  });
  return binding.populate('attribute');
};

const unbindFromCategory = async (categoryId, attributeId, admin, meta) => {
  const binding = await CategoryAttribute.findOneAndDelete({ category: categoryId, attribute: attributeId });
  if (!binding) throw new APIError('errors.categoryAttributeNotFound', 404);
  await recordAudit(meta, {
    action: 'admin.category_attribute_unbound',
    targetType: 'category',
    targetId: categoryId,
    metadata: { adminUid: admin.uid, attributeId },
  });
};

const getBindingsForCategory = async (categoryId, { publicOnly = true } = {}) => {
  const category = await Category.findOne({
    _id: categoryId,
    deletedAt: null,
    ...(publicOnly ? { isActive: true } : {}),
  });
  if (!category) throw new APIError('errors.categoryNotFound', 404, { id: categoryId });

  const categoryIds = [category._id];
  if (category.parent) categoryIds.push(category.parent);

  const bindings = await CategoryAttribute.find({
    category: { $in: categoryIds },
    ...(publicOnly ? { isActive: true } : {}),
  })
    .populate('attribute')
    .sort({ sortOrder: 1 });

  const byKey = new Map();
  bindings.forEach((binding) => {
    if (!binding.attribute || binding.attribute.deletedAt) return;
    if (publicOnly && !binding.attribute.isActive) return;
    const key = binding.attribute.key;
    const current = byKey.get(key);
    if (!current || String(binding.category) === String(category._id)) {
      byKey.set(key, binding);
    }
  });

  return [...byKey.values()].sort((a, b) => a.sortOrder - b.sortOrder);
};

const normalizeValue = (attribute, rawValue) => {
  if (rawValue === undefined || rawValue === null || rawValue === '') return undefined;

  if (attribute.type === 'select') {
    const value = String(rawValue).trim().toLowerCase();
    const allowed = attribute.options.filter((option) => option.isActive).map((option) => option.key);
    if (!allowed.includes(value)) throw new APIError('errors.attributeValueInvalid', 400, { key: attribute.key });
    return value;
  }

  if (attribute.type === 'multi_select') {
    const values = (Array.isArray(rawValue) ? rawValue : [rawValue]).map((item) => String(item).trim().toLowerCase());
    const allowed = new Set(attribute.options.filter((option) => option.isActive).map((option) => option.key));
    if (!values.length || values.some((value) => !allowed.has(value))) {
      throw new APIError('errors.attributeValueInvalid', 400, { key: attribute.key });
    }
    return [...new Set(values)];
  }

  if (attribute.type === 'number') {
    const value = Number(rawValue);
    if (!Number.isFinite(value)) throw new APIError('errors.attributeValueInvalid', 400, { key: attribute.key });
    return value;
  }

  if (attribute.type === 'boolean') {
    if (typeof rawValue === 'boolean') return rawValue;
    if (rawValue === 'true' || rawValue === 'false') return rawValue === 'true';
    throw new APIError('errors.attributeValueInvalid', 400, { key: attribute.key });
  }

  const text = String(rawValue).trim();
  if (!text || text.length > 200) throw new APIError('errors.attributeValueInvalid', 400, { key: attribute.key });
  return text;
};

const validateListingAttributes = async (categoryId, subcategoryId, attributes = {}) => {
  const targetCategoryId = subcategoryId || categoryId;
  const bindings = await getBindingsForCategory(targetCategoryId, { publicOnly: true });
  const allowed = new Map(bindings.map((binding) => [binding.attribute.key, binding]));
  const incoming = attributes && typeof attributes === 'object' ? attributes : {};

  Object.keys(incoming).forEach((key) => {
    if (!allowed.has(key)) throw new APIError('errors.attributeNotAllowed', 400, { key });
  });

  const normalized = {};
  for (const binding of bindings) {
    const key = binding.attribute.key;
    const value = normalizeValue(binding.attribute, incoming[key]);
    if (binding.required && (value === undefined || (Array.isArray(value) && !value.length))) {
      throw new APIError('errors.attributeRequired', 400, { key });
    }
    if (value !== undefined) normalized[key] = value;
  }

  return normalized;
};

module.exports = {
  createAttribute,
  updateAttribute,
  deactivateAttribute,
  listAttributes,
  findAttribute,
  bindToCategory,
  updateCategoryBinding,
  unbindFromCategory,
  getBindingsForCategory,
  validateListingAttributes,
};
