const Joi = require('joi');
const { objectId } = require('../../../utils/mongoId');
const { ATTRIBUTE_TYPES } = require('../models/attributeModel');

const optionSchema = (t) =>
  Joi.object({
    key: Joi.string().trim().lowercase().max(80).required(),
    labelEn: Joi.string().trim().max(100).required(),
    labelAr: Joi.string().trim().max(100).required(),
    sortOrder: Joi.number().integer().min(0),
    isActive: Joi.boolean(),
  }).messages({ 'any.required': t('validation.attribute.optionInvalid') });

const createAttributeSchema = (t) =>
  Joi.object({
    key: Joi.string()
      .trim()
      .lowercase()
      .max(80)
      .pattern(/^[a-z][a-z0-9_]*$/)
      .required()
      .messages({
        'any.required': t('validation.attribute.keyRequired'),
        'string.pattern.base': t('validation.attribute.keyInvalid'),
      }),
    nameEn: Joi.string().trim().max(100).required(),
    nameAr: Joi.string().trim().max(100).required(),
    type: Joi.string()
      .valid(...ATTRIBUTE_TYPES)
      .required(),
    options: Joi.array().items(optionSchema(t)).default([]),
    isActive: Joi.boolean(),
  });

const updateAttributeSchema = (t) =>
  createAttributeSchema(t).fork(['key', 'nameEn', 'nameAr', 'type'], (field) => field.optional()).min(1);

const bindCategoryAttributeSchema = (t) =>
  Joi.object({
    attributeId: objectId(t).required(),
    required: Joi.boolean().default(false),
    sortOrder: Joi.number().integer().min(0).default(0),
    isActive: Joi.boolean().default(true),
  });

const updateCategoryAttributeSchema = () =>
  Joi.object({
    required: Joi.boolean(),
    sortOrder: Joi.number().integer().min(0),
    isActive: Joi.boolean(),
  }).min(1);

const idParamsSchema = (t) => Joi.object({ id: objectId(t).required() });
const categoryBindParamsSchema = (t) =>
  Joi.object({
    categoryId: objectId(t).required(),
    attributeId: objectId(t).required(),
  });
const categoryIdParamsSchema = (t) => Joi.object({ categoryId: objectId(t).required() });

module.exports = {
  createAttributeSchema,
  updateAttributeSchema,
  bindCategoryAttributeSchema,
  updateCategoryAttributeSchema,
  idParamsSchema,
  categoryBindParamsSchema,
  categoryIdParamsSchema,
};
