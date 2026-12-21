const express = require('express');
const multer = require('multer');
const Joi = require('joi');
const asyncHandler = require('../../../utils/asyncHandler');
const validateRequest = require('../../../middleware/validateRequest');
const { requireAuth, requireVerifiedEmail } = require('../../auth/middleware/authMiddleware');
const requireVerifiedIdentity = require('../../../middleware/requireVerifiedIdentity');
const { objectId } = require('../../../utils/mongoId');
const { publicReadRateLimiter } = require('../../../middleware/rateLimiter');
const listingController = require('../../listings/controllers/listingController');
const { listQuerySchema } = require('../../listings/validation/listingValidation');
const favoriteService = require('../../favorites/services/favoriteService');
const orderService = require('../../orders/services/orderService');
const paymentService = require('../../payments/services/paymentService');
const shippingService = require('../../shipping/services/shippingService');
const inspectionService = require('../../shipping/services/inspectionService');
const disputeService = require('../../disputes/services/disputeService');
const reviewService = require('../../reviews/services/reviewService');
const notificationService = require('../../notifications/services/notificationService');
const payoutService = require('../../finance/services/payoutService');
const refundService = require('../../finance/services/refundService');
const { fromDecimal } = require('../../../shared/money');
const requestMeta = require('../../../utils/requestMeta');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 1 } });
const router = express.Router();

router.get('/search', publicReadRateLimiter, validateRequest.validateQuery(listQuerySchema), asyncHandler(listingController.search));

router.get('/favorites', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  const result = await favoriteService.listFavorites(req.user, req.query);
  res.status(200).json({ status: 'success', pagination: result.pagination, data: { favorites: result.items } });
}));
router.post('/favorites/:listingId', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  const result = await favoriteService.addFavorite(req.user, req.params.listingId);
  res.status(201).json({ status: 'success', message: req.t('messages.favoriteAdded'), data: result });
}));
router.delete('/favorites/:listingId', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  const result = await favoriteService.removeFavorite(req.user, req.params.listingId);
  res.status(200).json({ status: 'success', message: req.t('messages.favoriteRemoved'), data: result });
}));
router.get('/favorites/:listingId/status', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  const result = await favoriteService.getStatus(req.user, req.params.listingId);
  res.status(200).json({ status: 'success', data: result });
}));

router.post('/orders', requireAuth, requireVerifiedEmail, requireVerifiedIdentity, validateRequest(() => Joi.object({
  listingId: Joi.string().hex().length(24).required(),
  orderType: Joi.string().valid('sale', 'rent').required(),
  addressId: Joi.string().hex().length(24).required(),
  rentalStartDate: Joi.date().iso(),
  rentalEndDate: Joi.date().iso(),
})), asyncHandler(async (req, res) => {
  const order = await orderService.createOrder(req.user, req.body);
  res.status(201).json({ status: 'success', data: { order: orderService.serializeOrder(order) } });
}));
router.get('/orders', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  const result = await orderService.listOrders(req.user, req.query);
  res.status(200).json({ status: 'success', pagination: result.pagination, data: { orders: result.items.map(orderService.serializeOrder) } });
}));
router.get('/orders/:id', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  const order = await orderService.loadPartyOrder(req.params.id, req.user._id);
  res.status(200).json({ status: 'success', data: { order: orderService.serializeOrder(order) } });
}));
router.post('/orders/:id/approve', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  const order = await orderService.approveOrder(req.user, req.params.id);
  res.status(200).json({ status: 'success', data: { order: orderService.serializeOrder(order) } });
}));
router.post('/orders/:id/reject', requireAuth, requireVerifiedEmail, validateRequest(() => Joi.object({
  reason: Joi.string().trim().min(3).max(1000).required(),
})), asyncHandler(async (req, res) => {
  const order = await orderService.rejectOrder(req.user, req.params.id, req.body.reason);
  res.status(200).json({ status: 'success', data: { order: orderService.serializeOrder(order) } });
}));
router.post('/orders/:id/cancel', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  const order = await orderService.cancelOrder(req.user, req.params.id, req.body?.reason);
  res.status(200).json({ status: 'success', data: { order: orderService.serializeOrder(order) } });
}));
router.get('/orders/:id/timeline', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  const result = await orderService.getTimeline(req.user, req.params.id);
  res.status(200).json({
    status: 'success',
    data: {
      order: orderService.serializeOrder(result.order),
      events: result.events,
      deadlines: result.deadlines,
    },
  });
}));

router.post('/payments/create-session', requireAuth, requireVerifiedEmail, validateRequest(() => Joi.object({
  orderId: Joi.string().hex().length(24).required(),
  idempotencyKey: Joi.string().max(120),
})), asyncHandler(async (req, res) => {
  const payment = await paymentService.createSession(req.user, req.body, requestMeta(req));
  res.status(201).json({
    status: 'success',
    data: {
      payment: {
        id: String(payment._id),
        status: payment.status,
        amount: fromDecimal(payment.amount),
        currency: payment.currency,
        sessionUrl: payment.sessionUrl,
      },
    },
  });
}));
router.post('/payments/webhooks/kashier', asyncHandler(async (req, res) => {
  const result = await paymentService.handleKashierWebhook(req.body, req.get('x-kashier-signature'));
  res.status(result.duplicate ? 409 : 200).end();
}));
router.get('/payments/:id', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  const payment = await paymentService.getPayment(req.user, req.params.id);
  res.status(200).json({
    status: 'success',
    data: { payment: { id: String(payment._id), status: payment.status, amount: fromDecimal(payment.amount), currency: payment.currency } },
  });
}));
router.post('/payments/:id/refund', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  const payment = await paymentService.getPayment(req.user, req.params.id);
  const refund = await refundService.requestRefund({
    orderId: payment.order,
    amount: req.body.amount,
    reason: req.body.reason || 'requested',
    requestedBy: req.user._id,
  });
  res.status(201).json({ status: 'success', data: { refund } });
}));

