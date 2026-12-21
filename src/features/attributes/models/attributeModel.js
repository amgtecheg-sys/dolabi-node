const mongoose = require('mongoose');

const ATTRIBUTE_TYPES = Object.freeze(['select', 'multi_select', 'text', 'number', 'boolean']);

const optionSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true, lowercase: true, maxlength: 80 },
    labelEn: { type: String, required: true, trim: true, maxlength: 100 },
    labelAr: { type: String, required: true, trim: true, maxlength: 100 },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { _id: false }
);

const attributeSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 80 },
    nameEn: { type: String, required: true, trim: true, maxlength: 100 },
    nameAr: { type: String, required: true, trim: true, maxlength: 100 },
    type: { type: String, enum: ATTRIBUTE_TYPES, required: true },
    options: { type: [optionSchema], default: [] },
    isActive: { type: Boolean, default: true, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const Attribute = mongoose.models.Attribute || mongoose.model('Attribute', attributeSchema);

module.exports = { Attribute, ATTRIBUTE_TYPES };
