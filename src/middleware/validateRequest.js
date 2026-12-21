const APIError = require('../utils/apiError');

const runValidation = (schemaFactory, source, assign) => (req, _res, next) => {
  const schema = schemaFactory(req.t);
  const { error, value } = schema.validate(source(req), {
    abortEarly: false,
    stripUnknown: true,
    convert: true,
    allowUnknown: false,
  });

  if (error) {
    const messages = error.details.map((detail) => detail.message).join('. ');
    return next(new APIError('errors.validationError', 400, { messages }));
  }

  assign(req, value);
  return next();
};

const validateRequest = (schemaFactory, options = {}) => (req, _res, next) => {
  const schema = schemaFactory(req.t);
  const { error, value } = schema.validate(req.body, {
    abortEarly: false,
    stripUnknown: options.stripUnknown !== false,
    convert: true,
    allowUnknown: false,
  });

  if (error) {
    const messages = error.details.map((detail) => detail.message).join('. ');
    return next(new APIError('errors.validationError', 400, { messages }));
  }

  req.body = value;
  return next();
};

validateRequest.validateQuery = (schemaFactory) =>
  runValidation(schemaFactory, (req) => req.query, (req, value) => {
    req.validatedQuery = value;
  });

validateRequest.validateParams = (schemaFactory) =>
  runValidation(schemaFactory, (req) => req.params, (req, value) => {
    req.params = value;
  });

module.exports = validateRequest;
