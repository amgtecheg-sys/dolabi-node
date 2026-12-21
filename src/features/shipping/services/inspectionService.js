const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const APIError = require('../../../utils/apiError');
const { getPrivateUploadsSubdir } = require('../../../config/uploadsPath');
const { Order, ORDER_STATUS } = require('../../orders/models/orderModels');
const { transitionOrder, completeIfAccepted } = require('../../orders/services/orderService');
const { releasePayout, releaseDeposit } = require('../../finance/services/payoutService');
const { Inspection, InspectionEvidence, ReturnRequest } = require('../models/shippingModels');
const { emitDomainEvent } = require('../../../shared/events/eventBus');

const loadInspectionOrder = async (user, orderId) => {
  const order = await Order.findById(orderId);
  if (!order) throw new APIError('errors.orderNotFound', 404);
  if (String(order.buyer) !== String(user._id)) throw new APIError('errors.orderForbidden', 403);
  if (order.status !== ORDER_STATUS.UNDER_INSPECTION) throw new APIError('errors.inspectionNotOpen', 409);
  const inspection = await Inspection.findOne({ order: order._id, status: 'open' });
  if (!inspection) throw new APIError('errors.inspectionNotOpen', 409);
  return { order, inspection };
};

const acceptInspection = async (user, orderId, notes) => {
  const { order, inspection } = await loadInspectionOrder(user, orderId);
  inspection.result = 'accepted';
  inspection.status = 'closed';
  inspection.notes = notes || null;
  await inspection.save();
  await transitionOrder(order, ORDER_STATUS.ACCEPTED, { actorId: user._id, actorType: 'user', reason: 'inspection_accepted' });
  await completeIfAccepted(order);
  await releasePayout(order._id);
  if (order.orderType === 'rent') await releaseDeposit(order._id);
  return inspection;
};

const rejectInspection = async (user, orderId, notes) => {
  const { order, inspection } = await loadInspectionOrder(user, orderId);
  inspection.result = 'rejected';
  inspection.status = 'closed';
  inspection.notes = notes || null;
  await inspection.save();
  await transitionOrder(order, ORDER_STATUS.RETURN_REQUESTED, {
    actorId: user._id,
    actorType: 'user',
    reason: notes || 'inspection_rejected',
  });
  await ReturnRequest.create({
    order: order._id,
    requestedBy: user._id,
    reason: notes || 'inspection_rejected',
    status: 'requested',
  });
  emitDomainEvent('return.requested', { orderId: String(order._id), ownerId: String(order.owner), buyerId: String(order.buyer) });
  return inspection;
};

const addEvidence = async (user, orderId, file) => {
  const { inspection } = await loadInspectionOrder(user, orderId);
  if (!file) throw new APIError('errors.evidenceRequired', 400);
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  if (!allowed.includes(file.mimetype)) throw new APIError('errors.invalidEvidenceType', 400);
  if (file.size > 8 * 1024 * 1024) throw new APIError('errors.fileTooLarge', 400);

  const dir = getPrivateUploadsSubdir('evidence');
  const storageKey = `${crypto.randomBytes(16).toString('hex')}${path.extname(file.originalname || '')}`;
  await fs.writeFile(path.join(dir, storageKey), file.buffer);
  const evidence = await InspectionEvidence.create({
    inspection: inspection._id,
    uploadedBy: user._id,
    storageKey,
    mimeType: file.mimetype,
    size: file.size,
  });
  inspection.evidence.push(evidence._id);
  await inspection.save();
  return evidence;
};

const createReturn = async (user, orderId, reason) => {
  const order = await Order.findById(orderId);
  if (!order) throw new APIError('errors.orderNotFound', 404);
  if (String(order.buyer) !== String(user._id)) throw new APIError('errors.orderForbidden', 403);
  if (![ORDER_STATUS.UNDER_INSPECTION, ORDER_STATUS.RETURN_REQUESTED, ORDER_STATUS.ACCEPTED].includes(order.status)) {
    throw new APIError('errors.returnNotAllowed', 409);
  }
  const existing = await ReturnRequest.findOne({ order: order._id, status: { $in: ['requested', 'approved', 'in_transit'] } });
  if (existing) return existing;
  if (order.status !== ORDER_STATUS.RETURN_REQUESTED) {
    await transitionOrder(order, ORDER_STATUS.RETURN_REQUESTED, { actorId: user._id, actorType: 'user', reason });
  }
  const request = await ReturnRequest.create({
    order: order._id,
    requestedBy: user._id,
    reason,
    status: 'requested',
  });
  emitDomainEvent('return.requested', { orderId: String(order._id), ownerId: String(order.owner) });
  return request;
};

const listReturns = async (user, orderId) => {
  const order = await Order.findById(orderId);
  if (!order) throw new APIError('errors.orderNotFound', 404);
  if (![String(order.buyer), String(order.owner)].includes(String(user._id))) {
    throw new APIError('errors.orderForbidden', 403);
  }
  return ReturnRequest.find({ order: order._id }).sort({ createdAt: -1 });
};

module.exports = { acceptInspection, rejectInspection, addEvidence, createReturn, listReturns };
