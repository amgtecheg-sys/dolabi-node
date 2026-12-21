const bannerService = require('../services/bannerService');
const { statusMessage } = require('../../../utils/crud');

const setUploadedImages = (req) => {
    const { image, mobileImage } = req.files || {};
    if (image?.[0]) req.body.image = `/uploads/banners/${image[0].filename}`;
    if (mobileImage?.[0]) req.body.mobileImage = `/uploads/banners/${mobileImage[0].filename}`;
};

exports.createBanner = async (req, res) => {
    setUploadedImages(req);
    const banner = await bannerService.createBanner(req.body);
    res.status(201).json({ status: 'success', data: { banner } });
};

exports.getAllBanners = async (req, res) => {
    const banners = await bannerService.getAllBanners(req.query);
    res.status(200).json({ status: 'success', results: banners.length, data: { banners } });
};

exports.getCategoryBanners = async (req, res) => {
    const banners = await bannerService.getAllBanners({ ...req.query, category: req.params.id });
    res.status(200).json({ status: 'success', results: banners.length, data: { banners } });
};

exports.createCategoryBanner = async (req, res) => {
    setUploadedImages(req);
    const banner = await bannerService.createBanner({
        type: 'single',
        position: 'CATEGORY_PAGE',
        ...req.body,
        category: req.params.id,
    });
    res.status(201).json({ status: 'success', data: { banner } });
};

exports.getBannerById = async (req, res) => {
    const banner = await bannerService.getBannerById(req.params.id);
    res.status(200).json({ status: 'success', data: { banner } });
};

exports.updateBanner = async (req, res) => {
    setUploadedImages(req);
    const banner = await bannerService.updateBanner(req.params.id, req.body);
    res.status(200).json({ status: 'success', data: { banner } });
};

exports.deleteBanner = async (req, res) => {
    await bannerService.deleteBanner(req.params.id);
    res.status(204).end();
};

exports.changeBannerStatus = async (req, res) => {
    const banner = await bannerService.changeBannerStatus(req.params.id, req.body.isActive);
    res.status(200).json({
        status: 'success',
        message: statusMessage(req, 'messages.bannerStatusChanged', banner.isActive),
        data: { banner },
    });
};

exports.reorderBanners = async (req, res) => {
    const banners = await bannerService.reorderBanners(req.body);
    res.status(200).json({
        status: 'success',
        message: req.t('messages.bannersReordered'),
        data: { banners },
    });
};

exports.scheduleBanner = async (req, res) => {
    const banner = await bannerService.scheduleBanner(req.params.id, req.body);
    res.status(200).json({
        status: 'success',
        message: req.t('messages.bannerScheduleUpdated'),
        data: { banner },
    });
};
