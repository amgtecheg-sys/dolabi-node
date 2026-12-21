const express = require('express');
const Joi = require('joi');
const asyncHandler = require('../../../utils/asyncHandler');
const validateRequest = require('../../../middleware/validateRequest');
const requireAdmin = require('../../../middleware/requireAdmin');
const {
  listingIdParamsSchema,
  rejectListingSchema,
  adminListQuerySchema,
} = require('../validation/listingValidation');
const listingController = require('../controllers/listingController');

const router = express.Router();

router.use(requireAdmin);
router.get('/', validateRequest.validateQuery(adminListQuerySchema), asyncHandler(listingController.adminList));
router.get(
  '/:id',
  validateRequest.validateParams(listingIdParamsSchema),
  asyncHandler(listingController.adminGet)
);
router.post(
  '/:id/approve',
  validateRequest.validateParams(listingIdParamsSchema),
  asyncHandler(listingController.adminApprove)
);
router.post(
  '/:id/reject',
  validateRequest.validateParams(listingIdParamsSchema),
  validateRequest(rejectListingSchema),
  asyncHandler(listingController.adminReject)
);
router.post(
  '/:id/pause',
  validateRequest.validateParams(listingIdParamsSchema),
  asyncHandler(listingController.adminPause)
);
router.post(
  '/:id/resubmit',
  validateRequest.validateParams(listingIdParamsSchema),
  asyncHandler(listingController.adminResubmit)
);
router.patch(
  '/:id/featured',
  validateRequest.validateParams(listingIdParamsSchema),
  validateRequest(() => Joi.object({ isFeatured: Joi.boolean().required() })),
  asyncHandler(listingController.adminFeature)
);

module.exports = router;
