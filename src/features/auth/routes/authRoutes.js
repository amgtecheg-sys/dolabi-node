const express = require('express');
const asyncHandler = require('../../../utils/asyncHandler');
const validateRequest = require('../../../middleware/validateRequest');
const {
  requireAuth,
  requireVerifiedEmail,
  authRateLimiter,
} = require('../middleware/authMiddleware');
const {
  registerSchema,
  verifyEmailSchema,
  resendOtpSchema,
  loginSchema,
  refreshSchema,
  forgotSchema,
  resetSchema,
  changePasswordSchema,
} = require('../validation/authValidation');
const authController = require('../controllers/authController');

const router = express.Router();

router.post('/register', authRateLimiter, validateRequest(registerSchema), asyncHandler(authController.register));
router.post('/verify-email', authRateLimiter, validateRequest(verifyEmailSchema), asyncHandler(authController.verifyEmail));
router.post('/resend-otp', authRateLimiter, validateRequest(resendOtpSchema), asyncHandler(authController.resendOtp));
router.post('/login', authRateLimiter, validateRequest(loginSchema), asyncHandler(authController.login));
router.post('/refresh', authRateLimiter, validateRequest(refreshSchema), asyncHandler(authController.refresh));
router.post('/logout', requireAuth, asyncHandler(authController.logout));
router.post('/logout-all', requireAuth, asyncHandler(authController.logoutAll));
router.post('/forgot-password', authRateLimiter, validateRequest(forgotSchema), asyncHandler(authController.forgotPassword));
router.post('/reset-password', authRateLimiter, validateRequest(resetSchema), asyncHandler(authController.resetPassword));
router.post('/change-password', requireAuth, requireVerifiedEmail, validateRequest(changePasswordSchema), asyncHandler(authController.changePassword));
router.post('/google', asyncHandler(authController.googleLogin));

module.exports = router;
