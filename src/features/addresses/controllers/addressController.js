const requestMeta = require('../../../utils/requestMeta');
const addressService = require('../services/addressService');
const { toAddress } = require('../services/addressSerializer');

exports.list = async (req, res) => {
  const addresses = await addressService.listAddresses(req.user._id);
  res.status(200).json({
    status: 'success',
    results: addresses.length,
    data: { addresses: addresses.map(toAddress) },
  });
};

exports.create = async (req, res) => {
  const address = await addressService.createAddress(req.user, req.body, requestMeta(req));
  res.status(201).json({
    status: 'success',
    message: req.t('messages.addressCreated'),
    data: { address: toAddress(address) },
  });
};

exports.update = async (req, res) => {
  const address = await addressService.updateAddress(req.user, req.params.id, req.body, requestMeta(req));
  res.status(200).json({
    status: 'success',
    message: req.t('messages.addressUpdated'),
    data: { address: toAddress(address) },
  });
};

exports.remove = async (req, res) => {
  await addressService.deleteAddress(req.user, req.params.id, requestMeta(req));
  res.status(200).json({ status: 'success', message: req.t('messages.addressDeleted') });
};
