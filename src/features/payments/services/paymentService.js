const crypto = require('crypto');
const APIError = require('../../../utils/apiError');
const { fromDecimal, moneyEquals, toDecimal } = require('../../../shared/money');
const { emitDomainEvent } = require('../../../shared/events/eventBus');
const { Order, ORDER_STATUS, PAYMENT_STATUS } = require('../../orders/models/orderModels');
const { Payment, WebhookEvent } = require('../../finance/models/financeModels');
const { recordEntry } = require('../../finance/services/ledgerService');
const kashier = require('./kashier.service');
const { transitionOrder } = require('../../orders/services/orderService');

const createSession = async (user, { orderId, idempotencyKey }, meta) => {
  const order = await Order.findById(orderId);
  if (!order) throw new APIError('errors.orderNotFound', 404);
  if (String(order.buyer) !== String(user._id)) throw new APIError('errors.orderForbidden', 403);
  if (![ORDER_STATUS.AWAITING_PAYMENT, ORDER_STATUS.APPROVED].includes(order.status)) {
    throw new APIError('errors.orderNotPayable', 409);
  }

  const succeeded = await Payment.findOne({ order: order._id, status: 'succeeded' });
  if (succeeded) throw new APIError('errors.orderAlreadyPaid', 409);

  const key = idempotencyKey || `pay:${order._id}:${user._id}:${fromDecimal(order.totalAmount)}`;
  const existing = await Payment.findOne({ idempotencyKey: key });
  if (existing) return existing;

  if (order.status === ORDER_STATUS.APPROVED) {
    await transitionOrder(order, ORDER_STATUS.AWAITING_PAYMENT, { actorType: 'system', reason: 'payment_session' });
  }

  const providerOrderId = `${order.orderNumber}-${crypto.randomBytes(3).toString('hex')}`;
  const session = await kashier.createPaymentSession({
    amount: fromDecimal(order.totalAmount).toFixed(2),
    currency: order.currency,
    order: providerOrderId,
    customer: { email: user.email, reference: String(user._id) },
    redirectUrl: `${process.env.BASE_URL || 'http://localhost:3000'}/payments/return`,
    webhookUrl: `${process.env.BASE_URL || 'http://localhost:3000'}/api/v1/payments/webhooks/kashier`,
    locale: meta.locale,
  }).catch((err) => {
    if (err.code === 'KASHIER_NOT_CONFIGURED') throw new APIError('errors.kashierNotConfigured', 503);
    throw new APIError('errors.paymentSessionFailed', 502);
  });

  const payment = await Payment.create({
    order: order._id,
    user: user._id,
    amount: order.totalAmount,
    currency: order.currency,
    status: 'pending',
    providerSessionId: session.sessionId,
    providerOrderId,
    sessionUrl: session.sessionUrl,
    idempotencyKey: key,
  });

  order.paymentStatus = PAYMENT_STATUS.PROCESSING;
  await order.save();
  return payment;
};

const applySuccessfulPayment = async (payment, webhookData) => {
  if (payment.status === 'succeeded') return payment;

  const order = await Order.findById(payment.order);
  if (!order) throw new APIError('errors.orderNotFound', 404);

  if (!moneyEquals(payment.amount, webhookData.amount) || payment.currency !== webhookData.currency) {
    throw new APIError('errors.paymentAmountMismatch', 409);
  }

  const alreadyPaid = await Payment.findOne({ order: order._id, status: 'succeeded', _id: { $ne: payment._id } });
  if (alreadyPaid) throw new APIError('errors.orderAlreadyPaid', 409);

  payment.status = 'succeeded';
  payment.transactionReference = webhookData.transactionId;
  payment.paidAt = new Date();
  await payment.save();

  order.paymentStatus = PAYMENT_STATUS.SUCCEEDED;
  order.paidAt = new Date();
  await order.save();

  if (order.status === ORDER_STATUS.AWAITING_PAYMENT) {
    await transitionOrder(order, ORDER_STATUS.PAID, { actorType: 'system', reason: 'payment_confirmed' });
  }

  await recordEntry({
    orderId: order._id,
    userId: order.buyer,
    type: 'payment.capture',
    debit: fromDecimal(payment.amount),
    credit: 0,
    currency: payment.currency,
    description: `Payment captured for ${order.orderNumber}`,
  });
  await recordEntry({
    orderId: order._id,
    userId: order.owner,
    type: 'payment.capture',
    debit: 0,
    credit: fromDecimal(payment.amount),
    currency: payment.currency,
    description: `Platform hold for ${order.orderNumber}`,
  });

  emitDomainEvent('payment.succeeded', {
    orderId: String(order._id),
    buyerId: String(order.buyer),
    ownerId: String(order.owner),
  });
  return payment;
};

const handleKashierWebhook = async (payload, signature) => {
  if (!kashier.verifyWebhookSignature(payload, signature)) {
    throw new APIError('errors.invalidWebhookSignature', 401);
  }

  const data = payload.data || {};
  const required = ['status', 'amount', 'currency', 'merchantOrderId', 'transactionId'];
  for (const field of required) {
    if (!(data.signatureKeys || []).includes(field)) {
      throw new APIError('errors.invalidWebhookSignature', 401);
    }
  }

  const eventKey = `${data.transactionId}:${data.status}`;
  try {
    await WebhookEvent.create({ provider: 'kashier', eventKey, payload });
  } catch (err) {
    if (err?.code === 11000) return { duplicate: true };
    throw err;
  }

  const payment = await Payment.findOne({ providerOrderId: data.merchantOrderId });
  if (!payment) throw new APIError('errors.paymentNotFound', 404);

  if (data.status === 'SUCCESS') {
    await applySuccessfulPayment(payment, data);
  } else if (data.status === 'FAILURE') {
    payment.status = 'failed';
    payment.failureReason = data.transactionResponseCode || 'FAILURE';
    await payment.save();
    const order = await Order.findById(payment.order);
    if (order) {
      order.paymentStatus = PAYMENT_STATUS.FAILED;
      await order.save();
      emitDomainEvent('payment.failed', {
        orderId: String(order._id),
        buyerId: String(order.buyer),
      });
    }
  } else {
    payment.status = 'processing';
    await payment.save();
  }

  return { duplicate: false, payment };
};

const getPayment = async (user, paymentId) => {
  const payment = await Payment.findById(paymentId);
  if (!payment) throw new APIError('errors.paymentNotFound', 404);
  if (String(payment.user) !== String(user._id)) throw new APIError('errors.orderForbidden', 403);
  return payment;
};

const listMyPayments = async (user) => Payment.find({ user: user._id }).sort({ createdAt: -1 }).limit(100);

module.exports = {
  createSession,
  handleKashierWebhook,
  getPayment,
  listMyPayments,
  applySuccessfulPayment,
};
