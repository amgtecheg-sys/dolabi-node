const requestMeta = require('../../../utils/requestMeta');
const attributeService = require('../services/attributeService');
const { toAttribute, toCategoryAttribute } = require('../services/attributeSerializer');

exports.listForCategory = async (req, res) => {
  const bindings = await attributeService.getBindingsForCategory(req.params.categoryId, { publicOnly: true });
  res.status(200).json({
    status: 'success',
    results: bindings.length,
    data: { attributes: bindings.map((item) => toCategoryAttribute(item, req.locale)) },
  });
};

exports.adminList = async (req, res) => {
  const attributes = await attributeService.listAttributes({ includeInactive: true });
  res.status(200).json({
    status: 'success',
    results: attributes.length,
    data: { attributes: attributes.map((item) => toAttribute(item, req.locale, { admin: true })) },
  });
};

exports.adminCreate = async (req, res) => {
  const attribute = await attributeService.createAttribute(req.body, req.admin, requestMeta(req));
  res.status(201).json({
    status: 'success',
    message: req.t('messages.attributeCreated'),
    data: { attribute: toAttribute(attribute, req.locale, { admin: true }) },
  });
};

exports.adminUpdate = async (req, res) => {
  const attribute = await attributeService.updateAttribute(req.params.id, req.body, req.admin, requestMeta(req));
  res.status(200).json({
    status: 'success',
    message: req.t('messages.attributeUpdated'),
    data: { attribute: toAttribute(attribute, req.locale, { admin: true }) },
  });
};

exports.adminDeactivate = async (req, res) => {
  const attribute = await attributeService.deactivateAttribute(req.params.id, req.admin, requestMeta(req));
  res.status(200).json({
    status: 'success',
    message: req.t('messages.attributeDeactivated'),
    data: { attribute: toAttribute(attribute, req.locale, { admin: true }) },
  });
};

exports.adminBind = async (req, res) => {
  const binding = await attributeService.bindToCategory(req.params.categoryId, req.body, req.admin, requestMeta(req));
  res.status(200).json({
    status: 'success',
    message: req.t('messages.categoryAttributeBound'),
    data: { binding: toCategoryAttribute(binding, req.locale, { admin: true }) },
  });
};

exports.adminUpdateBinding = async (req, res) => {
  const binding = await attributeService.updateCategoryBinding(
    req.params.categoryId,
    req.params.attributeId,
    req.body,
    req.admin,
    requestMeta(req)
  );
  res.status(200).json({
    status: 'success',
    data: { binding: toCategoryAttribute(binding, req.locale, { admin: true }) },
  });
};

exports.adminUnbind = async (req, res) => {
  await attributeService.unbindFromCategory(
    req.params.categoryId,
    req.params.attributeId,
    req.admin,
    requestMeta(req)
  );
  res.status(200).json({ status: 'success', message: req.t('messages.categoryAttributeUnbound') });
};

exports.adminListCategory = async (req, res) => {
  const bindings = await attributeService.getBindingsForCategory(req.params.categoryId, { publicOnly: false });
  res.status(200).json({
    status: 'success',
    results: bindings.length,
    data: { attributes: bindings.map((item) => toCategoryAttribute(item, req.locale, { admin: true })) },
  });
};
