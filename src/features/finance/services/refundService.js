const APIError = require('../../../utils/apiError');
const { fromDecimal, toDecimal } = require('../../../shared/money');
const { emitDomainEvent } = require('../../../shared/events/eventBus');
const { Order, PAYMENT_STATUS } = require('../../orders/models/orderModels');
const { Payment, Refund } = require('../models/financeModels');
const { recordEntry } = require('./ledgerService');

const requestRefund = async ({ orderId, amount, reason, requestedBy, approvedBy }) => {
  const order = await Order.findById(orderId);
  if (!order) throw new APIError('errors.orderNotFound', 404);
  const payment = await Payment.findOne({ order: order._id, status: { $in: ['succeeded', 'partially_refunded'] } });
  if (!payment) throw new APIError('errors.paymentNotFound', 404);

  const refundAmount = amount == null ? fromDecimal(payment.amount) : Number(amount);
  if (refundAmount <= 0 || refundAmount > fromDecimal(payment.amount)) {
    throw new APIError('errors.refundAmountInvalid', 400);
  }

  const refund = await Refund.create({
    order: order._id,
    payment: payment._id,
    amount: toDecimal(refundAmount),
    currency: payment.currency,
    reason,
    status: approvedBy ? 'approved' : 'pending',
    requestedBy: requestedBy || null,
    approvedBy: approvedBy || null,
  });
  return refund;
};

const completeRefund = async (refundId, gatewayReference) => {
  const refund = await Refund.findById(refundId);
  if (!refund) throw new APIError('errors.refundNotFound', 404);
  if (refund.status === 'succeeded') return refund;
  if (!['approved', 'processing', 'pending'].includes(refund.status)) {
    throw new APIError('errors.refundNotAllowed', 409);
  }

  refund.status = 'succeeded';
  refund.gatewayReference = gatewayReference || `mock-refund-${refund._id}`;
  refund.completedAt = new Date();
  await refund.save();

  const payment = await Payment.findById(refund.payment);
  const refundedTotal = await Refund.aggregate([
    { $match: { payment: payment._id, status: 'succeeded' } },
    { $group: { _id: null, total: { $sum: { $toDouble: '$amount' } } } },
  ]);
  const total = refundedTotal[0]?.total || 0;
  payment.status = total >= fromDecimal(payment.amount) ? 'refunded' : 'partially_refunded';
  await payment.save();

  const order = await Order.findById(refund.order);
  if (order) {
    order.paymentStatus = payment.status === 'refunded' ? PAYMENT_STATUS.REFUNDED : PAYMENT_STATUS.PARTIALLY_REFUNDED;
    await order.save();
    emitDomainEvent('refund.completed', {
      orderId: String(order._id),
      buyerId: String(order.buyer),
    });
  }

  await recordEntry({
    orderId: refund.order,
    type: 'refund',
    debit: 0,
    credit: fromDecimal(refund.amount),
    currency: refund.currency,
    description: refund.reason,
  });

  return refund;
};

module.exports = { requestRefund, completeRefund };
