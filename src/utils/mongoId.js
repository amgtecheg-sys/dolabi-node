const Joi = require('joi');

const objectId = (t) =>
  Joi.string()
    .hex()
    .length(24)
    .messages({
      'string.hex': t('validation.common.invalidId'),
      'string.length': t('validation.common.invalidId'),
    });

module.exports = { objectId };
