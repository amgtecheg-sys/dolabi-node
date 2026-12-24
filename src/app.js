const express = require('express');
const morgan = require('morgan');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const helmet = require('helmet');

const { getUploadsRoot } = require('./config/uploadsPath');
const { isDatabaseReady } = require('./config/database');
const APIError = require('./utils/apiError');
const globalErrorHandler = require('./middleware/errorMiddleware');
const loadRoute = require('./utils/loadRoute');
const { i18nMiddleware } = require('../utils/i18n');

const authUserRoutes = require('./features/auth/routes/authRoutes');
const userRoutes = require('./features/users/routes/userRoutes');
const identityRoutes = require('./features/identity/routes/identityRoutes');
const categoryRoutes = require('./features/category/routes/categoryRoutes');
const adminCategoryRoutes = require('./features/category/routes/adminCategoryRoutes');
const attributeRoutes = require('./features/attributes/routes/attributeRoutes');
const adminAttributeRoutes = require('./features/attributes/routes/adminAttributeRoutes');
const listingRoutes = require('./features/listings/routes/listingRoutes');
const adminListingRoutes = require('./features/listings/routes/adminListingRoutes');
const marketplaceRoutes = require('./features/marketplace/routes/marketplaceRoutes');
const adminMarketplaceRoutes = require('./features/admin/routes/adminMarketplaceRoutes');
const { registerNotificationListeners } = require('./features/notifications/services/notificationService');
const { registerObligationChecker } = require('./features/users/services/obligationRegistry');
const { Order, ORDER_STATUS } = require('./features/orders/models/orderModels');
const reviewService = require('./features/reviews/services/reviewService');
const asyncHandler = require('./utils/asyncHandler');

const createApp = () => {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors());
  app.use(express.json());
  app.use(i18nMiddleware);

  const sendHealth = (_req, res) => {
    const dbReady = isDatabaseReady();
    res.status(dbReady ? 200 : 503).json({
      status: dbReady ? 'success' : 'error',
      data: { api: 'up', database: dbReady ? 'connected' : 'disconnected' },
    });
  };

  app.get('/health', sendHealth);
  app.get('/api/v1/health', sendHealth);

  app.use((req, res, next) => {
    if (!req.path.startsWith('/api') || req.path === '/api/v1/health' || isDatabaseReady()) {
      return next();
    }
    return next(new APIError('errors.databaseUnavailable', 503));
  });

  const uploadsRoot = getUploadsRoot();
  app.use('/uploads', express.static(uploadsRoot));
  app.use('/uploads', (_req, res) => {
    res.status(404).type('text/plain').send('Not found');
  });

  if (process.env.NODE_ENV === 'development') {
    app.use(morgan('dev'));
    console.log(`mode : ${process.env.NODE_ENV}`);
  }

  app.use('/api/v1/admin/auth', loadRoute('admin/features/auth/routes/authRoutes.js'));
  app.use('/api/v1/admin/banners', loadRoute('admin/features/banner/routes/bannerRoutes.js'));
  app.use('/api/v1/admin/categories', adminCategoryRoutes);
  app.use('/api/v1/admin/attributes', adminAttributeRoutes);
  app.use('/api/v1/admin/listings', adminListingRoutes);
  app.use('/api/v1/admin', adminMarketplaceRoutes);

  app.use('/api/v1/auth', authUserRoutes);
  app.get(
    '/api/v1/users/:userId/reviews',
    asyncHandler(async (req, res) => {
      const reviews = await reviewService.listUserReviews(req.params.userId);
      res.status(200).json({ status: 'success', data: { reviews } });
    })
  );
  app.use('/api/v1/users', userRoutes);
  app.use('/api/v1/identity', identityRoutes);
  app.use('/api/v1/categories', categoryRoutes);
  app.use('/api/v1/attributes', attributeRoutes);
  app.use('/api/v1/listings', listingRoutes);
  app.use('/api/v1', marketplaceRoutes);

  registerNotificationListeners();
  registerObligationChecker('open_orders', async (userId) => {
    const open = await Order.find({
      $or: [{ buyer: userId }, { owner: userId }],
      status: {
        $nin: [ORDER_STATUS.COMPLETED, ORDER_STATUS.CANCELLED, ORDER_STATUS.REJECTED, ORDER_STATUS.REFUNDED],
      },
    }).select('_id orderNumber status');
    return open.map((order) => ({
      code: 'open_order',
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      status: order.status,
    }));
  });
  app.use('/api/v1/banners', loadRoute('src/features/banner/routes/bannerRoutes.js'));

  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain').send('User-agent: *\nDisallow: /admin\nAllow: /\n');
  });

  const adminDist = path.join(__dirname, '../dist admin');
  const storefrontDist = path.join(__dirname, '../dist');

  if (fs.existsSync(adminDist)) {
    app.use('/admin', express.static(adminDist));
    app.get(['/admin', '/admin/{*splat}'], (_req, res) => {
      const adminIndex = path.join(adminDist, 'index.html');
      if (fs.existsSync(adminIndex)) return res.sendFile(adminIndex);
      return res.status(404).json({ status: 'fail', message: 'Admin index.html not found' });
    });
  }

  if (fs.existsSync(storefrontDist)) {
    app.use(express.static(storefrontDist));
  }

  app.get('/', (_req, res) => {
    const storefrontIndex = path.join(storefrontDist, 'index.html');
    if (fs.existsSync(storefrontIndex)) return res.sendFile(storefrontIndex);
    return res.status(200).json({
      status: 'success',
      message: 'Dolabi marketplace API is running successfully',
    });
  });

  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/uploads') || req.path.startsWith('/api')) {
      return next(new APIError('errors.routeNotFound', 404, { url: req.originalUrl }));
    }
    const storefrontIndex = path.join(storefrontDist, 'index.html');
    if (fs.existsSync(storefrontIndex)) return res.sendFile(storefrontIndex);
    return next(new APIError('errors.routeNotFound', 404, { url: req.originalUrl }));
  });

  app.all('/{*splat}', (req, _res, next) => {
    next(new APIError('errors.routeNotFound', 404, { url: req.originalUrl }));
  });

  app.use(globalErrorHandler);
  return app;
};

module.exports = { createApp };
