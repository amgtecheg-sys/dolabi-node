const mongoose = require('mongoose');
const { Order, OrderDeadline, ORDER_STATUS } = require('../../features/orders/models/orderModels');
const { cancelOrder, transitionOrder } = require('../../features/orders/services/orderService');
const listingAvailabilityService = require('../../features/listings/services/listingAvailabilityService');
const availabilityService = require('../../features/availability/services/availabilityService');
const { emitDomainEvent } = require('../events/eventBus');

const processExpiredDeadlines = async () => {
  const due = await OrderDeadline.find({ status: 'pending', dueAt: { $lte: new Date() } }).limit(50);
  for (const deadline of due) {
    const claimed = await OrderDeadline.findOneAndUpdate(
      { _id: deadline._id, status: 'pending' },
      { $set: { status: 'expired', expiredAt: new Date(), processedAt: new Date() } },
      { returnDocument: 'after' }
    );
    if (!claimed) continue;

    const order = await Order.findById(deadline.order);
    if (!order) continue;

    if (deadline.onExpire === 'cancel_order' && ![ORDER_STATUS.CANCELLED, ORDER_STATUS.REJECTED, ORDER_STATUS.COMPLETED].includes(order.status)) {
      try {
        if (order.status === ORDER_STATUS.PENDING_OWNER_APPROVAL) {
          await transitionOrder(order, ORDER_STATUS.CANCELLED, { actorType: 'system', reason: 'deadline_expired' });
        } else if ([ORDER_STATUS.APPROVED, ORDER_STATUS.AWAITING_PAYMENT].includes(order.status)) {
          await transitionOrder(order, ORDER_STATUS.CANCELLED, { actorType: 'system', reason: 'deadline_expired' });
        }
        if (order.orderType === 'sale') {
          try {
            await listingAvailabilityService.releaseReservation(order.listing, order._id);
          } catch (_err) {}
        } else {
          await availabilityService.releasePeriod(order._id);
        }
        emitDomainEvent('order.cancelled', { orderId: String(order._id), buyerId: String(order.buyer) });
      } catch (_err) {
        // Idempotent expiry: a concurrent transition already closed the order.
      }
    }
  }
};

const startDeadlineWorker = () => {
  const timer = setInterval(() => {
    if (mongoose.connection.readyState !== 1) return;
    processExpiredDeadlines().catch((err) => {
      console.error('Deadline worker failed:', err.message);
    });
  }, 30 * 1000);
  timer.unref();
  return timer;
};

module.exports = { processExpiredDeadlines, startDeadlineWorker };
