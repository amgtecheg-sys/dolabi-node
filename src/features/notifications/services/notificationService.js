const APIError = require('../../../utils/apiError');
const { User } = require('../../auth/models/authModels');
const { sendEmail } = require('../../auth/services/authService');
const { emitDomainEvent, onDomainEvent } = require('../../../shared/events/eventBus');
const { Notification, NotificationPreference, NotificationDeliveryLog } = require('../models/notificationModels');

const OTP_TYPES = new Set(['otp', 'email_verification', 'password_reset', 'email_change']);

const TEMPLATES = {
  'order.created': {
    ar: ['طلب جديد', 'وصلك طلب جديد على أحد إعلاناتك.'],
    en: ['New order', 'You received a new order on one of your listings.'],
  },
  'order.approved': {
    ar: ['تمت الموافقة على الطلب', 'وافق مالك القطعة على طلبك.'],
    en: ['Order approved', 'The owner approved your order.'],
  },
  'order.rejected': {
    ar: ['تم رفض الطلب', 'رفض مالك القطعة الطلب.'],
    en: ['Order rejected', 'The owner rejected the order.'],
  },
  'order.cancelled': {
    ar: ['تم إلغاء الطلب', 'تم إلغاء الطلب.'],
    en: ['Order cancelled', 'The order was cancelled.'],
  },
  'order.completed': {
    ar: ['اكتمل الطلب', 'اكتملت المعاملة.'],
    en: ['Order completed', 'The transaction is complete.'],
  },
  'deadline.reminder': {
    ar: ['تذكير بمهلة', 'اقترب موعد انتهاء مهلة مرتبطة بطلبك.'],
    en: ['Deadline reminder', 'A deadline related to your order is approaching.'],
  },
  'deadline.expired': {
    ar: ['انتهت المهلة', 'انتهت مهلة مرتبطة بطلبك.'],
    en: ['Deadline expired', 'A deadline related to your order has expired.'],
  },
  'payment.succeeded': {
    ar: ['تم الدفع', 'تم تأكيد الدفع بنجاح.'],
    en: ['Payment successful', 'Your payment was confirmed.'],
  },
  'payment.failed': {
    ar: ['فشل الدفع', 'تعذر إتمام عملية الدفع.'],
    en: ['Payment failed', 'The payment could not be completed.'],
  },
  'refund.completed': {
    ar: ['تم الاسترداد', 'تم تأكيد عملية الاسترداد.'],
    en: ['Refund completed', 'The refund was confirmed.'],
  },
  'shipment.created': {
    ar: ['تم إنشاء الشحنة', 'تم إنشاء شحنة لطلبك.'],
    en: ['Shipment created', 'A shipment was created for your order.'],
  },
  'shipment.delivered': {
    ar: ['تم التسليم', 'تم تسليم الشحنة.'],
    en: ['Shipment delivered', 'The shipment was delivered.'],
  },
  'inspection.required': {
    ar: ['المعاينة مطلوبة', 'يمكنك الآن معاينة القطعة.'],
    en: ['Inspection required', 'You can now inspect the item.'],
  },
  'return.requested': {
    ar: ['طلب إرجاع', 'تم إنشاء طلب إرجاع.'],
    en: ['Return requested', 'A return request was created.'],
  },
  'dispute.opened': {
    ar: ['تم فتح نزاع', 'تم فتح نزاع متعلق بأحد طلباتك.'],
    en: ['Dispute opened', 'A dispute was opened on one of your orders.'],
  },
  'dispute.resolved': {
    ar: ['تم حسم النزاع', 'تم تسجيل قرار النزاع.'],
    en: ['Dispute resolved', 'The dispute decision was recorded.'],
  },
  'review.created': {
    ar: ['تقييم جديد', 'وصلك تقييم جديد.'],
    en: ['New review', 'You received a new review.'],
  },
};

const getPreferences = async (userId) => {
  const existing = await NotificationPreference.findOne({ user: userId });
  if (existing) return existing;
  return NotificationPreference.create({ user: userId });
};

const sendSms = async () => {
  if (!process.env.SMS_PROVIDER) throw new Error('SMS provider is not configured');
};

const sendWhatsApp = async () => {
  if (!process.env.WHATSAPP_PROVIDER) throw new Error('WhatsApp provider is not configured');
};

