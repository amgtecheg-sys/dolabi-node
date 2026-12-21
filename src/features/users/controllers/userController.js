const requestMeta = require('../../../utils/requestMeta');
const { toProfile } = require('../../auth/services/authService');
const accountService = require('../services/accountService');

exports.getMe = async (req, res) => {
  res.status(200).json({ status: 'success', data: { user: toProfile(req.user) } });
};

exports.updateMe = async (req, res) => {
  const user = await accountService.updateProfile(req.user, req.body, requestMeta(req));
  res.status(200).json({
    status: 'success',
    message: req.t('messages.profileUpdated'),
    data: { user },
  });
};

exports.changeEmail = async (req, res) => {
  const user = await accountService.requestEmailChange(req.user, req.body.newEmail, requestMeta(req));
  res.status(200).json({
    status: 'success',
    message: req.t('messages.emailChangeStarted'),
    data: { user },
  });
};

exports.confirmEmailChange = async (req, res) => {
  const user = await accountService.confirmEmailChange(req.user, req.body.code, requestMeta(req));
  res.status(200).json({
    status: 'success',
    message: req.t('messages.emailChanged'),
    data: { user },
  });
};

exports.closeAccount = async (req, res) => {
  const user = await accountService.closeAccount(req.user, req.body, requestMeta(req));
  res.status(200).json({
    status: 'success',
    message: req.t('messages.accountClosed'),
    data: { user },
  });
};
