const requestMeta = require('../../../utils/requestMeta');
const categoryService = require('../services/categoryService');
const { toCategory, toCategoryTree } = require('../services/categorySerializer');

exports.list = async (req, res) => {
  const categories = await categoryService.listPublic(req.validatedQuery || {});
  res.status(200).json({
    status: 'success',
    results: categories.length,
    data: { categories: categories.map((item) => toCategory(item, req.locale)) },
  });
};

exports.tree = async (req, res) => {
  const categories = await categoryService.getPublicTree();
  res.status(200).json({
    status: 'success',
    data: { categories: toCategoryTree(categories, req.locale) },
  });
};

exports.getById = async (req, res) => {
  const category = await categoryService.getPublicById(req.params.id);
  res.status(200).json({
    status: 'success',
    data: { category: toCategory(category, req.locale) },
  });
};

exports.children = async (req, res) => {
  const categories = await categoryService.getPublicChildren(req.params.id);
  res.status(200).json({
    status: 'success',
    results: categories.length,
    data: { categories: categories.map((item) => toCategory(item, req.locale)) },
  });
};

exports.adminList = async (req, res) => {
  const categories = await categoryService.listAdmin();
  res.status(200).json({
    status: 'success',
    results: categories.length,
    data: { categories: categories.map((item) => toCategory(item, req.locale, { admin: true })) },
  });
};

exports.adminCreate = async (req, res) => {
  const category = await categoryService.createCategory(req.body, req.admin, requestMeta(req), req.file);
  res.status(201).json({
    status: 'success',
    message: req.t('messages.categoryCreated'),
    data: { category: toCategory(category, req.locale, { admin: true }) },
  });
};

exports.adminUpdate = async (req, res) => {
  const category = await categoryService.updateCategory(
    req.params.id,
    req.body,
    req.admin,
    requestMeta(req),
    req.file
  );
  res.status(200).json({
    status: 'success',
    message: req.t('messages.categoryUpdated'),
    data: { category: toCategory(category, req.locale, { admin: true }) },
  });
};

exports.adminToggleStatus = async (req, res) => {
  const category = await categoryService.toggleCategoryStatus(
    req.params.id,
    req.body?.isActive,
    req.admin,
    requestMeta(req)
  );
  res.status(200).json({
    status: 'success',
    message: req.t('messages.categoryUpdated'),
    data: { category: toCategory(category, req.locale, { admin: true }) },
  });
};

exports.adminDelete = async (req, res) => {
  const result = await categoryService.deleteCategory(req.params.id, req.admin, requestMeta(req));
  res.status(200).json({
    status: 'success',
    message: req.t(result.deactivated ? 'messages.categoryDeactivated' : 'messages.categoryDeleted'),
    data: {
      category: toCategory(result.category, req.locale, { admin: true }),
      deactivated: result.deactivated,
    },
  });
};
