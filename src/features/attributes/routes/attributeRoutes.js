const express = require('express');
const asyncHandler = require('../../../utils/asyncHandler');
const validateRequest = require('../../../middleware/validateRequest');
const { publicReadRateLimiter } = require('../../../middleware/rateLimiter');
const { categoryIdParamsSchema } = require('../validation/attributeValidation');
const attributeController = require('../controllers/attributeController');

const router = express.Router();

router.get(
  '/category/:categoryId',
  publicReadRateLimiter,
  validateRequest.validateParams(categoryIdParamsSchema),
  asyncHandler(attributeController.listForCategory)
);

module.exports = router;
