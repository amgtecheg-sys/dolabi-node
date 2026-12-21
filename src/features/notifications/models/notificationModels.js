const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, maxlength: 160 },
    body: { type: String, required: true, maxlength: 1000 },
    type: { type: String, required: true, index: true },
    data: { type: mongoose.Schema.Types.Mixed, default: {} },
    channel: { type: String, enum: ['in_app', 'email', 'sms', 'whatsapp', 'push'], default: 'in_app' },
    isRead: { type: Boolean, default: false, index: true },
    sentStatus: { type: String, enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued' },
    idempotencyKey: { type: String, required: true },
    readAt: { type: Date, default: null },
    sentAt: { type: Date, default: null },
  },
  { timestamps: true }
);

notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ idempotencyKey: 1 }, { unique: true });

const preferenceSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    email: { type: Boolean, default: true },
    sms: { type: Boolean, default: false },
    whatsapp: { type: Boolean, default: false },
    push: { type: Boolean, default: false },
    inApp: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const deliveryLogSchema = new mongoose.Schema(
  {
    notification: { type: mongoose.Schema.Types.ObjectId, ref: 'Notification', required: true, index: true },
    channel: { type: String, required: true },
    status: { type: String, enum: ['queued', 'sent', 'failed', 'skipped'], required: true },
    attempts: { type: Number, default: 0 },
    lastError: { type: String, maxlength: 500, default: null },
  },
  { timestamps: true }
);

const Notification = mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
const NotificationPreference =
  mongoose.models.NotificationPreference || mongoose.model('NotificationPreference', preferenceSchema);
const NotificationDeliveryLog =
  mongoose.models.NotificationDeliveryLog || mongoose.model('NotificationDeliveryLog', deliveryLogSchema);

module.exports = { Notification, NotificationPreference, NotificationDeliveryLog };
