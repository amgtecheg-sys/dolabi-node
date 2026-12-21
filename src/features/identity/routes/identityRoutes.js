const express = require('express');
const asyncHandler = require('../../../utils/asyncHandler');
const validateRequest = require('../../../middleware/validateRequest');
const { requireAuth, requireVerifiedEmail } = require('../../auth/middleware/authMiddleware');
const { submitIdentitySchema } = require('../validation/identityValidation');
const identityController = require('../controllers/identityController');

const router = express.Router();

router.post(
  '/submit',
  requireAuth,
  requireVerifiedEmail,
  validateRequest(submitIdentitySchema, { stripUnknown: false }),
  asyncHandler(identityController.submit)
);
router.get('/status', requireAuth, requireVerifiedEmail, asyncHandler(identityController.status));
router.post('/webhook', asyncHandler(identityController.webhook));

module.exports = router;
