const express = require('express');
const multer = require('multer');
const asyncHandler = require('../../../utils/asyncHandler');
const validateRequest = require('../../../middleware/validateRequest');
const requireAdmin = require('../../../middleware/requireAdmin');
const APIError = require('../../../utils/apiError');
const {
  createCategorySchema,
  updateCategorySchema,
  categoryStatusSchema,
  categoryIdParamsSchema,
} = require('../validation/categoryValidation');
const categoryController = require('../controllers/categoryController');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
});

const handleMulter = (middleware) => (req, res, next) => {
  middleware(req, res, (err) => {
    if (err) return next(err);
    if (req.file && (!req.file.size || req.file.size === 0 || !req.file.buffer?.length)) {
      return next(new APIError('errors.invalidImageType', 400));
    }
    return next();
  });
};

const categoryUpload = handleMulter(upload.single('image'));

const validateUpdate = (req, res, next) => {
  if (req.file && (!req.body || Object.keys(req.body).length === 0)) return next();
  return validateRequest(updateCategorySchema)(req, res, next);
};

const router = express.Router();

router.use(requireAdmin);
router.get('/', asyncHandler(categoryController.adminList));
router.post('/', categoryUpload, validateRequest(createCategorySchema), asyncHandler(categoryController.adminCreate));
router.patch(
  '/:id/status',
  validateRequest.validateParams(categoryIdParamsSchema),
  (req, _res, next) => {
    req.body = req.body || {};
    next();
  },
  validateRequest(categoryStatusSchema),
  asyncHandler(categoryController.adminToggleStatus)
);
router.put(
  '/:id',
  validateRequest.validateParams(categoryIdParamsSchema),
  categoryUpload,
  validateUpdate,
  asyncHandler(categoryController.adminUpdate)
);
router.patch(
  '/:id',
  validateRequest.validateParams(categoryIdParamsSchema),
  categoryUpload,
  validateUpdate,
  asyncHandler(categoryController.adminUpdate)
);
router.delete(
  '/:id',
  validateRequest.validateParams(categoryIdParamsSchema),
  asyncHandler(categoryController.adminDelete)
);

module.exports = router;
