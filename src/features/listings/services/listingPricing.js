const APIError = require('../../../utils/apiError');
const { LISTING_TYPE } = require('../models/listingModel');

const normalizePricing = ({ listingType, salePrice, rentalPrice, currency }) => {
  const next = {
    listingType,
    salePrice: salePrice ?? null,
    rentalPrice: rentalPrice ?? null,
    currency: currency || null,
  };

  if (listingType === LISTING_TYPE.SALE) {
    if (next.salePrice == null) throw new APIError('errors.salePriceRequired', 400);
    if (next.rentalPrice != null) throw new APIError('errors.rentalPriceNotAllowed', 400);
  }

  if (listingType === LISTING_TYPE.RENT) {
    if (next.rentalPrice == null) throw new APIError('errors.rentalPriceRequired', 400);
    if (next.salePrice != null) throw new APIError('errors.salePriceNotAllowed', 400);
  }

  if (listingType === LISTING_TYPE.BOTH) {
    if (next.salePrice == null) throw new APIError('errors.salePriceRequired', 400);
    if (next.rentalPrice == null) throw new APIError('errors.rentalPriceRequired', 400);
  }

  if ((next.salePrice != null || next.rentalPrice != null) && !next.currency) {
    throw new APIError('errors.currencyRequired', 400);
  }

  return next;
};

module.exports = { normalizePricing };
