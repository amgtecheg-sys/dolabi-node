const express = require('express');
const asyncHandler = require('../../../utils/asyncHandler');
const validateRequest = require('../../../middleware/validateRequest');
const requireAdmin = require('../../../middleware/requireAdmin');
const {
  createAttributeSchema,
  updateAttributeSchema,
  bindCategoryAttributeSchema,
  updateCategoryAttributeSchema,
  idParamsSchema,
  categoryBindParamsSchema,
  categoryIdParamsSchema,
} = require('../validation/attributeValidation');
const attributeController = require('../controllers/attributeController');

const router = express.Router();

router.use(requireAdmin);
router.get('/', asyncHandler(attributeController.adminList));
router.post('/', validateRequest(createAttributeSchema), asyncHandler(attributeController.adminCreate));
router.patch(
  '/:id',
  validateRequest.validateParams(idParamsSchema),
  validateRequest(updateAttributeSchema),
  asyncHandler(attributeController.adminUpdate)
);
router.delete(
  '/:id',
  validateRequest.validateParams(idParamsSchema),
  asyncHandler(attributeController.adminDeactivate)
);
router.get(
  '/categories/:categoryId',
  validateRequest.validateParams(categoryIdParamsSchema),
  asyncHandler(attributeController.adminListCategory)
);
router.post(
  '/categories/:categoryId',
  validateRequest.validateParams(categoryIdParamsSchema),
  validateRequest(bindCategoryAttributeSchema),
  asyncHandler(attributeController.adminBind)
);
router.patch(
  '/categories/:categoryId/:attributeId',
  validateRequest.validateParams(categoryBindParamsSchema),
  validateRequest(updateCategoryAttributeSchema),
  asyncHandler(attributeController.adminUpdateBinding)
);
router.delete(
  '/categories/:categoryId/:attributeId',
  validateRequest.validateParams(categoryBindParamsSchema),
  asyncHandler(attributeController.adminUnbind)
);

module.exports = router;
