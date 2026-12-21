const express = require('express');
const asyncHandler = require('../../../utils/asyncHandler');
const validateRequest = require('../../../middleware/validateRequest');
const requireAdmin = require('../../../middleware/requireAdmin');
const {
  createCategorySchema,
  updateCategorySchema,
  categoryIdParamsSchema,
} = require('../validation/categoryValidation');
const categoryController = require('../controllers/categoryController');

const router = express.Router();

router.use(requireAdmin);
router.get('/', asyncHandler(categoryController.adminList));
router.post('/', validateRequest(createCategorySchema), asyncHandler(categoryController.adminCreate));
router.patch(
  '/:id',
  validateRequest.validateParams(categoryIdParamsSchema),
  validateRequest(updateCategorySchema),
  asyncHandler(categoryController.adminUpdate)
);
router.delete(
  '/:id',
  validateRequest.validateParams(categoryIdParamsSchema),
  asyncHandler(categoryController.adminDelete)
);

module.exports = router;
