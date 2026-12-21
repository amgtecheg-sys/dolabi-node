const requestMeta = (req) => ({
  ip: String(req.ip || '').slice(0, 64),
  userAgent: String(req.get('user-agent') || '').slice(0, 300),
  locale: req.locale === 'ar' ? 'ar' : 'en',
});

module.exports = requestMeta;
