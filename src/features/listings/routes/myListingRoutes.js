const express = require('express');
const asyncHandler = require('../../../utils/asyncHandler');
const validateRequest = require('../../../middleware/validateRequest');
const { myListingsQuerySchema, listingIdParamsSchema } = require('../validation/listingValidation');
const listingController = require('../controllers/listingController');

const router = express.Router();

router.get('/', validateRequest.validateQuery(myListingsQuerySchema), asyncHandler(listingController.listMine));
router.get(
  '/:id',
  validateRequest.validateParams(listingIdParamsSchema),
  asyncHandler(listingController.getMine)
);

module.exports = router;
