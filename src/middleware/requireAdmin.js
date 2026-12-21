const jwt = require('jsonwebtoken');
const APIError = require('../utils/apiError');
const { getBearerToken } = require('../features/auth/middleware/authMiddleware');
const { getJwtSecret } = require('../features/auth/models/authModels');

const requireAdmin = async (req, _res, next) => {
  const token = getBearerToken(req);
  if (!token) return next(new APIError('errors.tokenRequired', 401));

  try {
    const decoded = jwt.verify(token, getJwtSecret());

    if (decoded.adminId) {
      const { AdminAccount } = require('../features/admin/models/adminModels');
      const admin = await AdminAccount.findById(decoded.adminId);
      if (!admin || admin.status !== 'active' || admin.tokenVersion !== decoded.tv) {
        return next(new APIError('errors.invalidToken', 401));
      }
      req.admin = {
        uid: String(admin._id),
        id: String(admin._id),
        email: admin.email,
        role: admin.role,
      };
      return next();
    }

    if (decoded.type === 'access' || !decoded.uid) {
      return next(new APIError('errors.unauthorized', 403));
    }
    req.admin = { uid: decoded.uid, email: decoded.email || null };
    return next();
  } catch (err) {
    const key = err.name === 'TokenExpiredError' ? 'errors.tokenExpired' : 'errors.invalidToken';
    return next(new APIError(key, 401));
  }
};

module.exports = requireAdmin;
