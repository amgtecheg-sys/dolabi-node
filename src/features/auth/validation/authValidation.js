const Joi = require('joi');

const emailRule = (t) =>
  Joi.string()
    .trim()
    .lowercase()
    .email({ tlds: { allow: false } })
    .required()
    .messages({
      'any.required': t('validation.auth.emailRequired'),
      'string.empty': t('validation.auth.emailRequired'),
      'string.email': t('validation.auth.emailInvalid'),
    });

const passwordRule = (t) =>
  Joi.string()
    .min(8)
    .max(72)
    .pattern(/^(?=.*[A-Za-z])(?=.*\d).+$/)
    .required()
    .messages({
      'any.required': t('validation.auth.passwordRequired'),
      'string.empty': t('validation.auth.passwordRequired'),
      'string.min': t('validation.auth.passwordInvalid'),
      'string.max': t('validation.auth.passwordInvalid'),
      'string.pattern.base': t('validation.auth.passwordInvalid'),
    });

const codeRule = (t) =>
  Joi.string()
    .pattern(/^\d{6}$/)
    .required()
    .messages({
      'any.required': t('validation.auth.codeRequired'),
      'string.pattern.base': t('validation.auth.codeInvalid'),
    });

const registerSchema = (t) =>
  Joi.object({
    fullName: Joi.string().trim().min(2).max(80).required().messages({
      'any.required': t('validation.auth.fullNameRequired'),
      'string.empty': t('validation.auth.fullNameRequired'),
      'string.min': t('validation.auth.fullNameLength'),
      'string.max': t('validation.auth.fullNameLength'),
    }),
    email: emailRule(t),
    phoneNumber: Joi.string()
      .trim()
      .pattern(/^\+?[0-9]{8,15}$/)
      .allow(null, '')
      .optional()
      .messages({ 'string.pattern.base': t('validation.auth.phoneInvalid') }),
    password: passwordRule(t),
    consents: Joi.object({
      terms: Joi.boolean().valid(true).required().messages({
        'any.only': t('validation.auth.termsRequired'),
        'any.required': t('validation.auth.termsRequired'),
      }),
      privacy: Joi.boolean().valid(true).required().messages({
        'any.only': t('validation.auth.privacyRequired'),
        'any.required': t('validation.auth.privacyRequired'),
      }),
      marketing: Joi.boolean().default(false),
    })
      .required()
      .messages({ 'any.required': t('validation.auth.termsRequired') }),
  });

const verifyEmailSchema = (t) =>
  Joi.object({
    email: emailRule(t),
    code: codeRule(t),
  });

const resendOtpSchema = (t) => Joi.object({ email: emailRule(t) });

const loginSchema = (t) =>
  Joi.object({
    email: emailRule(t),
    password: Joi.string().required().messages({
      'any.required': t('validation.auth.passwordRequired'),
      'string.empty': t('validation.auth.passwordRequired'),
    }),
  });

const refreshSchema = (t) =>
  Joi.object({
    refreshToken: Joi.string().min(20).required().messages({
      'any.required': t('validation.auth.refreshTokenRequired'),
      'string.min': t('validation.auth.refreshTokenRequired'),
    }),
  });

const forgotSchema = (t) => Joi.object({ email: emailRule(t) });

const resetSchema = (t) =>
  Joi.object({
    email: emailRule(t),
    code: codeRule(t),
    newPassword: passwordRule(t),
  });

const changePasswordSchema = (t) =>
  Joi.object({
    currentPassword: Joi.string().required().messages({
      'any.required': t('validation.auth.currentPasswordRequired'),
      'string.empty': t('validation.auth.currentPasswordRequired'),
    }),
    newPassword: passwordRule(t),
  });

module.exports = {
  registerSchema,
  verifyEmailSchema,
  resendOtpSchema,
  loginSchema,
  refreshSchema,
  forgotSchema,
  resetSchema,
  changePasswordSchema,
};
