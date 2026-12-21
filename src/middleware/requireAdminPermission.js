const jwt = require('jsonwebtoken');
const APIError = require('../utils/apiError');
const { getBearerToken } = require('../features/auth/middleware/authMiddleware');
const { getJwtSecret } = require('../features/auth/models/authModels');
const { AdminAccount, ROLE_PERMISSIONS } = require('../features/admin/models/adminModels');

const resolveAdmin = async (req) => {
  const token = getBearerToken(req);
  if (!token) throw new APIError('errors.tokenRequired', 401);
  const decoded = jwt.verify(token, getJwtSecret());

  if (decoded.adminId) {
    const admin = await AdminAccount.findById(decoded.adminId);
    if (!admin || admin.status !== 'active' || admin.tokenVersion !== decoded.tv) {
      throw new APIError('errors.invalidToken', 401);
    }
    return {
      id: String(admin._id),
      email: admin.email,
      role: admin.role,
      permissions: admin.permissions.length ? admin.permissions : ROLE_PERMISSIONS[admin.role] || [],
    };
  }

  if (decoded.uid && decoded.type !== 'access') {
    return {
      id: decoded.uid,
      email: decoded.email || null,
      role: 'super_admin',
      permissions: ROLE_PERMISSIONS.super_admin,
      uid: decoded.uid,
    };
  }

  throw new APIError('errors.unauthorized', 403);
};

const requireAdminAuth = async (req, _res, next) => {
  try {
    req.admin = await resolveAdmin(req);
    req.admin.uid = req.admin.uid || req.admin.id;
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') return next(new APIError('errors.tokenExpired', 401));
    if (err.name === 'JsonWebTokenError') return next(new APIError('errors.invalidToken', 401));
    return next(err);
  }
};

const requirePermission = (permission) => async (req, _res, next) => {
  try {
    if (!req.admin) req.admin = await resolveAdmin(req);
    if (!req.admin.permissions.includes(permission) && req.admin.role !== 'super_admin') {
      return next(new APIError('errors.unauthorized', 403));
    }
    req.admin.uid = req.admin.uid || req.admin.id;
    return next();
  } catch (err) {
    return next(err);
  }
};

module.exports = { requireAdminAuth, requirePermission };
