const express = require('express');
const asyncHandler = require('../../../utils/asyncHandler');
const orderService = require('../../orders/services/orderService');
const paymentService = require('../../payments/services/paymentService');
const payoutService = require('../../finance/services/payoutService');
const reviewService = require('../../reviews/services/reviewService');
const notificationService = require('../../notifications/services/notificationService');
const { fromDecimal } = require('../../../shared/money');
const { OwnerPayout } = require('../../finance/models/financeModels');

const router = express.Router();

router.get('/orders', asyncHandler(async (req, res) => {
  const result = await orderService.listOrders(req.user, { ...req.query, received: false });
  res.status(200).json({ status: 'success', pagination: result.pagination, data: { orders: result.items.map(orderService.serializeOrder) } });
}));
router.get('/orders/received', asyncHandler(async (req, res) => {
  const result = await orderService.listOrders(req.user, { ...req.query, received: true });
  res.status(200).json({ status: 'success', pagination: result.pagination, data: { orders: result.items.map(orderService.serializeOrder) } });
}));
router.get('/payments', asyncHandler(async (req, res) => {
  const payments = await paymentService.listMyPayments(req.user);
  res.status(200).json({
    status: 'success',
    data: {
      payments: payments.map((payment) => ({
        id: String(payment._id),
        orderId: String(payment.order),
        status: payment.status,
        amount: fromDecimal(payment.amount),
        currency: payment.currency,
      })),
    },
  });
}));
router.get('/financial-summary', asyncHandler(async (req, res) => {
  const summary = await payoutService.financialSummary(req.user._id);
  res.status(200).json({ status: 'success', data: { summary } });
}));
router.get('/payouts', asyncHandler(async (req, res) => {
  const payouts = await OwnerPayout.find({ owner: req.user._id }).sort({ createdAt: -1 });
  res.status(200).json({
    status: 'success',
    data: {
      payouts: payouts.map((item) => ({
        id: String(item._id),
        orderId: String(item.order),
        netAmount: fromDecimal(item.netAmount),
        status: item.status,
        currency: item.currency,
      })),
    },
  });
}));
router.get('/reviews', asyncHandler(async (req, res) => {
  const reviews = await reviewService.listMine(req.user);
  res.status(200).json({ status: 'success', data: { reviews } });
}));
router.get('/notification-preferences', asyncHandler(async (req, res) => {
  const preferences = await notificationService.getPreferences(req.user._id);
  res.status(200).json({ status: 'success', data: { preferences } });
}));
router.patch('/notification-preferences', asyncHandler(async (req, res) => {
  const preferences = await notificationService.updatePreferences(req.user, req.body || {});
  res.status(200).json({ status: 'success', data: { preferences } });
}));

module.exports = router;
