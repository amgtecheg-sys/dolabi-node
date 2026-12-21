const APIError = require('../utils/apiError');
const { Listing } = require('../features/listings/models/listingModel');

const requireListingOwner = async (req, _res, next) => {
  try {
    const listing = await Listing.findOne({ _id: req.params.id, deletedAt: null });
    if (!listing) return next(new APIError('errors.listingNotFound', 404, { id: req.params.id }));
    if (String(listing.owner) !== String(req.user._id)) {
      return next(new APIError('errors.listingForbidden', 403));
    }
    req.listing = listing;
    return next();
  } catch (err) {
    return next(err);
  }
};

module.exports = requireListingOwner;
