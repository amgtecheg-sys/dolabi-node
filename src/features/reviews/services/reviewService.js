const APIError = require('../../../utils/apiError');
const { emitDomainEvent } = require('../../../shared/events/eventBus');
const { getMarketplacePolicy } = require('../../settings/services/settingsService');
const { Order, ORDER_STATUS } = require('../../orders/models/orderModels');
const { Review, ReviewReport } = require('../models/reviewModels');

const createReview = async (user, orderId, { rating, comment }) => {
  const policy = await getMarketplacePolicy();
  const order = await Order.findById(orderId);
  if (!order) throw new APIError('errors.orderNotFound', 404);
  if (![String(order.buyer), String(order.owner)].includes(String(user._id))) {
    throw new APIError('errors.orderForbidden', 403);
  }
  if (policy.reviews.eligibleOn === 'completed' && order.status !== ORDER_STATUS.COMPLETED) {
    throw new APIError('errors.reviewNotEligible', 409);
  }
  const reviewedUser = String(order.buyer) === String(user._id) ? order.owner : order.buyer;
  try {
    const review = await Review.create({
      order: order._id,
      listing: order.listing,
      reviewer: user._id,
      reviewedUser,
      rating,
      comment: comment || '',
    });
    emitDomainEvent('review.created', {
      reviewId: String(review._id),
      reviewedUserId: String(reviewedUser),
      orderId: String(order._id),
    });
    return review;
  } catch (err) {
    if (err?.code === 11000) throw new APIError('errors.reviewAlreadyExists', 409);
    throw err;
  }
};

const listUserReviews = async (userId) =>
  Review.find({ reviewedUser: userId, hidden: false }).sort({ createdAt: -1 }).limit(50);

const listListingReviews = async (listingId) =>
  Review.find({ listing: listingId, hidden: false }).sort({ createdAt: -1 }).limit(50);

const listMine = async (user) => Review.find({ reviewer: user._id }).sort({ createdAt: -1 }).limit(50);

const reportReview = async (user, reviewId, reason) => {
  const review = await Review.findById(reviewId);
  if (!review) throw new APIError('errors.reviewNotFound', 404);
  return ReviewReport.create({ review: review._id, reporter: user._id, reason });
};

const hideReview = async (reviewId, reason) => {
  const review = await Review.findById(reviewId);
  if (!review) throw new APIError('errors.reviewNotFound', 404);
  review.hidden = true;
  review.hiddenReason = reason;
  await review.save();
  return review;
};

module.exports = {
  createReview,
  listUserReviews,
  listListingReviews,
  listMine,
  reportReview,
  hideReview,
};
