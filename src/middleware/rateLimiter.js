const rateLimit = require('express-rate-limit');
const APIError = require('../utils/apiError');

const createRateLimiter = ({ windowMs, max }) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test',
    handler: (_req, _res, next) => next(new APIError('errors.tooManyRequests', 429)),
  });

const listingWriteRateLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 60 });
const listingUploadRateLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 40 });
const publicReadRateLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 300 });

module.exports = {
  createRateLimiter,
  listingWriteRateLimiter,
  listingUploadRateLimiter,
  publicReadRateLimiter,
};
