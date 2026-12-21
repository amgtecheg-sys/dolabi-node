const Joi = require('joi');

const submitIdentitySchema = (t) =>
  Joi.object({
    documentType: Joi.string().valid('national_id', 'passport').required().messages({
      'any.required': t('validation.identity.documentTypeRequired'),
      'any.only': t('validation.identity.documentTypeInvalid'),
    }),
    country: Joi.string().trim().min(2).max(60).required().messages({
      'any.required': t('validation.identity.countryRequired'),
      'string.min': t('validation.identity.countryRequired'),
    }),
  });

module.exports = { submitIdentitySchema };
