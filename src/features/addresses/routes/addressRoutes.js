const express = require('express');
const asyncHandler = require('../../../utils/asyncHandler');
const validateRequest = require('../../../middleware/validateRequest');
const { addressSchema, updateAddressSchema } = require('../validation/addressValidation');
const addressController = require('../controllers/addressController');

const router = express.Router();

router.get('/', asyncHandler(addressController.list));
router.post('/', validateRequest(addressSchema), asyncHandler(addressController.create));
router.patch('/:id', validateRequest(updateAddressSchema), asyncHandler(addressController.update));
router.delete('/:id', asyncHandler(addressController.remove));

module.exports = router;