router.post('/orders/:orderId/shipping', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  const shipment = await shippingService.createShipment(req.user, req.params.orderId);
  res.status(201).json({ status: 'success', data: { shipment: shippingService.publicShipment(shipment) } });
}));
router.get('/orders/:orderId/shipping', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  const shipment = await shippingService.getOrderShipment(req.user, req.params.orderId);
  res.status(200).json({ status: 'success', data: { shipment } });
}));
router.get('/shipping/:shipmentId/track', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  const result = await shippingService.trackShipment(req.user, req.params.shipmentId);
  res.status(200).json({ status: 'success', data: result });
}));
router.post('/shipping/webhooks/:provider', asyncHandler(async (req, res) => {
  await shippingService.handleProviderWebhook(req.params.provider, req.body);
  res.status(200).end();
}));
router.post('/orders/:orderId/inspection/accept', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  const inspection = await inspectionService.acceptInspection(req.user, req.params.orderId, req.body?.notes);
  res.status(200).json({ status: 'success', data: { inspection } });
}));
router.post('/orders/:orderId/inspection/reject', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  const inspection = await inspectionService.rejectInspection(req.user, req.params.orderId, req.body?.notes);
  res.status(200).json({ status: 'success', data: { inspection } });
}));
router.post('/orders/:orderId/inspection/evidence', requireAuth, requireVerifiedEmail, upload.single('file'), asyncHandler(async (req, res) => {
  const evidence = await inspectionService.addEvidence(req.user, req.params.orderId, req.file);
  res.status(201).json({ status: 'success', data: { evidence: { id: String(evidence._id), mimeType: evidence.mimeType } } });
}));
router.post('/orders/:orderId/returns', requireAuth, requireVerifiedEmail, validateRequest(() => Joi.object({
  reason: Joi.string().trim().min(3).max(1000).required(),
})), asyncHandler(async (req, res) => {
  const request = await inspectionService.createReturn(req.user, req.params.orderId, req.body.reason);
  res.status(201).json({ status: 'success', data: { returnRequest: request } });
}));
router.get('/orders/:orderId/returns', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  const items = await inspectionService.listReturns(req.user, req.params.orderId);
  res.status(200).json({ status: 'success', data: { returns: items } });
}));

router.post('/orders/:orderId/disputes', requireAuth, requireVerifiedEmail, validateRequest(() => Joi.object({
  category: Joi.string().trim().min(3).max(80).required(),
  description: Joi.string().trim().min(10).max(4000).required(),
})), asyncHandler(async (req, res) => {
  const dispute = await disputeService.openDispute(req.user, req.params.orderId, req.body);
  res.status(201).json({ status: 'success', data: { dispute } });
}));
router.post('/disputes/:id/evidence', requireAuth, requireVerifiedEmail, upload.single('file'), asyncHandler(async (req, res) => {
  const evidence = await disputeService.addEvidence(req.user, req.params.id, req.file);
  res.status(201).json({ status: 'success', data: { evidence: { id: String(evidence._id) } } });
}));
router.get('/disputes/:id/evidence', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  const evidence = await disputeService.listEvidence(req.user, req.params.id);
  res.status(200).json({ status: 'success', data: { evidence } });
}));

router.post('/orders/:orderId/reviews', requireAuth, requireVerifiedEmail, validateRequest(() => Joi.object({
  rating: Joi.number().integer().min(1).max(5).required(),
  comment: Joi.string().trim().max(2000).allow(''),
})), asyncHandler(async (req, res) => {
  const review = await reviewService.createReview(req.user, req.params.orderId, req.body);
  res.status(201).json({ status: 'success', data: { review } });
}));
router.get('/users/:userId/reviews', publicReadRateLimiter, asyncHandler(async (req, res) => {
  const reviews = await reviewService.listUserReviews(req.params.userId);
  res.status(200).json({ status: 'success', data: { reviews } });
}));
router.get('/listings/:listingId/reviews', publicReadRateLimiter, asyncHandler(async (req, res) => {
  const reviews = await reviewService.listListingReviews(req.params.listingId);
  res.status(200).json({ status: 'success', data: { reviews } });
}));

router.get('/notifications', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  const result = await notificationService.listNotifications(req.user, req.query);
  res.status(200).json({ status: 'success', pagination: result.pagination, data: { notifications: result.items } });
}));
router.get('/notifications/unread-count', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  const count = await notificationService.unreadCount(req.user);
  res.status(200).json({ status: 'success', data: { count } });
}));
router.patch('/notifications/read-all', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  await notificationService.markAllRead(req.user);
  res.status(200).json({ status: 'success' });
}));
router.patch('/notifications/:id/read', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  await notificationService.markRead(req.user, req.params.id);
  res.status(200).json({ status: 'success' });
}));
router.delete('/notifications/:id', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  await notificationService.removeNotification(req.user, req.params.id);
  res.status(200).json({ status: 'success' });
}));
router.delete('/notifications', requireAuth, requireVerifiedEmail, asyncHandler(async (req, res) => {
  await notificationService.clearNotifications(req.user);
  res.status(200).json({ status: 'success' });
}));

module.exports = router;
module.exports.payoutService = payoutService;
