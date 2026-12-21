const APIError = require('../../src/utils/apiError');
const APIFeatures = require('../../src/utils/apiFeatures');

const paginate = async (Model, query = {}) => {
    const features = new APIFeatures(Model.find(), query).filter().sort().limitFields().paginate();
    const docs = await features.query;
    const total = await Model.countDocuments(features.query.getFilter());
    return { docs, total, pagination: features.paginationMeta };
};

const findByIdOrFail = async (Model, id, notFoundKey) => {
    const doc = await Model.findById(id);
    if (!doc) throw new APIError(notFoundKey, 404, { id });
    return doc;
};

const updateByIdOrFail = async (Model, id, data, notFoundKey) => {
    const doc = await Model.findByIdAndUpdate(id, data, { new: true, runValidators: true });
    if (!doc) throw new APIError(notFoundKey, 404, { id });
    return doc;
};

const deleteByIdOrFail = async (Model, id, notFoundKey) => {
    const doc = await Model.findByIdAndDelete(id);
    if (!doc) throw new APIError(notFoundKey, 404, { id });
    return doc;
};

const setBoolean = async (Model, id, field, value, notFoundKey) => {
    if (typeof value !== 'boolean') {
        const key = field === 'isActive' ? 'errors.invalidBooleanIsActive' : 'errors.invalidBoolean';
        throw new APIError(key, 400);
    }
    return updateByIdOrFail(Model, id, { [field]: value }, notFoundKey);
};

const reorder = async (Model, orderedIds, filter = {}) => {
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
        throw new APIError('errors.orderedIdsRequired', 400);
    }

    await Model.bulkWrite(
        orderedIds.map((id, index) => ({
            updateOne: { filter: { _id: id, ...filter }, update: { $set: { order: index } } },
        }))
    );
    return Model.find(filter).sort({ order: 1 });
};

const statusMessage = (req, messageKey, isActive) =>
    req.t(messageKey, { status: req.t(isActive ? 'common.active' : 'common.inactive') });

module.exports = {
    paginate,
    findByIdOrFail,
    updateByIdOrFail,
    deleteByIdOrFail,
    setBoolean,
    reorder,
    statusMessage,
};
