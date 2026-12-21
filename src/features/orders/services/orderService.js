const crypto = require('crypto');
const APIError = require('../../../utils/apiError');
const { assertActionAllowed } = require('../../identity/services/identityPolicy');
const { Listing, LISTING_TYPE, LISTING_STATUS } = require('../../listings/models/listingModel');
const listingAvailabilityService = require('../../listings/services/listingAvailabilityService');
const availabilityService = require('../../availability/services/availabilityService');
const { UserAddress } = require('../../addresses/models/addressModel');
const { getMarketplacePolicy } = require('../../settings/services/settingsService');
const { toDecimal, fromDecimal, addMoney, percentOf } = require('../../../shared/money');
const { emitDomainEvent } = require('../../../shared/events/eventBus');
const { Order, OrderEvent, OrderDeadline, ORDER_STATUS } = require('../models/orderModels');
const { assertTransition } = require('./orderStateService');
const { createPendingPayout } = require('../../finance/services/payoutService');

const serializeOrder = (order) => ({
  id: String(order._id),
  orderNumber: order.orderNumber,
  listingId: String(order.listing._id || order.listing),
  buyerId: String(order.buyer._id || order.buyer),
  ownerId: String(order.owner._id || order.owner),
  orderType: order.orderType,
  rentalStartDate: order.rentalStartDate,
  rentalEndDate: order.rentalEndDate,
  itemPrice: fromDecimal(order.itemPrice),
  rentalPrice: order.rentalPrice ? fromDecimal(order.rentalPrice) : null,
  depositAmount: fromDecimal(order.depositAmount),
  commissionAmount: fromDecimal(order.commissionAmount),
  shippingCost: fromDecimal(order.shippingCost),
  totalAmount: fromDecimal(order.totalAmount),
  currency: order.currency,
  paymentStatus: order.paymentStatus,
  status: order.status,
  shippingStatus: order.shippingStatus,
  rejectionReason: order.rejectionReason,
  createdAt: order.createdAt,
  updatedAt: order.updatedAt,
});

const loadPartyOrder = async (orderId, userId) => {
  const order = await Order.findById(orderId);
  if (!order) throw new APIError('errors.orderNotFound', 404);
  if (![String(order.buyer), String(order.owner)].includes(String(userId))) {
    throw new APIError('errors.orderForbidden', 403);
  }
  return order;
};

const transitionOrder = async (order, toStatus, { actorId, actorType = 'system', reason, metadata } = {}) => {
  assertTransition(order.status, toStatus);
  const fromStatus = order.status;
  order.status = toStatus;
  await order.save();
  await OrderEvent.create({
    order: order._id,
    fromStatus,
    toStatus,
    actorId: actorId || null,
    actorType,
    reason: reason || null,
    metadata: metadata || {},
  });
  return order;
};

const startDeadline = async (order, type, config, startsOn) => {
  if (!config?.startsOn || config.startsOn !== startsOn) return null;
  const dueAt = new Date(Date.now() + Number(config.hours) * 60 * 60 * 1000);
  try {
    return await OrderDeadline.create({
      order: order._id,
      type,
      startsOn,
      dueAt,
      onExpire: config.onExpire,
    });
  } catch (err) {
    if (err?.code === 11000) return OrderDeadline.findOne({ order: order._id, type });
    throw err;
  }
};

