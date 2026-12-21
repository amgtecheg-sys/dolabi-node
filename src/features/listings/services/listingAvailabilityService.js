const APIError = require('../../../utils/apiError');
const { Listing, LISTING_STATUS, AVAILABILITY } = require('../models/listingModel');

const getPublicAvailability = (listing) =>
  listing.status === LISTING_STATUS.PUBLISHED && listing.availability === AVAILABILITY.AVAILABLE;

const assertAvailableForOrder = async (listingId) => {
  const listing = await Listing.findOne({ _id: listingId, deletedAt: null });
  if (!listing) throw new APIError('errors.listingNotFound', 404, { id: listingId });
  if (!getPublicAvailability(listing) || listing.status === LISTING_STATUS.SOLD) {
    throw new APIError('errors.listingUnavailable', 409);
  }
  return listing;
};

const reserveForOrder = async (listingId, orderId) => {
  const listing = await Listing.findOneAndUpdate(
    {
      _id: listingId,
      deletedAt: null,
      status: LISTING_STATUS.PUBLISHED,
      availability: AVAILABILITY.AVAILABLE,
      activeOrderId: null,
    },
    {
      $set: {
        availability: AVAILABILITY.RESERVED,
        activeOrderId: orderId,
      },
    },
    { returnDocument: 'after' }
  );

  if (!listing) throw new APIError('errors.listingUnavailable', 409);
  return listing;
};

const markSold = async (listingId, orderId) => {
  const listing = await Listing.findOneAndUpdate(
    {
      _id: listingId,
      deletedAt: null,
      activeOrderId: orderId,
    },
    {
      $set: {
        status: LISTING_STATUS.SOLD,
        availability: AVAILABILITY.UNAVAILABLE,
      },
    },
    { returnDocument: 'after' }
  );
  if (!listing) throw new APIError('errors.listingUnavailable', 409);
  return listing;
};

const releaseReservation = async (listingId, orderId) => {
  const listing = await Listing.findOneAndUpdate(
    {
      _id: listingId,
      activeOrderId: orderId,
      availability: AVAILABILITY.RESERVED,
    },
    {
      $set: {
        availability: AVAILABILITY.AVAILABLE,
        activeOrderId: null,
        status: LISTING_STATUS.PUBLISHED,
      },
    },
    { returnDocument: 'after' }
  );
  if (!listing) throw new APIError('errors.listingUnavailable', 409);
  return listing;
};

module.exports = {
  getPublicAvailability,
  assertAvailableForOrder,
  reserveForOrder,
  markSold,
  releaseReservation,
};
