const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    amount: { type: mongoose.Schema.Types.Decimal128, required: true },
    currency: { type: String, required: true },
    status: {
      type: String,
      enum: ['pending', 'processing', 'succeeded', 'failed', 'cancelled', 'refunded', 'partially_refunded'],
      default: 'pending',
      index: true,
    },
    provider: { type: String, default: 'kashier' },
    providerSessionId: { type: String, default: null, index: true },
    providerOrderId: { type: String, required: true, unique: true },
    transactionReference: { type: String, default: null, index: true },
    sessionUrl: { type: String, default: null },
    idempotencyKey: { type: String, required: true, unique: true },
    failureReason: { type: String, default: null },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const refundSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    payment: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', required: true },
    amount: { type: mongoose.Schema.Types.Decimal128, required: true },
    currency: { type: String, required: true },
    reason: { type: String, required: true, maxlength: 500 },
    status: { type: String, enum: ['pending', 'approved', 'processing', 'succeeded', 'failed', 'rejected'], default: 'pending' },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, default: null },
    approvedBy: { type: String, default: null },
    gatewayReference: { type: String, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const depositSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
    amount: { type: mongoose.Schema.Types.Decimal128, required: true },
    currency: { type: String, required: true },
    status: { type: String, enum: ['pending', 'held', 'released', 'partially_deducted', 'forfeited'], default: 'pending' },
    deductedAmount: { type: mongoose.Schema.Types.Decimal128, default: null },
    decisionReason: { type: String, default: null },
  },
  { timestamps: true }
);

const payoutSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    grossAmount: { type: mongoose.Schema.Types.Decimal128, required: true },
    commissionAmount: { type: mongoose.Schema.Types.Decimal128, required: true },
    netAmount: { type: mongoose.Schema.Types.Decimal128, required: true },
    currency: { type: String, required: true },
    status: { type: String, enum: ['pending', 'available', 'paid', 'on_hold'], default: 'pending', index: true },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const ledgerSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, unique: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    type: { type: String, required: true },
    debit: { type: mongoose.Schema.Types.Decimal128, required: true },
    credit: { type: mongoose.Schema.Types.Decimal128, required: true },
    currency: { type: String, required: true },
    description: { type: String, required: true, maxlength: 500 },
    reversalOf: { type: String, default: null },
  },
  { timestamps: true }
);

const webhookEventSchema = new mongoose.Schema(
  {
    provider: { type: String, required: true },
    eventKey: { type: String, required: true },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    processedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
webhookEventSchema.index({ provider: 1, eventKey: 1 }, { unique: true });

const Payment = mongoose.models.Payment || mongoose.model('Payment', paymentSchema);
const Refund = mongoose.models.Refund || mongoose.model('Refund', refundSchema);
const SecurityDeposit = mongoose.models.SecurityDeposit || mongoose.model('SecurityDeposit', depositSchema);
const OwnerPayout = mongoose.models.OwnerPayout || mongoose.model('OwnerPayout', payoutSchema);
const FinancialLedger = mongoose.models.FinancialLedger || mongoose.model('FinancialLedger', ledgerSchema);
const WebhookEvent = mongoose.models.WebhookEvent || mongoose.model('WebhookEvent', webhookEventSchema);

module.exports = { Payment, Refund, SecurityDeposit, OwnerPayout, FinancialLedger, WebhookEvent };
