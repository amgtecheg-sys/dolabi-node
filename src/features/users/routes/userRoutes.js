const express = require('express');
const asyncHandler = require('../../../utils/asyncHandler');
const validateRequest = require('../../../middleware/validateRequest');
const { requireAuth, requireVerifiedEmail } = require('../../auth/middleware/authMiddleware');
const {
  updateProfileSchema,
  changeEmailSchema,
  confirmEmailSchema,
  closeAccountSchema,
} = require('../validation/userValidation');
const userController = require('../controllers/userController');
const addressRoutes = require('../../addresses/routes/addressRoutes');
const myListingRoutes = require('../../listings/routes/myListingRoutes');
const userMarketplaceRoutes = require('../../marketplace/routes/userMarketplaceRoutes');

const router = express.Router();

router.use(requireAuth, requireVerifiedEmail);
router.get('/me', asyncHandler(userController.getMe));
router.patch('/me', validateRequest(updateProfileSchema), asyncHandler(userController.updateMe));
router.post('/me/change-email', validateRequest(changeEmailSchema), asyncHandler(userController.changeEmail));
router.post('/me/confirm-email-change', validateRequest(confirmEmailSchema), asyncHandler(userController.confirmEmailChange));
router.post('/me/close-account', validateRequest(closeAccountSchema), asyncHandler(userController.closeAccount));
router.use('/me/addresses', addressRoutes);
router.use('/me/listings', myListingRoutes);
router.use('/me', userMarketplaceRoutes);

module.exports = router;