const createOrder = async (user, payload) => {
  assertActionAllowed(user, 'create_order');
  const policy = await getMarketplacePolicy();
  const listing = await Listing.findOne({ _id: payload.listingId, deletedAt: null });
  if (!listing) throw new APIError('errors.listingNotFound', 404, { id: payload.listingId });
  if (listing.status !== LISTING_STATUS.PUBLISHED) throw new APIError('errors.listingUnavailable', 409);
  if (String(listing.owner) === String(user._id)) throw new APIError('errors.cannotOrderOwnListing', 409);

  const orderType = payload.orderType;
  if (orderType === 'sale' && ![LISTING_TYPE.SALE, LISTING_TYPE.BOTH].includes(listing.listingType)) {
    throw new APIError('errors.orderTypeNotAllowed', 409);
  }
  if (orderType === 'rent' && ![LISTING_TYPE.RENT, LISTING_TYPE.BOTH].includes(listing.listingType)) {
    throw new APIError('errors.orderTypeNotAllowed', 409);
  }

  const address = await UserAddress.findOne({ _id: payload.addressId, user: user._id });
  if (!address) throw new APIError('errors.addressNotFound', 404);

  if (orderType === 'sale') {
    await listingAvailabilityService.assertAvailableForOrder(listing._id);
  } else {
    const check = await availabilityService.checkAvailability(listing._id, {
      startDate: payload.rentalStartDate,
      endDate: payload.rentalEndDate,
      orderType: 'rent',
    });
    if (!check.available) throw new APIError('errors.rentalPeriodUnavailable', 409);
  }

  const itemPrice = toDecimal(orderType === 'sale' ? listing.salePrice : listing.rentalPrice);
  const rentalPrice = orderType === 'rent' ? itemPrice : null;
  const commissionPercent = orderType === 'sale' ? policy.commission.salePercent : policy.commission.rentPercent;
  const commissionFixed = orderType === 'sale' ? policy.commission.saleFixed : policy.commission.rentFixed;
  const commissionAmount = addMoney(percentOf(itemPrice, commissionPercent), commissionFixed || 0);
  const depositRequired = (policy.deposit.requiredFor || []).includes(orderType);
  const depositAmount = depositRequired ? percentOf(itemPrice, policy.deposit.percent) : toDecimal(0);
  const shippingCost = toDecimal(policy.shipping.defaultCost);
  const totalAmount = addMoney(itemPrice, depositAmount, shippingCost);

  const order = await Order.create({
    orderNumber: `DLB-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    buyer: user._id,
    owner: listing.owner,
    listing: listing._id,
    orderType,
    rentalStartDate: payload.rentalStartDate || null,
    rentalEndDate: payload.rentalEndDate || null,
    deliveryAddress: address._id,
    itemPrice,
    rentalPrice,
    depositAmount,
    commissionAmount,
    shippingCost,
    totalAmount,
    currency: listing.currency || policy.currency,
    commissionSnapshot: { ...policy.commission, appliedPercent: commissionPercent, source: policy.source },
    depositSnapshot: { ...policy.deposit, required: depositRequired, source: policy.source },
    status: ORDER_STATUS.PENDING_OWNER_APPROVAL,
  });

  if (orderType === 'sale') {
    await listingAvailabilityService.reserveForOrder(listing._id, order._id);
  } else {
    await availabilityService.holdPeriodSafe({
      listingId: listing._id,
      orderId: order._id,
      startDate: payload.rentalStartDate,
      endDate: payload.rentalEndDate,
      userId: user._id,
    });
  }

  await OrderEvent.create({
    order: order._id,
    fromStatus: null,
    toStatus: ORDER_STATUS.PENDING_OWNER_APPROVAL,
    actorId: user._id,
    actorType: 'user',
    reason: 'order_created',
  });

  await startDeadline(order, 'owner_approval', policy.deadlines.ownerApproval, 'order_created');
  order.notifiedAt = new Date();
  await order.save();

  emitDomainEvent('order.created', {
    orderId: String(order._id),
    ownerId: String(order.owner),
    buyerId: String(order.buyer),
  });

  return order;
};

const approveOrder = async (user, orderId) => {
  const order = await loadPartyOrder(orderId, user._id);
  if (String(order.owner) !== String(user._id)) throw new APIError('errors.orderForbidden', 403);
  await transitionOrder(order, ORDER_STATUS.APPROVED, { actorId: user._id, actorType: 'user', reason: 'owner_approved' });
  order.approvedAt = new Date();
  await order.save();
  await transitionOrder(order, ORDER_STATUS.AWAITING_PAYMENT, { actorType: 'system', reason: 'awaiting_payment' });
  if (order.orderType === 'rent') await availabilityService.confirmPeriod(order._id);
  const policy = await getMarketplacePolicy();
  await startDeadline(order, 'payment', policy.deadlines.payment, 'owner_approved');
  await OrderDeadline.updateMany({ order: order._id, type: 'owner_approval', status: 'pending' }, { $set: { status: 'completed' } });
  emitDomainEvent('order.approved', { orderId: String(order._id), buyerId: String(order.buyer), ownerId: String(order.owner) });
  return order;
};

const rejectOrder = async (user, orderId, reason) => {
  const order = await loadPartyOrder(orderId, user._id);
  if (String(order.owner) !== String(user._id)) throw new APIError('errors.orderForbidden', 403);
  await transitionOrder(order, ORDER_STATUS.REJECTED, { actorId: user._id, actorType: 'user', reason });
  order.rejectedAt = new Date();
  order.rejectionReason = reason;
  await order.save();
  if (order.orderType === 'sale') await listingAvailabilityService.releaseReservation(order.listing, order._id);
  else await availabilityService.releasePeriod(order._id);
  await OrderDeadline.updateMany({ order: order._id, status: 'pending' }, { $set: { status: 'cancelled' } });
  emitDomainEvent('order.rejected', { orderId: String(order._id), buyerId: String(order.buyer) });
  return order;
};

const cancelOrder = async (user, orderId, reason) => {
  const order = await loadPartyOrder(orderId, user._id);
  await transitionOrder(order, ORDER_STATUS.CANCELLED, { actorId: user._id, actorType: 'user', reason: reason || 'cancelled' });
  order.cancelReason = reason || null;
  await order.save();
  if (order.orderType === 'sale' && order.status === ORDER_STATUS.CANCELLED) {
    try {
      await listingAvailabilityService.releaseReservation(order.listing, order._id);
    } catch (_err) {
      // Reservation may already have been released.
    }
  } else {
    await availabilityService.releasePeriod(order._id);
  }
  await OrderDeadline.updateMany({ order: order._id, status: 'pending' }, { $set: { status: 'cancelled' } });
  emitDomainEvent('order.cancelled', { orderId: String(order._id), buyerId: String(order.buyer) });
  return order;
};

const listOrders = async (user, { received = false, page = 1, limit = 20 } = {}) => {
  const filter = received ? { owner: user._id } : { buyer: user._id };
  const [items, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Order.countDocuments(filter),
  ]);
  return { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 } };
};

const getTimeline = async (user, orderId) => {
  const order = await loadPartyOrder(orderId, user._id);
  const events = await OrderEvent.find({ order: order._id }).sort({ createdAt: 1 });
  const deadlines = await OrderDeadline.find({ order: order._id }).sort({ dueAt: 1 });
  return { order, events, deadlines };
};

const completeIfAccepted = async (order) => {
  if (order.status !== ORDER_STATUS.ACCEPTED) return order;
  await transitionOrder(order, ORDER_STATUS.COMPLETED, { actorType: 'system', reason: 'inspection_accepted' });
  order.completedAt = new Date();
  await order.save();
  if (order.orderType === 'sale') {
    await listingAvailabilityService.markSold(order.listing, order._id);
  } else {
    await availabilityService.completePeriod(order._id);
  }
  await createPendingPayout(order);
  emitDomainEvent('order.completed', { orderId: String(order._id), buyerId: String(order.buyer), ownerId: String(order.owner) });
  return order;
};

module.exports = {
  serializeOrder,
  createOrder,
  approveOrder,
  rejectOrder,
  cancelOrder,
  listOrders,
  loadPartyOrder,
  getTimeline,
  transitionOrder,
  completeIfAccepted,
};
