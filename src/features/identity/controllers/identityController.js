const requestMeta = require('../../../utils/requestMeta');
const identityService = require('../services/identityService');

exports.submit = async (req, res) => {
  const data = await identityService.submit(req.user, req.body, requestMeta(req));
  res.status(201).json({ status: 'success', data });
};

exports.status = async (req, res) => {
  const data = await identityService.getStatus(req.user);
  res.status(200).json({ status: 'success', data });
};

exports.webhook = async (req, res) => {
  const data = await identityService.handleWebhook(req);
  res.status(200).json({ status: 'success', data });
};
