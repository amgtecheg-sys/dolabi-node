const mongoose = require('mongoose');

const ORDER_STATUS = Object.freeze({
  PENDING_OWNER_APPROVAL: 'pending_owner_approval',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  AWAITING_PAYMENT: 'awaiting_payment',
  PAID: 'paid',
  PREPARING_SHIPMENT: 'preparing_shipment',
  SHIPPED: 'shipped',
  DELIVERED: 'delivered',
  UNDER_INSPECTION: 'under_inspection',
  ACCEPTED: 'accepted',
  RETURN_REQUESTED: 'return_requested',
  RETURNED: 'returned',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  DISPUTED: 'disputed',
  REFUNDED: 'refunded',
});

const PAYMENT_STATUS = Object.freeze({
  PENDING: 'pending',
  PROCESSING: 'processing',
  SUCCEEDED: 'succeeded',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
  REFUNDED: 'refunded',
  PARTIALLY_REFUNDED: 'partially_refunded',
});

const moneyField = { type: mongoose.Schema.Types.Decimal128, required: true };

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    buyer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    listing: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', required: true, index: true },
    orderType: { type: String, enum: ['sale', 'rent'], required: true },
    rentalStartDate: { type: Date, default: null },
    rentalEndDate: { type: Date, default: null },
    deliveryAddress: { type: mongoose.Schema.Types.ObjectId, ref: 'UserAddress', required: true },
    itemPrice: moneyField,
    rentalPrice: { type: mongoose.Schema.Types.Decimal128, default: null },
    depositAmount: moneyField,
    commissionAmount: moneyField,
    shippingCost: moneyField,
    totalAmount: moneyField,
    currency: { type: String, required: true, uppercase: true },
    commissionSnapshot: { type: mongoose.Schema.Types.Mixed, required: true },
    depositSnapshot: { type: mongoose.Schema.Types.Mixed, required: true },
    paymentStatus: { type: String, enum: Object.values(PAYMENT_STATUS), default: PAYMENT_STATUS.PENDING },
    status: { type: String, enum: Object.values(ORDER_STATUS), default: ORDER_STATUS.PENDING_OWNER_APPROVAL, index: true },
    shippingStatus: { type: String, default: 'pending' },
    rejectionReason: { type: String, maxlength: 1000, default: null },
    cancelReason: { type: String, maxlength: 1000, default: null },
    notifiedAt: { type: Date, default: null },
    approvedAt: { type: Date, default: null },
    rejectedAt: { type: Date, default: null },
    paidAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

orderSchema.index({ buyer: 1, createdAt: -1 });
orderSchema.index({ owner: 1, createdAt: -1 });

const orderEventSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    fromStatus: { type: String, default: null },
    toStatus: { type: String, required: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, default: null },
    actorType: { type: String, enum: ['user', 'admin', 'system'], required: true },
    reason: { type: String, maxlength: 1000, default: null },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

const orderDeadlineSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    type: { type: String, required: true },
    startsOn: { type: String, required: true },
    dueAt: { type: Date, required: true, index: true },
    onExpire: { type: String, required: true },
    status: { type: String, enum: ['pending', 'completed', 'expired', 'cancelled'], default: 'pending', index: true },
    expiredAt: { type: Date, default: null },
    processedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

orderDeadlineSchema.index({ order: 1, type: 1 }, { unique: true });

const Order = mongoose.models.Order || mongoose.model('Order', orderSchema);
const OrderEvent = mongoose.models.OrderEvent || mongoose.model('OrderEvent', orderEventSchema);
const OrderDeadline = mongoose.models.OrderDeadline || mongoose.model('OrderDeadline', orderDeadlineSchema);

module.exports = { Order, OrderEvent, OrderDeadline, ORDER_STATUS, PAYMENT_STATUS };