const notifyUser = async ({ userId, type, data = {}, locale = 'ar', idempotencyKey }) => {
  if (OTP_TYPES.has(type)) {
    throw new APIError('errors.otpChannelForbidden', 400);
  }

  const copy = TEMPLATES[type]?.[locale === 'en' ? 'en' : 'ar'] || TEMPLATES[type]?.ar || [type, type];
  const key = idempotencyKey || `${type}:${userId}:${data.orderId || data.listingId || Date.now()}`;

  let notification;
  try {
    notification = await Notification.create({
      user: userId,
      title: copy[0],
      body: copy[1],
      type,
      data,
      channel: 'in_app',
      sentStatus: 'queued',
      idempotencyKey: key,
    });
  } catch (err) {
    if (err?.code === 11000) return Notification.findOne({ idempotencyKey: key });
    throw err;
  }

  const prefs = await getPreferences(userId);
  const user = await User.findById(userId);

  try {
    if (prefs.email && user?.email) {
      await sendEmail({
        to: user.email,
        template: 'marketplace_notice',
        locale,
        userId,
        variables: { title: copy[0], body: copy[1], name: user.fullName },
      }).catch(() => null);
    }
    if (prefs.sms) await sendSms();
    if (prefs.whatsapp) await sendWhatsApp();
    notification.sentStatus = 'sent';
    notification.sentAt = new Date();
    await notification.save();
    await NotificationDeliveryLog.create({
      notification: notification._id,
      channel: 'in_app',
      status: 'sent',
      attempts: 1,
    });
  } catch (err) {
    notification.sentStatus = 'failed';
    await notification.save();
    await NotificationDeliveryLog.create({
      notification: notification._id,
      channel: 'in_app',
      status: 'failed',
      attempts: 1,
      lastError: String(err.message || 'Notification failed').slice(0, 500),
    });
  }

  return notification;
};

const listNotifications = async (user, query = {}) => {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const filter = { user: user._id };
  const [items, total] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Notification.countDocuments(filter),
  ]);
  return {
    items: items.map((item) => ({
      id: String(item._id),
      title: item.title,
      body: item.body,
      type: item.type,
      data: item.data,
      isRead: item.isRead,
      sentStatus: item.sentStatus,
      createdAt: item.createdAt,
    })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  };
};

const unreadCount = async (user) => Notification.countDocuments({ user: user._id, isRead: false });

const markRead = async (user, id) => {
  const notification = await Notification.findOne({ _id: id, user: user._id });
  if (!notification) throw new APIError('errors.notificationNotFound', 404);
  notification.isRead = true;
  notification.readAt = new Date();
  await notification.save();
  return notification;
};

const markAllRead = async (user) => {
  await Notification.updateMany({ user: user._id, isRead: false }, { $set: { isRead: true, readAt: new Date() } });
};

const removeNotification = async (user, id) => {
  const deleted = await Notification.findOneAndDelete({ _id: id, user: user._id });
  if (!deleted) throw new APIError('errors.notificationNotFound', 404);
};

const clearNotifications = async (user) => {
  await Notification.deleteMany({ user: user._id });
};

const updatePreferences = async (user, payload) => {
  const prefs = await getPreferences(user._id);
  ['email', 'sms', 'whatsapp', 'push', 'inApp'].forEach((key) => {
    if (payload[key] !== undefined) prefs[key] = payload[key];
  });
  await prefs.save();
  return prefs;
};

const registerNotificationListeners = () => {
  if (registerNotificationListeners.registered) return;
  registerNotificationListeners.registered = true;

  onDomainEvent('*', async (event) => {
    const map = {
      'order.created': { userId: event.payload.ownerId, type: 'order.created' },
      'order.approved': { userId: event.payload.buyerId, type: 'order.approved' },
      'order.rejected': { userId: event.payload.buyerId, type: 'order.rejected' },
      'order.cancelled': { userId: event.payload.buyerId, type: 'order.cancelled' },
      'order.completed': { userId: event.payload.buyerId, type: 'order.completed' },
      'payment.succeeded': { userId: event.payload.buyerId, type: 'payment.succeeded' },
      'payment.failed': { userId: event.payload.buyerId, type: 'payment.failed' },
      'refund.completed': { userId: event.payload.buyerId, type: 'refund.completed' },
      'shipment.created': { userId: event.payload.buyerId, type: 'shipment.created' },
      'shipment.delivered': { userId: event.payload.buyerId, type: 'shipment.delivered' },
      'inspection.required': { userId: event.payload.buyerId, type: 'inspection.required' },
      'return.requested': { userId: event.payload.ownerId, type: 'return.requested' },
      'dispute.opened': { userId: event.payload.againstUserId, type: 'dispute.opened' },
      'dispute.resolved': { userId: event.payload.openedBy, type: 'dispute.resolved' },
      'review.created': { userId: event.payload.reviewedUserId, type: 'review.created' },
    };
    const target = map[event.type];
    if (!target?.userId) return;
    try {
      await notifyUser({
        userId: target.userId,
        type: target.type,
        data: event.payload,
        idempotencyKey: `${event.type}:${event.payload.orderId || event.payload.disputeId || event.payload.reviewId}:${target.userId}`,
      });
    } catch (_err) {
      // Notification failure must not roll back the originating business action.
    }
  });
};

module.exports = {
  notifyUser,
  listNotifications,
  unreadCount,
  markRead,
  markAllRead,
  removeNotification,
  clearNotifications,
  getPreferences,
  updatePreferences,
  registerNotificationListeners,
  OTP_TYPES,
  sendSms,
  sendWhatsApp,
};
