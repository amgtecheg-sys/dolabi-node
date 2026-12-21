const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const APIError = require('../../../utils/apiError');
const { getPrivateUploadsSubdir } = require('../../../config/uploadsPath');
const { emitDomainEvent } = require('../../../shared/events/eventBus');
const { Order, ORDER_STATUS } = require('../../orders/models/orderModels');
const { transitionOrder } = require('../../orders/services/orderService');
const { holdPayout } = require('../../finance/services/payoutService');
const { requestRefund, completeRefund } = require('../../finance/services/refundService');
const { Dispute, DisputeEvidence } = require('../models/disputeModels');

const OPEN_STATUSES = ['open', 'under_review', 'awaiting_evidence', 'awaiting_response'];

const openDispute = async (user, orderId, { category, description }) => {
  const order = await Order.findById(orderId);
  if (!order) throw new APIError('errors.orderNotFound', 404);
  if (![String(order.buyer), String(order.owner)].includes(String(user._id))) {
    throw new APIError('errors.orderForbidden', 403);
  }
  const againstUser = String(order.buyer) === String(user._id) ? order.owner : order.buyer;
  const dispute = await Dispute.create({
    order: order._id,
    openedBy: user._id,
    againstUser,
    category,
    description,
  });
  if (order.status !== ORDER_STATUS.DISPUTED && order.status !== ORDER_STATUS.CANCELLED) {
    try {
      await transitionOrder(order, ORDER_STATUS.DISPUTED, { actorId: user._id, actorType: 'user', reason: category });
    } catch (_err) {
      // Some terminal states cannot move to disputed; the dispute record still stands.
    }
  }
  await holdPayout(order._id);
  emitDomainEvent('dispute.opened', {
    disputeId: String(dispute._id),
    orderId: String(order._id),
    againstUserId: String(againstUser),
    openedBy: String(user._id),
  });
  return dispute;
};

const loadParticipantDispute = async (user, disputeId) => {
  const dispute = await Dispute.findById(disputeId);
  if (!dispute) throw new APIError('errors.disputeNotFound', 404);
  if (![String(dispute.openedBy), String(dispute.againstUser)].includes(String(user._id))) {
    throw new APIError('errors.disputeForbidden', 403);
  }
  return dispute;
};

const addEvidence = async (user, disputeId, file) => {
  const dispute = await loadParticipantDispute(user, disputeId);
  if (!OPEN_STATUSES.includes(dispute.status)) throw new APIError('errors.disputeClosed', 409);
  if (!file) throw new APIError('errors.evidenceRequired', 400);
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  if (!allowed.includes(file.mimetype)) throw new APIError('errors.invalidEvidenceType', 400);
  const dir = getPrivateUploadsSubdir('disputes');
  const storageKey = `${crypto.randomBytes(16).toString('hex')}${path.extname(file.originalname || '')}`;
  await fs.writeFile(path.join(dir, storageKey), file.buffer);
  return DisputeEvidence.create({
    dispute: dispute._id,
    uploadedBy: user._id,
    storageKey,
    mimeType: file.mimetype,
    size: file.size,
  });
};

const listEvidence = async (user, disputeId) => {
  const dispute = await loadParticipantDispute(user, disputeId);
  return DisputeEvidence.find({ dispute: dispute._id }).select('-storageKey');
};

const assignDispute = async (disputeId, adminId) => {
  const dispute = await Dispute.findByIdAndUpdate(
    disputeId,
    { $set: { assignedAdmin: adminId, status: 'under_review' } },
    { returnDocument: 'after' }
  );
  if (!dispute) throw new APIError('errors.disputeNotFound', 404);
  return dispute;
};

const resolveDispute = async (disputeId, { resolution, resolutionNotes, refundAmount, adminId }) => {
  const dispute = await Dispute.findById(disputeId);
  if (!dispute) throw new APIError('errors.disputeNotFound', 404);
  dispute.status = 'resolved';
  dispute.resolution = resolution;
  dispute.resolutionNotes = resolutionNotes || null;
  dispute.closedAt = new Date();
  await dispute.save();

  if (resolution === 'refund_buyer') {
    const refund = await requestRefund({
      orderId: dispute.order,
      amount: refundAmount,
      reason: resolutionNotes || 'dispute_resolution',
      approvedBy: adminId,
    });
    await completeRefund(refund._id, `dispute-${dispute._id}`);
  }

  emitDomainEvent('dispute.resolved', {
    disputeId: String(dispute._id),
    openedBy: String(dispute.openedBy),
    orderId: String(dispute.order),
  });
  return dispute;
};

module.exports = {
  openDispute,
  addEvidence,
  listEvidence,
  assignDispute,
  resolveDispute,
  loadParticipantDispute,
};
