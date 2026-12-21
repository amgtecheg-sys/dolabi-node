const Joi = require('joi');

const updateProfileSchema = (t) =>
  Joi.object({
    fullName: Joi.string().trim().min(2).max(80).messages({
      'string.min': t('validation.auth.fullNameLength'),
      'string.max': t('validation.auth.fullNameLength'),
    }),
    phoneNumber: Joi.string()
      .trim()
      .pattern(/^\+?[0-9]{8,15}$/)
      .allow(null, '')
      .messages({ 'string.pattern.base': t('validation.auth.phoneInvalid') }),
  }).min(1).messages({ 'object.min': t('errors.noUpdateDataProvided') });

const changeEmailSchema = (t) =>
  Joi.object({
    newEmail: Joi.string()
      .trim()
      .lowercase()
      .email({ tlds: { allow: false } })
      .required()
      .messages({
        'any.required': t('validation.auth.emailRequired'),
        'string.email': t('validation.auth.emailInvalid'),
      }),
  });

const confirmEmailSchema = (t) =>
  Joi.object({
    code: Joi.string()
      .pattern(/^\d{6}$/)
      .required()
      .messages({
        'any.required': t('validation.auth.codeRequired'),
        'string.pattern.base': t('validation.auth.codeInvalid'),
      }),
  });

const closeAccountSchema = (t) =>
  Joi.object({
    currentPassword: Joi.string().required().messages({
      'any.required': t('validation.auth.currentPasswordRequired'),
      'string.empty': t('validation.auth.currentPasswordRequired'),
    }),
    reason: Joi.string().trim().max(500).allow(''),
  });

module.exports = {
  updateProfileSchema,
  changeEmailSchema,
  confirmEmailSchema,
  closeAccountSchema,
};
