const { pickLocalized } = require('../../../../utils/localize');

const toAttribute = (attribute, locale, { admin = false } = {}) => {
  if (!attribute) return null;
  const payload = {
    id: String(attribute._id),
    key: attribute.key,
    name: pickLocalized(attribute, 'name', locale),
    type: attribute.type,
    options: (attribute.options || [])
      .filter((option) => admin || option.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((option) => ({
        key: option.key,
        label: locale === 'ar' ? option.labelAr || option.labelEn : option.labelEn || option.labelAr,
        ...(admin ? { labelEn: option.labelEn, labelAr: option.labelAr, isActive: option.isActive } : {}),
      })),
    isActive: attribute.isActive,
  };
  if (admin) {
    payload.nameEn = attribute.nameEn;
    payload.nameAr = attribute.nameAr;
  }
  return payload;
};

const toCategoryAttribute = (binding, locale, options) => ({
  required: binding.required,
  sortOrder: binding.sortOrder,
  isActive: binding.isActive,
  attribute: toAttribute(binding.attribute, locale, options),
});

module.exports = { toAttribute, toCategoryAttribute };
