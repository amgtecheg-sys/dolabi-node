const APIError = require('../../../utils/apiError');
const generateToken = require('../../../utils/generateToken');
const { getBearerToken } = require('../middleware/authMiddleware');

const getFirebaseAuth = () => {
    const admin = require('../../../../admin/config/firebase');
    return admin.auth();
};

const FIREBASE_ERRORS = {
    'auth/id-token-expired': ['errors.firebaseTokenExpired', 401],
    'auth/id-token-revoked': ['errors.firebaseTokenRevoked', 401],
    'auth/user-disabled': ['errors.userDisabled', 403],
};

const verifyFirebaseToken = async (token) => {
    try {
        return await getFirebaseAuth().verifyIdToken(token);
    } catch (err) {
        if (!err.code?.startsWith('auth/')) throw err;
        const [key, status] = FIREBASE_ERRORS[err.code] || ['errors.invalidFirebaseToken', 401];
        throw new APIError(key, status);
    }
};

const requestMeta = require('../../../utils/requestMeta');
const authService = require('../services/authService');
const { User } = require('../models/authModels');

exports.register = async (req, res) => {
    const result = await authService.register(req.body, requestMeta(req));
    res.status(201).json({
        status: 'success',
        message: req.t(result.emailSent ? 'messages.registered' : 'messages.registeredEmailFailed'),
        data: result,
    });
};

exports.verifyEmail = async (req, res) => {
    const result = await authService.verifyEmail(req.body, requestMeta(req));
    res.status(200).json({ status: 'success', message: req.t('messages.emailVerified'), data: result });
};

exports.resendOtp = async (req, res) => {
    await authService.resendOtp(req.body.email, requestMeta(req).locale);
    res.status(200).json({ status: 'success', message: req.t('messages.otpSent') });
};

exports.login = async (req, res) => {
    const result = await authService.login(req.body, requestMeta(req));
    res.status(200).json({ status: 'success', message: req.t('messages.loginSuccess'), data: result });
};

exports.refresh = async (req, res) => {
    const result = await authService.rotateSession(req.body.refreshToken, requestMeta(req));
    res.status(200).json({
        status: 'success',
        data: { accessToken: result.accessToken, refreshToken: result.refreshToken },
    });
};

exports.logout = async (req, res) => {
    await authService.revokeSessionById(req.authSession._id);
    await authService.recordAudit(requestMeta(req), {
        actorId: req.user._id,
        action: 'user.logout',
        targetType: 'session',
        targetId: req.authSession._id,
    });
    res.status(200).json({ status: 'success', message: req.t('messages.loggedOut') });
};

exports.logoutAll = async (req, res) => {
    const meta = requestMeta(req);
    await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
    await authService.revokeAllForUser(req.user._id);
    await authService.sendEmail({
        to: req.user.email,
        template: 'security_sessions_revoked',
        locale: meta.locale,
        userId: req.user._id,
        variables: { name: req.user.fullName },
    }).catch(() => {});
    await authService.recordAudit(meta, {
        actorId: req.user._id,
        action: 'user.logout_all',
        targetType: 'user',
        targetId: req.user._id,
    });
    res.status(200).json({ status: 'success', message: req.t('messages.loggedOutEverywhere') });
};

exports.forgotPassword = async (req, res) => {
    await authService.forgotPassword(req.body.email, requestMeta(req));
    res.status(200).json({ status: 'success', message: req.t('messages.passwordResetRequested') });
};

exports.resetPassword = async (req, res) => {
    await authService.resetPassword(req.body, requestMeta(req));
    res.status(200).json({ status: 'success', message: req.t('messages.passwordResetSuccess') });
};

exports.changePassword = async (req, res) => {
    await authService.changePassword(req.user._id, req.body, requestMeta(req));
    res.status(200).json({ status: 'success', message: req.t('messages.passwordChanged') });
};

exports.googleLogin = async (req, res) => {
    const firebaseIdToken = req.body?.firebaseIdToken || getBearerToken(req);
    if (!firebaseIdToken) throw new APIError('errors.tokenRequired', 401);

    const { uid, email, name, picture } = await verifyFirebaseToken(firebaseIdToken);

    res.status(200).json({
        status: 'success',
        message: req.t('messages.loginSuccess'),
        token: generateToken({ uid, email }),
        data: { uid, email, name, picture },
    });
};
