const mongoose = require('mongoose');
const Banner = require('../models/bannerModel');
const Category = require('../../category/models/categoryModel');

const resolveCategoryId = async (category) => {
    if (mongoose.isObjectIdOrHexString(category)) return category;
    const found = await Category.findOne({ slug: String(category).toLowerCase() }).select('_id');
    return found?._id ?? null;
};

const getActiveBanners = async (query = {}) => {
    const now = new Date();
    const filter = {
        isActive: true,
        $and: [
            { $or: [{ startDate: { $exists: false } }, { startDate: { $lte: now } }] },
            { $or: [{ endDate: { $exists: false } }, { endDate: { $gte: now } }] },
        ],
    };

    if (query.position) filter.position = query.position;
    if (query.type) filter.type = query.type;
    if (query.category) {
        filter.category = await resolveCategoryId(query.category);
        if (!filter.category) return [];
    }

    return Banner.find(filter).sort({ order: 1 }).select('-__v -createdAt -updatedAt');
};

module.exports = { getActiveBanners };
