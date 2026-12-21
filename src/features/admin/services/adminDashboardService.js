const { User } = require('../../auth/models/authModels');
const { Listing, LISTING_STATUS } = require('../../listings/models/listingModel');
const { Order, ORDER_STATUS } = require('../../orders/models/orderModels');
const { Payment, Refund, OwnerPayout, FinancialLedger } = require('../../finance/models/financeModels');
const { Shipment } = require('../../shipping/models/shippingModels');
const { Dispute } = require('../../disputes/models/disputeModels');
const { fromDecimal } = require('../../../shared/money');

const overview = async () => {
  const [
    totalUsers,
    activeUsers,
    verifiedUsers,
    totalListings,
    publishedListings,
    pendingListings,
    totalOrders,
    pendingOrders,
    completedOrders,
    cancelledOrders,
    payments,
    payouts,
    refunds,
    openDisputes,
    shipments,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ accountStatus: 'active' }),
    User.countDocuments({ identityVerificationStatus: 'verified' }),
    Listing.countDocuments({ deletedAt: null }),
    Listing.countDocuments({ status: LISTING_STATUS.PUBLISHED, deletedAt: null }),
    Listing.countDocuments({ status: LISTING_STATUS.PENDING_REVIEW, deletedAt: null }),
    Order.countDocuments(),
    Order.countDocuments({ status: ORDER_STATUS.PENDING_OWNER_APPROVAL }),
    Order.countDocuments({ status: ORDER_STATUS.COMPLETED }),
    Order.countDocuments({ status: ORDER_STATUS.CANCELLED }),
    Payment.find({ status: 'succeeded' }),
    OwnerPayout.find(),
    Refund.find({ status: 'succeeded' }),
    Dispute.countDocuments({ status: { $in: ['open', 'under_review', 'awaiting_evidence', 'awaiting_response'] } }),
    Shipment.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  const totalRevenue = payments.reduce((sum, item) => sum + fromDecimal(item.amount), 0);
  const commission = payouts.reduce((sum, item) => sum + fromDecimal(item.commissionAmount), 0);
  const pendingPayouts = payouts
    .filter((item) => ['pending', 'available', 'on_hold'].includes(item.status))
    .reduce((sum, item) => sum + fromDecimal(item.netAmount), 0);
  const refundTotal = refunds.reduce((sum, item) => sum + fromDecimal(item.amount), 0);

  return {
    totalUsers,
    activeUsers,
    verifiedUsers,
    totalListings,
    publishedListings,
    pendingListings,
    totalOrders,
    pendingOrders,
    completedOrders,
    cancelledOrders,
    totalRevenue,
    platformCommission: commission,
    pendingPayouts,
    refunds: refundTotal,
    openDisputes,
    shippingOverview: shipments,
  };
};

module.exports = { overview };
