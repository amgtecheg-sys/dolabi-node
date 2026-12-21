const Joi = require('joi');

const optionalText = (max) => Joi.string().trim().max(max).allow(null, '');

const addressSchema = (t) =>
  Joi.object({
    label: Joi.string().trim().min(1).max(40).required().messages({
      'any.required': t('validation.address.labelRequired'),
      'string.empty': t('validation.address.labelRequired'),
    }),
    city: Joi.string().trim().min(1).max(80).required().messages({
      'any.required': t('validation.address.cityRequired'),
      'string.empty': t('validation.address.cityRequired'),
    }),
    area: Joi.string().trim().min(1).max(80).required().messages({
      'any.required': t('validation.address.areaRequired'),
      'string.empty': t('validation.address.areaRequired'),
    }),
    street: Joi.string().trim().min(1).max(120).required().messages({
      'any.required': t('validation.address.streetRequired'),
      'string.empty': t('validation.address.streetRequired'),
    }),
    building: optionalText(40),
    floor: optionalText(20),
    apartment: optionalText(20),
    additionalDetails: optionalText(300),
    isDefault: Joi.boolean(),
  });

const updateAddressSchema = (t) =>
  addressSchema(t).fork(['label', 'city', 'area', 'street'], (field) => field.optional()).min(1);

module.exports = { addressSchema, updateAddressSchema };
