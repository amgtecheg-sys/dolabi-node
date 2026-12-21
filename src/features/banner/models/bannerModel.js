const mongoose = require('mongoose');
const fileUrl = require('../../../utils/fileUrl');

const bannerSchema = new mongoose.Schema(
    {
        titleEn: {
            type: String,
            required: [true, 'validation.banner.titleEnRequired'],
            trim: true,
            maxlength: [100, 'validation.banner.titleMaxLength'],
        },
        titleAr: {
            type: String,
            required: [true, 'validation.banner.titleArRequired'],
            trim: true,
            maxlength: [100, 'validation.banner.titleMaxLength'],
        },
        subtitleEn: {
            type: String,
            trim: true,
            maxlength: [200, 'validation.banner.subtitleMaxLength'],
        },
        subtitleAr: {
            type: String,
            trim: true,
            maxlength: [200, 'validation.banner.subtitleMaxLength'],
        },
        image: {
            type: String,
            required: [true, 'validation.banner.imageRequired'],
        },
        mobileImage: {
            type: String,
        },
        link: {
            type: String,
            trim: true,
        },
        category: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Category',
            default: null,
        },
        type: {
            type: String,
            enum: {
                values: ['slider', 'single', 'offer', 'advertisement'],
                message: 'validation.banner.typeInvalid',
            },
            required: [true, 'validation.banner.typeRequired'],
        },
        position: {
            type: String,
            enum: {
                values: [
                    'HOME_HERO',
                    'HOME_TOP',
                    'HOME_MIDDLE',
                    'HOME_BOTTOM',
                    'CATEGORY_PAGE',
                    'PRODUCT_PAGE',
                    'OFFER_PAGE',
                ],
                message: 'validation.banner.positionInvalid',
            },
            required: [true, 'validation.banner.positionRequired'],
        },
        order: {
            type: Number,
            default: 0,
        },
        isActive: {
            type: Boolean,
            default: true,
        },
        startDate: {
            type: Date,
        },
        endDate: {
            type: Date,
        },
    },
    { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

bannerSchema.index({ position: 1, order: 1 });
bannerSchema.index({ category: 1, order: 1 });

bannerSchema.virtual('imageUrl').get(function () {
    return fileUrl(this.image);
});

bannerSchema.virtual('mobileImageUrl').get(function () {
    return fileUrl(this.mobileImage);
});

const Banner = mongoose.models.Banner || mongoose.model('Banner', bannerSchema);

module.exports = Banner;
