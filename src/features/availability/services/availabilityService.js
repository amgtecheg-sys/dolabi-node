const crypto = require('crypto');
const APIError = require('../../../utils/apiError');
const withTransaction = require('../../../utils/withTransaction');
const { Listing, LISTING_STATUS, LISTING_TYPE, AVAILABILITY } = require('../../listings/models/listingModel');
const { RentalReservation, RESERVATION_STATUS } = require('../models/rentalReservationModel');

const ACTIVE_STATUSES = [RESERVATION_STATUS.HELD, RESERVATION_STATUS.CONFIRMED, RESERVATION_STATUS.BLOCKED];

const toUtcDate = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new APIError('errors.invalidDateRange', 400);
  return date;
};

const assertRange = (startDate, endDate) => {
  const start = toUtcDate(startDate);
  const end = toUtcDate(endDate);
  if (end <= start) throw new APIError('errors.invalidDateRange', 400);
  return { start, end };
};

const overlapFilter = (listingId, start, end, extra = {}) => ({
  listing: listingId,
  status: { $in: ACTIVE_STATUSES },
  startDate: { $lt: end },
  endDate: { $gt: start },
  ...extra,
});

const loadRentableListing = async (listingId) => {
  const listing = await Listing.findOne({ _id: listingId, deletedAt: null });
  if (!listing) throw new APIError('errors.listingNotFound', 404, { id: listingId });
  return listing;
};

const findConflicts = (listingId, start, end, excludeOrderId) =>
  RentalReservation.find(
    overlapFilter(listingId, start, end, excludeOrderId ? { order: { $ne: excludeOrderId } } : {})
  ).sort({ startDate: 1 });

const checkAvailability = async (listingId, { startDate, endDate, orderType } = {}) => {
  const listing = await loadRentableListing(listingId);
  const published = listing.status === LISTING_STATUS.PUBLISHED && listing.availability !== AVAILABILITY.UNAVAILABLE;

  if (orderType === 'sale' || (!startDate && listing.listingType === LISTING_TYPE.SALE)) {
    return {
      listingId: String(listing._id),
      available: published && listing.availability === AVAILABILITY.AVAILABLE && listing.listingType !== LISTING_TYPE.RENT,
      listingType: listing.listingType,
    };
  }

  if (![LISTING_TYPE.RENT, LISTING_TYPE.BOTH].includes(listing.listingType)) {
    throw new APIError('errors.listingNotRentable', 409);
  }

  if (!startDate || !endDate) {
    return {
      listingId: String(listing._id),
      available: published,
      listingType: listing.listingType,
    };
  }

  const { start, end } = assertRange(startDate, endDate);
  const conflicts = await findConflicts(listing._id, start, end);
  return {
    listingId: String(listing._id),
    available: published && conflicts.length === 0,
    listingType: listing.listingType,
    startDate: start,
    endDate: end,
    conflicts: conflicts.map((item) => ({
      startDate: item.startDate,
      endDate: item.endDate,
      status: item.status,
    })),
  };
};

const getCalendar = async (listingId, { from, to } = {}) => {
  const listing = await loadRentableListing(listingId);
  const start = from ? toUtcDate(from) : new Date();
  const end = to ? toUtcDate(to) : new Date(start.getTime() + 90 * 24 * 60 * 60 * 1000);
  const reservations = await RentalReservation.find({
    listing: listing._id,
    status: { $in: ACTIVE_STATUSES },
    startDate: { $lt: end },
    endDate: { $gt: start },
  }).sort({ startDate: 1 });

  return {
    listingId: String(listing._id),
    listingType: listing.listingType,
    from: start,
    to: end,
    periods: reservations.map((item) => ({
      startDate: item.startDate,
      endDate: item.endDate,
      status: item.status,
      bookingReference: item.bookingReference,
    })),
  };
};

const holdPeriod = async ({ listingId, orderId, startDate, endDate, userId, session }) => {
  const { start, end } = assertRange(startDate, endDate);
  const conflicts = await RentalReservation.find(overlapFilter(listingId, start, end)).session(session || null);
  if (conflicts.length) throw new APIError('errors.rentalPeriodUnavailable', 409);

  const [reservation] = await RentalReservation.create(
    [
      {
        listing: listingId,
        order: orderId,
        bookingReference: `RSV-${crypto.randomBytes(6).toString('hex')}`,
        startDate: start,
        endDate: end,
        status: RESERVATION_STATUS.HELD,
        createdBy: userId || null,
      },
    ],
    session ? { session } : undefined
  );
  return reservation;
};

const confirmPeriod = async (orderId) => {
  const reservation = await RentalReservation.findOneAndUpdate(
    { order: orderId, status: RESERVATION_STATUS.HELD },
    { $set: { status: RESERVATION_STATUS.CONFIRMED } },
    { returnDocument: 'after' }
  );
  return reservation;
};

const releasePeriod = async (orderId) => {
  await RentalReservation.updateMany(
    { order: orderId, status: { $in: [RESERVATION_STATUS.HELD, RESERVATION_STATUS.CONFIRMED] } },
    { $set: { status: RESERVATION_STATUS.RELEASED } }
  );
};

const completePeriod = async (orderId) => {
  await RentalReservation.updateMany(
    { order: orderId, status: RESERVATION_STATUS.CONFIRMED },
    { $set: { status: RESERVATION_STATUS.COMPLETED } }
  );
};

const unavailableListingIdsForRange = async (startDate, endDate) => {
  const { start, end } = assertRange(startDate, endDate);
  return RentalReservation.distinct('listing', overlapFilterExists(start, end));
};

const overlapFilterExists = (start, end) => ({
  status: { $in: ACTIVE_STATUSES },
  startDate: { $lt: end },
  endDate: { $gt: start },
});

const holdPeriodSafe = (payload) => withTransaction((session) => holdPeriod({ ...payload, session }));

module.exports = {
  checkAvailability,
  getCalendar,
  holdPeriod,
  holdPeriodSafe,
  confirmPeriod,
  releasePeriod,
  completePeriod,
  findConflicts,
  unavailableListingIdsForRange,
  assertRange,
};
