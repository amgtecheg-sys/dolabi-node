const { localizeCategory } = require('../../../../utils/localize');
const fileUrl = require('../../../utils/fileUrl');

const toCategory = (doc, locale, { admin = false } = {}) => {
  if (!doc) return null;
  const localized = localizeCategory(doc, locale);
  const payload = {
    id: String(localized._id),
    name: localized.name,
    slug: localized.slug,
    description: localized.description || '',
    parent: localized.parent ? String(localized.parent._id || localized.parent) : null,
    image: fileUrl(localized.image),
    imageUrl: fileUrl(localized.image),
    icon: fileUrl(localized.icon),
    isActive: localized.isActive,
    sortOrder: localized.sortOrder,
    createdAt: localized.createdAt,
    updatedAt: localized.updatedAt,
  };

  if (admin) {
    payload._id = payload.id;
    payload.nameEn = doc.nameEn;
    payload.nameAr = doc.nameAr;
    payload.descriptionEn = doc.descriptionEn || '';
    payload.descriptionAr = doc.descriptionAr || '';
  }

  return payload;
};

const toCategoryTree = (categories, locale, options) => {
  const nodes = categories.map((category) => ({
    ...toCategory(category, locale, options),
    children: [],
  }));
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const roots = [];

  nodes.forEach((node) => {
    if (node.parent && byId.has(node.parent)) {
      byId.get(node.parent).children.push(node);
    } else {
      roots.push(node);
    }
  });

  return roots;
};

module.exports = { toCategory, toCategoryTree };
