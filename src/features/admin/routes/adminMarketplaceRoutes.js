const express = require('express');
const asyncHandler = require('../../../utils/asyncHandler');
const { requireAdminAuth, requirePermission } = require('../../../middleware/requireAdminPermission');
const { PERMISSIONS } = require('../models/adminModels');
const { User, ACCOUNT_STATUS, AuditLog } = require('../../auth/models/authModels');
const dashboardService = require('../services/adminDashboardService');
const { Listing } = require('../../listings/models/listingModel');
const { Order } = require('../../orders/models/orderModels');
const { Payment, Refund, OwnerPayout, FinancialLedger } = require('../../finance/models/financeModels');
const { Shipment } = require('../../shipping/models/shippingModels');
const { Dispute } = require('../../disputes/models/disputeModels');
const disputeService = require('../../disputes/services/disputeService');
const settingsService = require('../../settings/services/settingsService');
const { recordAudit } = require('../../auth/services/authService');
const requestMeta = require('../../../utils/requestMeta');
const APIError = require('../../../utils/apiError');

const router = express.Router();

router.use(requireAdminAuth);

router.get('/dashboard/overview', requirePermission(PERMISSIONS.DASHBOARD_READ), asyncHandler(async (_req, res) => {
  const data = await dashboardService.overview();
  res.status(200).json({ status: 'success', data });
}));

router.get('/users', requirePermission(PERMISSIONS.USERS_READ), asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.q) filter.$or = [{ email: new RegExp(req.query.q, 'i') }, { fullName: new RegExp(req.query.q, 'i') }];
  const users = await User.find(filter).limit(50).sort({ createdAt: -1 });
  res.status(200).json({
    status: 'success',
    data: {
      users: users.map((user) => ({
        id: String(user._id),
        fullName: user.fullName,
        email: user.email,
        accountStatus: user.accountStatus,
        identityVerificationStatus: user.identityVerificationStatus,
      })),
    },
  });
}));

router.get('/users/:id', requirePermission(PERMISSIONS.USERS_READ), asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new APIError('errors.userNotFound', 404, { uid: req.params.id });
  res.status(200).json({
    status: 'success',
    data: {
      user: {
        id: String(user._id),
        fullName: user.fullName,
        email: user.email,
        accountStatus: user.accountStatus,
        identityVerificationStatus: user.identityVerificationStatus,
      },
    },
  });
}));

router.patch('/users/:id/status', requirePermission(PERMISSIONS.USERS_WRITE), asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new APIError('errors.userNotFound', 404, { uid: req.params.id });
  if (!['active', 'suspended'].includes(req.body.status)) throw new APIError('errors.validationError', 400, { messages: 'Invalid status' });
  user.accountStatus = req.body.status === 'suspended' ? ACCOUNT_STATUS.SUSPENDED : ACCOUNT_STATUS.ACTIVE;
  user.tokenVersion += 1;
  await user.save();
  await recordAudit(requestMeta(req), {
    action: 'admin.user_status',
    targetType: 'user',
    targetId: user._id,
    metadata: { status: user.accountStatus, adminId: req.admin.id },
  });
  res.status(200).json({ status: 'success', data: { id: String(user._id), accountStatus: user.accountStatus } });
}));

router.get('/orders', requirePermission(PERMISSIONS.ORDERS_READ), asyncHandler(async (_req, res) => {
  const orders = await Order.find().sort({ createdAt: -1 }).limit(50);
  res.status(200).json({ status: 'success', data: { orders } });
}));
router.get('/orders/:id', requirePermission(PERMISSIONS.ORDERS_READ), asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw new APIError('errors.orderNotFound', 404);
  res.status(200).json({ status: 'success', data: { order } });
}));
router.get('/payments', requirePermission(PERMISSIONS.FINANCE_READ), asyncHandler(async (_req, res) => {
  res.status(200).json({ status: 'success', data: { payments: await Payment.find().sort({ createdAt: -1 }).limit(50) } });
}));
router.get('/refunds', requirePermission(PERMISSIONS.FINANCE_READ), asyncHandler(async (_req, res) => {
  res.status(200).json({ status: 'success', data: { refunds: await Refund.find().sort({ createdAt: -1 }).limit(50) } });
}));
router.get('/payouts', requirePermission(PERMISSIONS.FINANCE_READ), asyncHandler(async (_req, res) => {
  res.status(200).json({ status: 'success', data: { payouts: await OwnerPayout.find().sort({ createdAt: -1 }).limit(50) } });
}));
router.get('/ledger', requirePermission(PERMISSIONS.FINANCE_READ), asyncHandler(async (_req, res) => {
  res.status(200).json({ status: 'success', data: { entries: await FinancialLedger.find().sort({ createdAt: -1 }).limit(100) } });
}));
router.get('/shipments', requirePermission(PERMISSIONS.SHIPPING_READ), asyncHandler(async (_req, res) => {
  res.status(200).json({ status: 'success', data: { shipments: await Shipment.find().sort({ createdAt: -1 }).limit(50) } });
}));
router.get('/disputes', requirePermission(PERMISSIONS.DISPUTES_MANAGE), asyncHandler(async (_req, res) => {
  res.status(200).json({ status: 'success', data: { disputes: await Dispute.find().sort({ createdAt: -1 }).limit(50) } });
}));
router.patch('/disputes/:id/assign', requirePermission(PERMISSIONS.DISPUTES_MANAGE), asyncHandler(async (req, res) => {
  const dispute = await disputeService.assignDispute(req.params.id, req.admin.id);
  res.status(200).json({ status: 'success', data: { dispute } });
}));
router.post('/disputes/:id/resolve', requirePermission(PERMISSIONS.DISPUTES_MANAGE), asyncHandler(async (req, res) => {
  const dispute = await disputeService.resolveDispute(req.params.id, { ...req.body, adminId: req.admin.id });
  res.status(200).json({ status: 'success', data: { dispute } });
}));
router.get('/settings', requirePermission(PERMISSIONS.SETTINGS_WRITE), asyncHandler(async (_req, res) => {
  res.status(200).json({ status: 'success', data: { settings: await settingsService.listSettings() } });
}));
router.patch('/settings', requirePermission(PERMISSIONS.SETTINGS_WRITE), asyncHandler(async (req, res) => {
  const saved = await settingsService.upsertSetting({
    key: req.body.key,
    value: req.body.value,
    approved: req.body.approved === true,
    actor: req.admin.id,
    reason: req.body.reason,
  });
  await recordAudit(requestMeta(req), {
    action: 'admin.setting_updated',
    targetType: 'setting',
    targetId: saved.key,
    metadata: { adminId: req.admin.id },
  });
  res.status(200).json({ status: 'success', data: { setting: saved } });
}));
router.get('/audit-logs', requirePermission(PERMISSIONS.AUDIT_READ), asyncHandler(async (_req, res) => {
  const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(100);
  res.status(200).json({ status: 'success', data: { logs } });
}));

module.exports = router;
