const mongoose = require('mongoose');

const PERMISSIONS = Object.freeze({
  DASHBOARD_READ: 'dashboard.read',
  USERS_READ: 'users.read',
  USERS_WRITE: 'users.write',
  LISTINGS_MODERATE: 'listings.moderate',
  ORDERS_READ: 'orders.read',
  ORDERS_INTERVENE: 'orders.intervene',
  FINANCE_READ: 'finance.read',
  FINANCE_WRITE: 'finance.write',
  SHIPPING_READ: 'shipping.read',
  DISPUTES_MANAGE: 'disputes.manage',
  SETTINGS_WRITE: 'settings.write',
  AUDIT_READ: 'audit.read',
  IDENTITY_READ: 'identity.read',
});

const ROLE_PERMISSIONS = Object.freeze({
  super_admin: Object.values(PERMISSIONS),
  operations_admin: [
    PERMISSIONS.DASHBOARD_READ,
    PERMISSIONS.USERS_READ,
    PERMISSIONS.USERS_WRITE,
    PERMISSIONS.LISTINGS_MODERATE,
    PERMISSIONS.ORDERS_READ,
    PERMISSIONS.ORDERS_INTERVENE,
    PERMISSIONS.SHIPPING_READ,
  ],
  finance_admin: [PERMISSIONS.DASHBOARD_READ, PERMISSIONS.FINANCE_READ, PERMISSIONS.FINANCE_WRITE, PERMISSIONS.SETTINGS_WRITE],
  support_admin: [PERMISSIONS.DASHBOARD_READ, PERMISSIONS.USERS_READ, PERMISSIONS.ORDERS_READ, PERMISSIONS.DISPUTES_MANAGE],
  content_moderator: [PERMISSIONS.DASHBOARD_READ, PERMISSIONS.LISTINGS_MODERATE],
});

const adminSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },
    fullName: { type: String, required: true },
    role: { type: String, enum: Object.keys(ROLE_PERMISSIONS), default: 'support_admin' },
    permissions: { type: [String], default: [] },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
    tokenVersion: { type: Number, default: 0 },
  },
  { timestamps: true }
);

adminSchema.methods.comparePassword = function comparePassword(plain) {
  return require('bcrypt').compare(plain, this.password);
};

const AdminAccount = mongoose.models.AdminAccount || mongoose.model('AdminAccount', adminSchema);

module.exports = { AdminAccount, PERMISSIONS, ROLE_PERMISSIONS };
