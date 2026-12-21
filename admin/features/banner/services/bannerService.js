const Banner = require('../../../../src/features/banner/models/bannerModel');
const Category = require('../../../../src/features/category/models/categoryModel');
const APIError = require('../../../../src/utils/apiError');
const crud = require('../../../utils/crud');

const NOT_FOUND = 'errors.bannerNotFound';
const CATEGORY_FIELDS = 'nameEn nameAr slug type image';

const withCategory = (doc) => doc.populate('category', CATEGORY_FIELDS);

const validateScheduleDates = (startDate, endDate) => {
    if (startDate && endDate && new Date(endDate) <= new Date(startDate)) {
        throw new APIError('errors.endDateAfterStartDate', 400);
    }
};

const resolveCategory = async (data) => {
    if (data.category === undefined) return;
    if (!data.category || data.category === 'null') {
        data.category = null;
        return;
    }
    if (!(await Category.exists({ _id: data.category }))) {
        throw new APIError('errors.categoryNotFound', 404, { id: data.category });
    }
};

const createBanner = async (data) => {
    validateScheduleDates(data.startDate, data.endDate);
    await resolveCategory(data);
    return withCategory(await Banner.create(data));
};

const getAllBanners = (query = {}) => {
    const filter = {};
    if (query.position) filter.position = query.position;
    if (query.type) filter.type = query.type;
    if (query.category) filter.category = query.category === 'none' ? null : query.category;
    if (query.isActive !== undefined) filter.isActive = String(query.isActive) === 'true';

    return Banner.find(filter).sort({ position: 1, order: 1 }).populate('category', CATEGORY_FIELDS);
};

const getBannerById = async (id) => withCategory(await crud.findByIdOrFail(Banner, id, NOT_FOUND));

const updateBanner = async (id, data) => {
    validateScheduleDates(data.startDate, data.endDate);
    await resolveCategory(data);
    return withCategory(await crud.updateByIdOrFail(Banner, id, data, NOT_FOUND));
};

const deleteBanner = (id) => crud.deleteByIdOrFail(Banner, id, NOT_FOUND);

const changeBannerStatus = (id, isActive) =>
    crud.setBoolean(Banner, id, 'isActive', isActive, NOT_FOUND);

const reorderBanners = ({ position, category, orderedIds }) => {
    if (!position && !category) throw new APIError('errors.positionOrCategoryRequired', 400);

    const filter = {};
    if (position) filter.position = position;
    if (category) filter.category = category;
    return crud.reorder(Banner, orderedIds, filter);
};

const scheduleBanner = (id, { startDate, endDate }) => {
    if (!startDate && !endDate) throw new APIError('errors.scheduleDateRequired', 400);
    validateScheduleDates(startDate, endDate);

    const schedule = {};
    if (startDate) schedule.startDate = new Date(startDate);
    if (endDate) schedule.endDate = new Date(endDate);

    return crud.updateByIdOrFail(Banner, id, { $set: schedule }, NOT_FOUND);
};

const unlinkCategory = (categoryId) =>
    Banner.updateMany({ category: categoryId }, { $set: { category: null } });

module.exports = {
    createBanner,
    getAllBanners,
    getBannerById,
    updateBanner,
    deleteBanner,
    changeBannerStatus,
    reorderBanners,
    scheduleBanner,
    unlinkCategory,
};
