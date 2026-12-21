const crypto = require('crypto');
const APIError = require('../../../utils/apiError');
const { emitDomainEvent } = require('../../../shared/events/eventBus');
const { Order, ORDER_STATUS } = require('../../orders/models/orderModels');
const { transitionOrder } = require('../../orders/services/orderService');
const { Listing } = require('../../listings/models/listingModel');
const { UserAddress } = require('../../addresses/models/addressModel');
const { getMarketplacePolicy } = require('../../settings/services/settingsService');
const { getShippingProvider } = require('../providers/providerRegistry');
const { Shipment, ShippingEvent, Inspection, SHIPMENT_STATUS } = require('../models/shippingModels');

const SHIPMENT_TRANSITIONS = {
  pending: ['ready_for_pickup', 'cancelled'],
  ready_for_pickup: ['picked_up', 'cancelled', 'failed'],
  picked_up: ['in_transit', 'failed'],
  in_transit: ['out_for_delivery', 'failed', 'returned'],
  out_for_delivery: ['delivered', 'failed'],
  delivered: ['returned'],
  failed: ['ready_for_pickup', 'cancelled'],
  returned: [],
  cancelled: [],
};

const publicShipment = (shipment) => ({
  id: String(shipment._id),
  orderId: String(shipment.order),
  provider: shipment.provider,
  shipmentReference: shipment.shipmentReference,
  trackingNumber: shipment.trackingNumber,
  shippingCost: shipment.shippingCost,
  status: shipment.status,
  direction: shipment.direction,
  pickupDate: shipment.pickupDate,
  deliveryDate: shipment.deliveryDate,
});

const createShipment = async (user, orderId) => {
  const order = await Order.findById(orderId);
  if (!order) throw new APIError('errors.orderNotFound', 404);
  if (String(order.owner) !== String(user._id)) throw new APIError('errors.orderForbidden', 403);
  if (order.status !== ORDER_STATUS.PAID && order.status !== ORDER_STATUS.PREPARING_SHIPMENT) {
    throw new APIError('errors.orderNotReadyForShipping', 409);
  }

  const existing = await Shipment.findOne({ order: order._id, direction: 'outbound' });
  if (existing) return existing;

  const listing = await Listing.findById(order.listing);
  if (!listing?.address) throw new APIError('errors.listingAddressRequired', 409);

  const provider = getShippingProvider();
  const created = await provider.createShipment();
  const shipment = await Shipment.create({
    order: order._id,
    provider: provider.name,
    shipmentReference: `SHP-${crypto.randomBytes(6).toString('hex')}`,
    trackingNumber: created.trackingNumber,
    pickupAddress: listing.address,
    deliveryAddress: order.deliveryAddress,
    shippingCost: order.shippingCost,
    status: SHIPMENT_STATUS.READY_FOR_PICKUP,
  });

  if (order.status === ORDER_STATUS.PAID) {
    await transitionOrder(order, ORDER_STATUS.PREPARING_SHIPMENT, { actorId: user._id, actorType: 'user' });
  }
  order.shippingStatus = shipment.status;
  await order.save();
  emitDomainEvent('shipment.created', { orderId: String(order._id), buyerId: String(order.buyer), ownerId: String(order.owner) });
  return shipment;
};

const getOrderShipment = async (user, orderId) => {
  const order = await Order.findById(orderId);
  if (!order) throw new APIError('errors.orderNotFound', 404);
  if (![String(order.buyer), String(order.owner)].includes(String(user._id))) {
    throw new APIError('errors.orderForbidden', 403);
  }
  const shipment = await Shipment.findOne({ order: order._id, direction: 'outbound' });
  if (!shipment) throw new APIError('errors.shipmentNotFound', 404);
  return publicShipment(shipment);
};

const trackShipment = async (user, shipmentId) => {
  const shipment = await Shipment.findById(shipmentId);
  if (!shipment) throw new APIError('errors.shipmentNotFound', 404);
  const order = await Order.findById(shipment.order);
  if (![String(order.buyer), String(order.owner)].includes(String(user._id))) {
    throw new APIError('errors.orderForbidden', 403);
  }
  const provider = getShippingProvider();
  const tracking = provider.supports.trackShipment ? await provider.trackShipment(shipment.trackingNumber) : null;
  return { shipment: publicShipment(shipment), tracking };
};

const applyShipmentStatus = async (shipment, status, providerEventId, payload = {}) => {
  if (!(SHIPMENT_TRANSITIONS[shipment.status] || []).includes(status) && shipment.status !== status) {
    throw new APIError('errors.shipmentTransitionNotAllowed', 409);
  }
  if (providerEventId) {
    try {
      await ShippingEvent.create({ shipment: shipment._id, status, providerEventId, payload });
    } catch (err) {
      if (err?.code === 11000) return shipment;
      throw err;
    }
  }
  shipment.status = status;
  if (status === SHIPMENT_STATUS.PICKED_UP) shipment.pickupDate = new Date();
  if (status === SHIPMENT_STATUS.DELIVERED) shipment.deliveryDate = new Date();
  await shipment.save();

  const order = await Order.findById(shipment.order);
  order.shippingStatus = status;
  await order.save();

  if (status === SHIPMENT_STATUS.PICKED_UP && order.status === ORDER_STATUS.PREPARING_SHIPMENT) {
    await transitionOrder(order, ORDER_STATUS.SHIPPED, { actorType: 'system', reason: 'picked_up' });
  }
  if (status === SHIPMENT_STATUS.DELIVERED && [ORDER_STATUS.SHIPPED, ORDER_STATUS.PREPARING_SHIPMENT].includes(order.status)) {
    if (order.status === ORDER_STATUS.PREPARING_SHIPMENT) {
      await transitionOrder(order, ORDER_STATUS.SHIPPED, { actorType: 'system' });
    }
    await transitionOrder(order, ORDER_STATUS.DELIVERED, { actorType: 'system', reason: 'delivered' });
    const policy = await getMarketplacePolicy();
    await transitionOrder(order, ORDER_STATUS.UNDER_INSPECTION, { actorType: 'system', reason: 'inspection_started' });
    await Inspection.findOneAndUpdate(
      { order: order._id },
      {
        $setOnInsert: {
          order: order._id,
          inspectionType: policy.inspection.actor,
          startedAt: new Date(),
          deadline: new Date(Date.now() + Number(policy.inspection.hours) * 60 * 60 * 1000),
        },
      },
      { upsert: true }
    );
    emitDomainEvent('shipment.delivered', { orderId: String(order._id), buyerId: String(order.buyer) });
    emitDomainEvent('inspection.required', { orderId: String(order._id), buyerId: String(order.buyer) });
  }
  return shipment;
};

const handleProviderWebhook = async (providerName, payload) => {
  const shipment = await Shipment.findOne({ trackingNumber: payload.trackingNumber });
  if (!shipment) throw new APIError('errors.shipmentNotFound', 404);
  return applyShipmentStatus(shipment, payload.status, payload.eventId, payload);
};

module.exports = {
  createShipment,
  getOrderShipment,
  trackShipment,
  applyShipmentStatus,
  handleProviderWebhook,
  publicShipment,
};
