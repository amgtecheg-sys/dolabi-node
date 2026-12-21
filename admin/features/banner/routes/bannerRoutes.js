const express = require('express');
const router = express.Router();
const {
    createBanner,
    getAllBanners,
    getBannerById,
    updateBanner,
    deleteBanner,
    changeBannerStatus,
    reorderBanners,
    scheduleBanner,
} = require('../controllers/bannerController');
const { uploadFields } = require('../../../../src/middleware/uploadMiddleware');
const requireAdmin = require('../../../../src/middleware/requireAdmin');

const bannerUpload = uploadFields(
    [
        { name: 'image', maxCount: 1 },
        { name: 'mobileImage', maxCount: 1 },
    ],
    'banners'
);

router.use(requireAdmin);

router.patch('/reorder', reorderBanners);
router.route('/').get(getAllBanners).post(...bannerUpload, createBanner);
router.route('/:id').get(getBannerById).put(...bannerUpload, updateBanner).delete(deleteBanner);
router.patch('/:id/status', changeBannerStatus);
router.patch('/:id/schedule', scheduleBanner);

module.exports = router;
module.exports.bannerUpload = bannerUpload;
