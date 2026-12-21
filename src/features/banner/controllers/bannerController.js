const bannerService = require('../services/bannerService');
const { localizeBanners } = require('../../../../utils/localize');

exports.getActiveBanners = async (req, res) => {
    const banners = await bannerService.getActiveBanners(req.query);
    res.status(200).json({
        status: 'success',
        results: banners.length,
        data: { banners: localizeBanners(banners, req.locale) },
    });
};
