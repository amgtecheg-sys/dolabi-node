const Joi = require('joi');
const { objectId } = require('../../../utils/mongoId');

const slugRule = Joi.string()
  .trim()
  .lowercase()
  .max(120)
  .pattern(/^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u);

const createCategorySchema = (t) =>
  Joi.object({
    nameEn: Joi.string().trim().min(1).max(100).required().messages({
      'any.required': t('validation.category.nameEnRequired'),
      'string.empty': t('validation.category.nameEnRequired'),
    }),
    nameAr: Joi.string().trim().min(1).max(100).required().messages({
      'any.required': t('validation.category.nameArRequired'),
      'string.empty': t('validation.category.nameArRequired'),
    }),
    slug: slugRule.messages({ 'string.pattern.base': t('validation.category.slugInvalid') }),
    descriptionEn: Joi.string().trim().max(500).allow('', null),
    descriptionAr: Joi.string().trim().max(500).allow('', null),
    parent: objectId(t).allow(null),
    image: Joi.string().trim().max(1000).allow('', null),
    icon: Joi.string().trim().max(1000).allow('', null),
    isActive: Joi.boolean(),
    sortOrder: Joi.number().integer().min(0),
  });

const updateCategorySchema = (t) =>
  createCategorySchema(t)
    .fork(['nameEn', 'nameAr'], (field) => field.optional())
    .min(1);

const categoryStatusSchema = () =>
  Joi.object({
    isActive: Joi.boolean(),
  });

const categoryIdParamsSchema = (t) =>
  Joi.object({
    id: objectId(t).required(),
  });

const listCategoriesQuerySchema = (t) =>
  Joi.object({
    parent: objectId(t).allow(null, ''),
    lang: Joi.string().valid('ar', 'en'),
  });

module.exports = {
  createCategorySchema,
  updateCategorySchema,
  categoryStatusSchema,
  categoryIdParamsSchema,
  listCategoriesQuerySchema,
};
