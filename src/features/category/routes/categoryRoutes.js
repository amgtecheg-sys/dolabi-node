const express = require('express');
const asyncHandler = require('../../../utils/asyncHandler');
const validateRequest = require('../../../middleware/validateRequest');
const { publicReadRateLimiter } = require('../../../middleware/rateLimiter');
const {
  categoryIdParamsSchema,
  listCategoriesQuerySchema,
} = require('../validation/categoryValidation');
const categoryController = require('../controllers/categoryController');

const router = express.Router();

router.use(publicReadRateLimiter);
router.get('/', validateRequest.validateQuery(listCategoriesQuerySchema), asyncHandler(categoryController.list));
router.get('/tree', asyncHandler(categoryController.tree));
router.get(
  '/:id/children',
  validateRequest.validateParams(categoryIdParamsSchema),
  asyncHandler(categoryController.children)
);
router.get(
  '/:id',
  validateRequest.validateParams(categoryIdParamsSchema),
  asyncHandler(categoryController.getById)
);

module.exports = router;
