const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema(
  {
    nameEn: { type: String, required: true, trim: true, maxlength: 100 },
    nameAr: { type: String, required: true, trim: true, maxlength: 100 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 120 },
    descriptionEn: { type: String, trim: true, maxlength: 500, default: '' },
    descriptionAr: { type: String, trim: true, maxlength: 500, default: '' },
    parent: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null, index: true },
    image: { type: String, trim: true, default: null },
    icon: { type: String, trim: true, default: null },
    isActive: { type: Boolean, default: true, index: true },
    sortOrder: { type: Number, default: 0 },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

categorySchema.index({ parent: 1, isActive: 1, sortOrder: 1 });
categorySchema.index({ deletedAt: 1, isActive: 1 });

const Category = mongoose.models.Category || mongoose.model('Category', categorySchema);

module.exports = Category;
