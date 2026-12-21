const mongoose = require('mongoose');

const categoryAttributeSchema = new mongoose.Schema(
  {
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    attribute: { type: mongoose.Schema.Types.ObjectId, ref: 'Attribute', required: true, index: true },
    required: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

categoryAttributeSchema.index({ category: 1, attribute: 1 }, { unique: true });
categoryAttributeSchema.index({ category: 1, isActive: 1, sortOrder: 1 });

const CategoryAttribute =
  mongoose.models.CategoryAttribute || mongoose.model('CategoryAttribute', categoryAttributeSchema);

module.exports = { CategoryAttribute };
