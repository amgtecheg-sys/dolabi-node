const Joi = require('joi');
const { objectId } = require('../../../utils/mongoId');
const { LISTING_TYPE, CONDITION, LISTING_STATUS } = require('../models/listingModel');

const listingBody = (t, { partial = false } = {}) => {
  const required = (schema) => (partial ? schema.optional() : schema.required());

  return Joi.object({
    physicalItemKey: required(Joi.string().trim().min(2).max(80)),
    categoryId: required(objectId(t)),
    subcategoryId: objectId(t).allow(null),
    title: required(Joi.string().trim().min(3).max(120)),
    description: required(Joi.string().trim().min(10).max(4000)),
    attributes: partial ? Joi.object().unknown(true) : Joi.object().unknown(true).default({}),
    condition: required(Joi.string().valid(...Object.values(CONDITION))),
    listingType: required(Joi.string().valid(...Object.values(LISTING_TYPE))),
    salePrice: Joi.number().positive().allow(null),
    rentalPrice: Joi.number().positive().allow(null),
    currency: Joi.string().trim().uppercase().length(3).allow(null),
    addressId: objectId(t).allow(null),
    submitForReview: Joi.boolean(),
    status: Joi.forbidden(),
    moderationStatus: Joi.forbidden(),
    owner: Joi.forbidden(),
    ownerId: Joi.forbidden(),
    isFeatured: Joi.forbidden(),
    availability: Joi.forbidden(),
  });
};

const createListingSchema = (t) => listingBody(t);
const updateListingSchema = (t) => listingBody(t, { partial: true }).min(1);

const listingIdParamsSchema = (t) => Joi.object({ id: objectId(t).required() });
const listingImageParamsSchema = (t) =>
  Joi.object({
    id: objectId(t).required(),
    imageId: objectId(t).required(),
  });

const reorderImagesSchema = (t) =>
  Joi.object({
    orderedIds: Joi.array().items(objectId(t)).min(1).required(),
  });

const listQuerySchema = (t) =>
  Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(50).default(20),
    category: objectId(t),
    subcategory: objectId(t),
    listingType: Joi.string().valid(...Object.values(LISTING_TYPE), 'both'),
    size: Joi.string().trim().max(80),
    color: Joi.string().trim().max(80),
    condition: Joi.string().valid(...Object.values(CONDITION)),
    gender: Joi.string().trim().max(80),
    occasion: Joi.string().trim().max(80),
    minPrice: Joi.number().min(0),
    maxPrice: Joi.number().min(0),
    sort: Joi.string().valid('recent', 'price_asc', 'price_desc').default('recent'),
    q: Joi.string().trim().max(120),
    lang: Joi.string().valid('ar', 'en'),
    city: Joi.string().trim().max(80),
    area: Joi.string().trim().max(80),
    rentalStart: Joi.date().iso(),
    rentalEnd: Joi.date().iso(),
  });

const myListingsQuerySchema = (t) =>
  listQuerySchema(t).keys({
    status: Joi.string().valid(...Object.values(LISTING_STATUS)),
  });

const rejectListingSchema = () =>
  Joi.object({
    reason: Joi.string().trim().min(3).max(1000).required(),
  });

const adminListQuerySchema = (t) =>
  listQuerySchema(t).keys({
    status: Joi.string().valid(...Object.values(LISTING_STATUS)),
    moderationStatus: Joi.string().valid('pending', 'approved', 'rejected'),
  });

module.exports = {
  createListingSchema,
  updateListingSchema,
  listingIdParamsSchema,
  listingImageParamsSchema,
  reorderImagesSchema,
  listQuerySchema,
  myListingsQuerySchema,
  rejectListingSchema,
  adminListQuerySchema,
};
