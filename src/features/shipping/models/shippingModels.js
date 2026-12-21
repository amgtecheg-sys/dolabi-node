const mongoose = require('mongoose');

const SHIPMENT_STATUS = Object.freeze({
  PENDING: 'pending',
  READY_FOR_PICKUP: 'ready_for_pickup',
  PICKED_UP: 'picked_up',
  IN_TRANSIT: 'in_transit',
  OUT_FOR_DELIVERY: 'out_for_delivery',
  DELIVERED: 'delivered',
  FAILED: 'failed',
  RETURNED: 'returned',
  CANCELLED: 'cancelled',
});

const shipmentSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    provider: { type: String, required: true },
    shipmentReference: { type: String, required: true, unique: true },
    trackingNumber: { type: String, default: null, index: true },
    pickupAddress: { type: mongoose.Schema.Types.ObjectId, ref: 'UserAddress', required: true },
    deliveryAddress: { type: mongoose.Schema.Types.ObjectId, ref: 'UserAddress', required: true },
    shippingCost: { type: mongoose.Schema.Types.Decimal128, required: true },
    status: { type: String, enum: Object.values(SHIPMENT_STATUS), default: SHIPMENT_STATUS.PENDING },
    direction: { type: String, enum: ['outbound', 'return'], default: 'outbound' },
    pickupDate: { type: Date, default: null },
    deliveryDate: { type: Date, default: null },
  },
  { timestamps: true }
);

const shippingEventSchema = new mongoose.Schema(
  {
    shipment: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', required: true, index: true },
    status: { type: String, required: true },
    providerEventId: { type: String, default: null },
    payload: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);
shippingEventSchema.index({ shipment: 1, providerEventId: 1 }, { unique: true, partialFilterExpression: { providerEventId: { $type: 'string' } } });

const inspectionSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
    inspectionType: { type: String, default: 'recipient' },
    startedAt: { type: Date, default: Date.now },
    deadline: { type: Date, required: true },
    result: { type: String, enum: ['pending', 'accepted', 'rejected'], default: 'pending' },
    notes: { type: String, maxlength: 2000, default: null },
    status: { type: String, enum: ['open', 'closed'], default: 'open' },
    evidence: [{ type: mongoose.Schema.Types.ObjectId, ref: 'InspectionEvidence' }],
  },
  { timestamps: true }
);

const inspectionEvidenceSchema = new mongoose.Schema(
  {
    inspection: { type: mongoose.Schema.Types.ObjectId, ref: 'Inspection', required: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    storageKey: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
  },
  { timestamps: true }
);

const returnSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, required: true, maxlength: 1000 },
    status: { type: String, enum: ['requested', 'approved', 'rejected', 'in_transit', 'received', 'closed'], default: 'requested' },
    shipment: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', default: null },
  },
  { timestamps: true }
);

const Shipment = mongoose.models.Shipment || mongoose.model('Shipment', shipmentSchema);
const ShippingEvent = mongoose.models.ShippingEvent || mongoose.model('ShippingEvent', shippingEventSchema);
const Inspection = mongoose.models.Inspection || mongoose.model('Inspection', inspectionSchema);
const InspectionEvidence =
  mongoose.models.InspectionEvidence || mongoose.model('InspectionEvidence', inspectionEvidenceSchema);
const ReturnRequest = mongoose.models.ReturnRequest || mongoose.model('ReturnRequest', returnSchema);

module.exports = {
  Shipment,
  ShippingEvent,
  Inspection,
  InspectionEvidence,
  ReturnRequest,
  SHIPMENT_STATUS,
};
