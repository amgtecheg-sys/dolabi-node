const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const APIError = require('../../../utils/apiError');
const { getJwtSecret, User, RefreshSession, ACCOUNT_STATUS } = require('../models/authModels');

const getBearerToken = (req) => {
    const [scheme, token] = (req.headers.authorization || '').split(' ');
    return scheme === 'Bearer' ? token : null;
};

const requireAuth = async (req, _res, next) => {
    const token = getBearerToken(req);
    if (!token) return next(new APIError('errors.tokenRequired', 401));

    let decoded;
    try {
        decoded = jwt.verify(token, getJwtSecret());
    } catch (err) {
        const key = err.name === 'TokenExpiredError' ? 'errors.tokenExpired' : 'errors.invalidToken';
        return next(new APIError(key, 401));
    }

    if (decoded.type !== 'access' || !decoded.sub || !decoded.sid) {
        return next(new APIError('errors.invalidToken', 401));
    }

    try {
        const session = await RefreshSession.findById(decoded.sid);
        if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
            return next(new APIError('errors.invalidToken', 401));
        }
        if (String(session.user) !== decoded.sub) return next(new APIError('errors.invalidToken', 401));

        const user = await User.findById(decoded.sub);
        if (!user || user.tokenVersion !== decoded.tv) return next(new APIError('errors.invalidToken', 401));
        if (user.accountStatus === ACCOUNT_STATUS.SUSPENDED) return next(new APIError('errors.accountSuspended', 403));
        if (user.accountStatus === ACCOUNT_STATUS.CLOSED) return next(new APIError('errors.accountClosed', 403));
        if (user.accountStatus !== ACCOUNT_STATUS.ACTIVE) return next(new APIError('errors.accountNotActive', 403));

        req.user = user;
        req.authSession = session;
        return next();
    } catch (err) {
        return next(err);
    }
};

const requireVerifiedEmail = (req, _res, next) => {
    if (!req.user?.emailVerified) return next(new APIError('errors.emailNotVerified', 403));
    return next();
};

const authRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test',
    handler: (_req, _res, next) => next(new APIError('errors.tooManyRequests', 429)),
});

module.exports = {
    getBearerToken,
    requireAuth,
    requireVerifiedEmail,
    authRateLimiter,
};
