const express = require('express');
const multer = require('multer');
const asyncHandler = require('../../../utils/asyncHandler');
const validateRequest = require('../../../middleware/validateRequest');
const { requireAuth } = require('../../auth/middleware/authMiddleware');
const requireListingOwner = require('../../../middleware/requireListingOwner');
const {
  listingWriteRateLimiter,
  listingUploadRateLimiter,
  publicReadRateLimiter,
} = require('../../../middleware/rateLimiter');
const {
  createListingSchema,
  updateListingSchema,
  listingIdParamsSchema,
  listingImageParamsSchema,
  reorderImagesSchema,
  listQuerySchema,
} = require('../validation/listingValidation');
const listingController = require('../controllers/listingController');
const Joi = require('joi');
const { objectId } = require('../../../utils/mongoId');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 10 },
});

const handleMulter = (middleware) => (req, res, next) => {
  middleware(req, res, (err) => {
    if (err) return next(err);
    return next();
  });
};

const router = express.Router();

router.get('/', publicReadRateLimiter, validateRequest.validateQuery(listQuerySchema), asyncHandler(listingController.listPublic));
router.get('/featured', publicReadRateLimiter, validateRequest.validateQuery(listQuerySchema), asyncHandler(listingController.featured));
router.get('/recent', publicReadRateLimiter, validateRequest.validateQuery(listQuerySchema), asyncHandler(listingController.recent));
router.get('/search', publicReadRateLimiter, validateRequest.validateQuery(listQuerySchema), asyncHandler(listingController.search));
router.get(
  '/:listingId/availability',
  publicReadRateLimiter,
  validateRequest.validateParams((t) => Joi.object({ listingId: objectId(t).required() })),
  asyncHandler(listingController.availability)
);
router.get(
  '/:listingId/calendar',
  publicReadRateLimiter,
  validateRequest.validateParams((t) => Joi.object({ listingId: objectId(t).required() })),
  asyncHandler(listingController.calendar)
);
router.post(
  '/:listingId/availability/check',
  publicReadRateLimiter,
  validateRequest.validateParams((t) => Joi.object({ listingId: objectId(t).required() })),
  asyncHandler(listingController.checkAvailability)
);
router.get(
  '/category/:categoryId',
  publicReadRateLimiter,
  validateRequest.validateParams((t) => Joi.object({ categoryId: objectId(t).required() })),
  validateRequest.validateQuery(listQuerySchema),
  asyncHandler(listingController.byCategory)
);

router.post('/', requireAuth, listingWriteRateLimiter, validateRequest(createListingSchema), asyncHandler(listingController.create));

router.post(
  '/:id/images',
  requireAuth,
  listingUploadRateLimiter,
  validateRequest.validateParams(listingIdParamsSchema),
  requireListingOwner,
  handleMulter(upload.array('images', 10)),
  asyncHandler(listingController.uploadImages)
);
router.patch(
  '/:id/images/reorder',
  requireAuth,
  validateRequest.validateParams(listingIdParamsSchema),
  requireListingOwner,
  validateRequest(reorderImagesSchema),
  asyncHandler(listingController.reorderImages)
);
router.patch(
  '/:id/images/:imageId/primary',
  requireAuth,
  validateRequest.validateParams(listingImageParamsSchema),
  requireListingOwner,
  asyncHandler(listingController.setPrimaryImage)
);
router.delete(
  '/:id/images/:imageId',
  requireAuth,
  validateRequest.validateParams(listingImageParamsSchema),
  requireListingOwner,
  asyncHandler(listingController.deleteImage)
);

router.post(
  '/:id/submit',
  requireAuth,
  listingWriteRateLimiter,
  validateRequest.validateParams(listingIdParamsSchema),
  requireListingOwner,
  asyncHandler(listingController.submit)
);
router.post(
  '/:id/pause',
  requireAuth,
  validateRequest.validateParams(listingIdParamsSchema),
  requireListingOwner,
  asyncHandler(listingController.pause)
);
router.post(
  '/:id/resume',
  requireAuth,
  validateRequest.validateParams(listingIdParamsSchema),
  requireListingOwner,
  asyncHandler(listingController.resume)
);

router.patch(
  '/:id',
  requireAuth,
  listingWriteRateLimiter,
  validateRequest.validateParams(listingIdParamsSchema),
  requireListingOwner,
  validateRequest(updateListingSchema),
  asyncHandler(listingController.update)
);
router.delete(
  '/:id',
  requireAuth,
  validateRequest.validateParams(listingIdParamsSchema),
  requireListingOwner,
  asyncHandler(listingController.remove)
);
router.get(
  '/:id',
  publicReadRateLimiter,
  validateRequest.validateParams(listingIdParamsSchema),
  asyncHandler(listingController.getPublic)
);

module.exports = router;
