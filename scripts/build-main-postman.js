/**
 * Builds the main storefront Postman collection from the current user-facing routes.
 * Usage: node scripts/build-main-postman.js
 */
const fs = require('fs');
const path = require('path');

const jsonHeader = [
  { key: 'Content-Type', value: 'application/json' },
  { key: 'Accept-Language', value: '{{lang}}' },
];

const langHeader = [{ key: 'Accept-Language', value: '{{lang}}' }];

const saveVar = (responsePath, variable) => ({
  listen: 'test',
  script: {
    type: 'text/javascript',
    exec: [
      'const json = pm.response.json();',
      `const value = ${responsePath};`,
      `if (value) pm.collectionVariables.set('${variable}', String(value));`,
    ],
  },
});

const saveTokens = {
  listen: 'test',
  script: {
    type: 'text/javascript',
    exec: [
      'const json = pm.response.json();',
      'if (json?.data?.accessToken) {',
      '  pm.collectionVariables.set("accessToken", json.data.accessToken);',
      '  pm.environment.set("accessToken", json.data.accessToken);',
      '}',
      'if (json?.data?.refreshToken) {',
      '  pm.collectionVariables.set("refreshToken", json.data.refreshToken);',
      '  pm.environment.set("refreshToken", json.data.refreshToken);',
      '}',
      'if (json?.data?.user?.id) pm.collectionVariables.set("userId", String(json.data.user.id));',
    ],
  },
};

const request = ({
  name,
  method,
  url,
  body,
  formdata,
  query,
  event,
  description,
  noAuth,
}) => {
  const item = {
    name,
    request: {
      method,
      header: formdata ? langHeader : jsonHeader,
      url: query
        ? url +
          (query.filter((q) => !q.disabled).length
            ? `?${query
                .filter((q) => !q.disabled)
                .map((q) => `${q.key}=${encodeURIComponent(q.value)}`)
                .join('&')}`
            : '')
        : url,
      description: description || '',
    },
  };
  if (body) {
    item.request.body = { mode: 'raw', raw: JSON.stringify(body, null, 2) };
  }
  if (formdata) {
    item.request.body = { mode: 'formdata', formdata };
  }
  if (event) item.event = event;
  if (noAuth) item.request.auth = { type: 'noauth' };
  return item;
};

const collection = {
  info: {
    _postman_id: 'dolabi-main-api-v1',
    name: 'Dolabi - Main API',
    description:
      'Storefront and account APIs for the current Dolabi marketplace backend.\n\n1. Select environment Dolabi Production, or set {{baseUrl}} to http://localhost:3000.\n2. Fill email, password, and otpCode from the verification email.\n3. Run Auth / Login. Tokens are saved to {{accessToken}} and {{refreshToken}}.\n4. Use the other folders. IDs are saved automatically from list and create responses when available.\n\nPublic catalog requests do not need a token. Account, listing writes, orders, and payments need a verified user. Creating an order also needs verified identity.\n\nThis collection matches the live user-facing routes. Admin dashboard requests live in Dolabi - Admin Dashboard API.',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  auth: {
    type: 'bearer',
    bearer: [{ key: 'token', value: '{{accessToken}}', type: 'string' }],
  },
  variable: [
    { key: 'baseUrl', value: 'https://dolabi-store.com' },
    { key: 'lang', value: 'ar' },
    { key: 'email', value: '' },
    { key: 'password', value: '' },
    { key: 'newPassword', value: '' },
    { key: 'otpCode', value: '' },
    { key: 'newEmail', value: '' },
    { key: 'accessToken', value: '' },
    { key: 'refreshToken', value: '' },
    { key: 'firebaseIdToken', value: '' },
    { key: 'userId', value: '' },
    { key: 'addressId', value: '' },
    { key: 'categoryId', value: '' },
    { key: 'listingId', value: '' },
    { key: 'imageId', value: '' },
    { key: 'orderId', value: '' },
    { key: 'paymentId', value: '' },
    { key: 'shipmentId', value: '' },
    { key: 'disputeId', value: '' },
    { key: 'notificationId', value: '' },
  ],
  item: [
    {
      name: 'Health',
      item: [
        request({
          name: 'Health',
          method: 'GET',
          url: '{{baseUrl}}/health',
          noAuth: true,
        }),
        request({
          name: 'API Health',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/health',
          noAuth: true,
        }),
      ],
    },
    {
      name: 'Auth',
      item: [
        request({
          name: 'Register',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/auth/register',
          noAuth: true,
          body: {
            fullName: 'Sara Adel',
            email: '{{email}}',
            phoneNumber: '+201001112233',
            password: '{{password}}',
            consents: { terms: true, privacy: true, marketing: false },
          },
          description: 'Creates the account and sends a 6-digit email code. Phone is profile data only.',
        }),
        request({
          name: 'Verify Email',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/auth/verify-email',
          noAuth: true,
          body: { email: '{{email}}', code: '{{otpCode}}' },
        }),
        request({
          name: 'Resend OTP',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/auth/resend-otp',
          noAuth: true,
          body: { email: '{{email}}' },
        }),
        request({
          name: 'Login',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/auth/login',
          noAuth: true,
          body: { email: '{{email}}', password: '{{password}}' },
          description: 'Saves data.accessToken and data.refreshToken.',
          event: [saveTokens],
        }),
        request({
          name: 'Refresh',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/auth/refresh',
          noAuth: true,
          body: { refreshToken: '{{refreshToken}}' },
          event: [saveTokens],
        }),
        request({
          name: 'Logout',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/auth/logout',
        }),
        request({
          name: 'Logout All',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/auth/logout-all',
        }),
        request({
          name: 'Forgot Password',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/auth/forgot-password',
          noAuth: true,
          body: { email: '{{email}}' },
        }),
        request({
          name: 'Reset Password',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/auth/reset-password',
          noAuth: true,
          body: { email: '{{email}}', code: '{{otpCode}}', newPassword: '{{newPassword}}' },
        }),
        request({
          name: 'Change Password',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/auth/change-password',
          body: { currentPassword: '{{password}}', newPassword: '{{newPassword}}' },
          description: 'Requires a verified email. newPassword must differ from the current password.',
        }),
        request({
          name: 'Google Login (legacy Firebase)',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/auth/google',
          noAuth: true,
          body: { firebaseIdToken: '{{firebaseIdToken}}' },
          description: 'Legacy Firebase login. Returns a top-level token, not accessToken/refreshToken.',
        }),
      ],
    },
    {
      name: 'Account',
      item: [
        request({
          name: 'Get Me',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/users/me',
          event: [saveVar('json?.data?.user?.id', 'userId')],
        }),
        request({
          name: 'Update Me',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/users/me',
          body: { fullName: 'Sara Adel', phoneNumber: '+201112223344' },
        }),
        request({
          name: 'Change Email',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/users/me/change-email',
          body: { newEmail: '{{newEmail}}' },
        }),
        request({
          name: 'Confirm Email Change',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/users/me/confirm-email-change',
          body: { code: '{{otpCode}}' },
        }),
        request({
          name: 'Close Account',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/users/me/close-account',
          body: { currentPassword: '{{password}}', reason: '' },
          description: 'Closes the signed-in account. Do not run this on a real user unless intended.',
        }),
        request({
          name: 'My Orders',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/users/me/orders',
          event: [saveVar('json?.data?.orders?.[0]?.id', 'orderId')],
        }),
        request({
          name: 'Received Orders',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/users/me/orders/received',
          event: [saveVar('json?.data?.orders?.[0]?.id', 'orderId')],
        }),
        request({
          name: 'My Payments',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/users/me/payments',
          event: [saveVar('json?.data?.payments?.[0]?.id', 'paymentId')],
        }),
        request({
          name: 'Financial Summary',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/users/me/financial-summary',
        }),
        request({
          name: 'My Payouts',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/users/me/payouts',
        }),
        request({
          name: 'My Reviews',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/users/me/reviews',
        }),
        request({
          name: 'Get Notification Preferences',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/users/me/notification-preferences',
        }),
        request({
          name: 'Update Notification Preferences',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/users/me/notification-preferences',
          body: { email: true, sms: false, whatsapp: false, push: false, inApp: true },
        }),
      ],
    },
    {
      name: 'Addresses',
      item: [
        request({
          name: 'List Addresses',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/users/me/addresses',
          event: [saveVar('json?.data?.addresses?.[0]?.id', 'addressId')],
        }),
        request({
          name: 'Create Address',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/users/me/addresses',
          body: {
            label: 'Home',
            city: 'Cairo',
            area: 'Maadi',
            street: 'Street 9',
            building: '12',
            floor: '3',
            apartment: '8',
            additionalDetails: '',
            isDefault: true,
          },
          event: [saveVar('json?.data?.address?.id', 'addressId')],
        }),
        request({
          name: 'Update Address',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/users/me/addresses/{{addressId}}',
          body: { additionalDetails: 'Near the club' },
        }),
        request({
          name: 'Delete Address',
          method: 'DELETE',
          url: '{{baseUrl}}/api/v1/users/me/addresses/{{addressId}}',
        }),
      ],
    },
    {
      name: 'Identity',
      item: [
        request({
          name: 'Identity Status',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/identity/status',
        }),
        request({
          name: 'Submit Identity',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/identity/submit',
          body: { documentType: 'national_id', country: 'EG' },
          description: 'Unavailable until IDENTITY_PROVIDER is configured. Do not send document images.',
        }),
      ],
    },
    {
      name: 'Catalog',
      item: [
        request({
          name: 'List Categories',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/categories',
          noAuth: true,
          description: 'Each category includes image and imageUrl for the user app. Both are null until an admin uploads a category image.',
          query: [{ key: 'lang', value: '{{lang}}', disabled: true }],
          event: [saveVar('json?.data?.categories?.[0]?.id', 'categoryId')],
        }),
        request({
          name: 'Category Tree',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/categories/tree',
          noAuth: true,
          description: 'Each node includes image and imageUrl for the user app.',
        }),
        request({
          name: 'Get Category',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/categories/{{categoryId}}',
          noAuth: true,
          description: 'Includes image and imageUrl for the user app.',
        }),
        request({
          name: 'Category Children',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/categories/{{categoryId}}/children',
          noAuth: true,
          description: 'Each child includes image and imageUrl for the user app.',
        }),
        request({
          name: 'Category Attributes',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/attributes/category/{{categoryId}}',
          noAuth: true,
        }),
        request({
          name: 'Active Banners',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/banners',
          noAuth: true,
          query: [
            { key: 'position', value: 'HOME_HERO', disabled: true },
            { key: 'type', value: 'slider', disabled: true },
            { key: 'category', value: '{{categoryId}}', disabled: true },
          ],
        }),
      ],
    },
    {
      name: 'Listings',
      item: [
        request({
          name: 'List Listings',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/listings',
          noAuth: true,
          query: [
            { key: 'page', value: '1' },
            { key: 'limit', value: '20' },
            { key: 'listingType', value: 'sale', disabled: true },
            { key: 'sort', value: 'recent', disabled: true },
          ],
          event: [saveVar('json?.data?.listings?.[0]?.id', 'listingId')],
        }),
        request({
          name: 'Featured Listings',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/listings/featured',
          noAuth: true,
        }),
        request({
          name: 'Recent Listings',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/listings/recent',
          noAuth: true,
        }),
        request({
          name: 'Search Listings',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/listings/search',
          noAuth: true,
          query: [{ key: 'q', value: 'فستان' }],
        }),
        request({
          name: 'Marketplace Search',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/search',
          noAuth: true,
          query: [
            { key: 'q', value: 'فستان' },
            { key: 'city', value: 'Cairo', disabled: true },
          ],
        }),
        request({
          name: 'Listings By Category',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/listings/category/{{categoryId}}',
          noAuth: true,
        }),
        request({
          name: 'Get Listing',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/listings/{{listingId}}',
          noAuth: true,
        }),
        request({
          name: 'Listing Availability',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/listings/{{listingId}}/availability',
          noAuth: true,
          query: [
            { key: 'startDate', value: '2026-12-30', disabled: true },
            { key: 'endDate', value: '2027-01-02', disabled: true },
            { key: 'orderType', value: 'rent', disabled: true },
          ],
        }),
        request({
          name: 'Listing Calendar',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/listings/{{listingId}}/calendar',
          noAuth: true,
          query: [
            { key: 'from', value: '2026-12-29', disabled: true },
            { key: 'to', value: '2027-03-29', disabled: true },
          ],
        }),
        request({
          name: 'Check Availability',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/listings/{{listingId}}/availability/check',
          noAuth: true,
          body: { startDate: '2026-12-30', endDate: '2027-01-02', orderType: 'rent' },
        }),
        request({
          name: 'Listing Reviews',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/listings/{{listingId}}/reviews',
          noAuth: true,
        }),
      ],
    },
    {
      name: 'My Listings',
      item: [
        request({
          name: 'List My Listings',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/users/me/listings',
          query: [
            { key: 'page', value: '1' },
            { key: 'limit', value: '20' },
            { key: 'status', value: 'draft', disabled: true },
          ],
          event: [saveVar('json?.data?.listings?.[0]?.id', 'listingId')],
        }),
        request({
          name: 'Get My Listing',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/users/me/listings/{{listingId}}',
        }),
        request({
          name: 'Create Listing',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/listings',
          body: {
            physicalItemKey: 'dress-001',
            categoryId: '{{categoryId}}',
            title: 'فستان سهرة أحمر',
            description: 'فستان مناسبات بحالة ممتازة وجاهز للبيع أو التأجير.',
            condition: 'used',
            listingType: 'both',
            salePrice: 1500,
            rentalPrice: 400,
            currency: 'EGP',
            addressId: '{{addressId}}',
            attributes: {},
          },
          event: [saveVar('json?.data?.listing?.id', 'listingId')],
        }),
        request({
          name: 'Update Listing',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/listings/{{listingId}}',
          body: { title: 'فستان سهرة أحمر محدث' },
        }),
        request({
          name: 'Upload Listing Images',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/listings/{{listingId}}/images',
          formdata: [{ key: 'images', type: 'file', src: [] }],
          description: 'multipart/form-data. Field name must be images. Up to 10 files, 5MB each.',
          event: [saveVar('json?.data?.images?.[0]?.id', 'imageId')],
        }),
        request({
          name: 'Reorder Listing Images',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/listings/{{listingId}}/images/reorder',
          body: { orderedIds: ['{{imageId}}'] },
        }),
        request({
          name: 'Set Primary Image',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/listings/{{listingId}}/images/{{imageId}}/primary',
        }),
        request({
          name: 'Delete Listing Image',
          method: 'DELETE',
          url: '{{baseUrl}}/api/v1/listings/{{listingId}}/images/{{imageId}}',
        }),
        request({
          name: 'Submit Listing',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/listings/{{listingId}}/submit',
        }),
        request({
          name: 'Pause Listing',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/listings/{{listingId}}/pause',
        }),
        request({
          name: 'Resume Listing',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/listings/{{listingId}}/resume',
        }),
        request({
          name: 'Delete Listing',
          method: 'DELETE',
          url: '{{baseUrl}}/api/v1/listings/{{listingId}}',
        }),
      ],
    },
    {
      name: 'Favorites',
      item: [
        request({
          name: 'List Favorites',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/favorites',
        }),
        request({
          name: 'Add Favorite',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/favorites/{{listingId}}',
        }),
        request({
          name: 'Favorite Status',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/favorites/{{listingId}}/status',
        }),
        request({
          name: 'Remove Favorite',
          method: 'DELETE',
          url: '{{baseUrl}}/api/v1/favorites/{{listingId}}',
        }),
      ],
    },
    {
      name: 'Orders',
      item: [
        request({
          name: 'Create Order',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/orders',
          body: {
            listingId: '{{listingId}}',
            orderType: 'sale',
            addressId: '{{addressId}}',
          },
          description: 'Requires verified identity. For rent, also send rentalStartDate and rentalEndDate as ISO dates.',
          event: [saveVar('json?.data?.order?.id', 'orderId')],
        }),
        request({
          name: 'Create Rental Order',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/orders',
          body: {
            listingId: '{{listingId}}',
            orderType: 'rent',
            addressId: '{{addressId}}',
            rentalStartDate: '2026-12-30',
            rentalEndDate: '2027-01-02',
          },
          event: [saveVar('json?.data?.order?.id', 'orderId')],
        }),
        request({
          name: 'List Orders',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/orders',
          event: [saveVar('json?.data?.orders?.[0]?.id', 'orderId')],
        }),
        request({
          name: 'Get Order',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/orders/{{orderId}}',
        }),
        request({
          name: 'Order Timeline',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/orders/{{orderId}}/timeline',
        }),
        request({
          name: 'Approve Order',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/orders/{{orderId}}/approve',
        }),
        request({
          name: 'Reject Order',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/orders/{{orderId}}/reject',
          body: { reason: 'القطعة غير متاحة حاليا' },
        }),
        request({
          name: 'Cancel Order',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/orders/{{orderId}}/cancel',
          body: { reason: 'تغيرت الخطة' },
        }),
      ],
    },
    {
      name: 'Payments',
      item: [
        request({
          name: 'Create Payment Session',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/payments/create-session',
          body: { orderId: '{{orderId}}', idempotencyKey: 'order-{{orderId}}' },
          event: [saveVar('json?.data?.payment?.id', 'paymentId')],
        }),
        request({
          name: 'Get Payment',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/payments/{{paymentId}}',
        }),
        request({
          name: 'Request Refund',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/payments/{{paymentId}}/refund',
          body: { amount: 100, reason: 'requested' },
        }),
      ],
    },
    {
      name: 'Shipping',
      item: [
        request({
          name: 'Create Shipment',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/orders/{{orderId}}/shipping',
          description: 'Owner only.',
          event: [saveVar('json?.data?.shipment?.id', 'shipmentId')],
        }),
        request({
          name: 'Get Order Shipment',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/orders/{{orderId}}/shipping',
          event: [saveVar('json?.data?.shipment?.id', 'shipmentId')],
        }),
        request({
          name: 'Track Shipment',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/shipping/{{shipmentId}}/track',
        }),
        request({
          name: 'Accept Inspection',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/orders/{{orderId}}/inspection/accept',
          body: { notes: 'القطعة مطابقة' },
        }),
        request({
          name: 'Reject Inspection',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/orders/{{orderId}}/inspection/reject',
          body: { notes: 'القطعة غير مطابقة' },
        }),
        request({
          name: 'Upload Inspection Evidence',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/orders/{{orderId}}/inspection/evidence',
          formdata: [{ key: 'file', type: 'file', src: [] }],
          description: 'multipart/form-data. Field name must be file.',
        }),
        request({
          name: 'Create Return',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/orders/{{orderId}}/returns',
          body: { reason: 'المقاس غير مناسب' },
        }),
        request({
          name: 'List Returns',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/orders/{{orderId}}/returns',
        }),
      ],
    },
    {
      name: 'Disputes',
      item: [
        request({
          name: 'Open Dispute',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/orders/{{orderId}}/disputes',
          body: {
            category: 'item_mismatch',
            description: 'القطعة المستلمة مختلفة عن الصور المعروضة.',
          },
          event: [saveVar('json?.data?.dispute?.id || json?.data?.dispute?._id', 'disputeId')],
        }),
        request({
          name: 'Upload Dispute Evidence',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/disputes/{{disputeId}}/evidence',
          formdata: [{ key: 'file', type: 'file', src: [] }],
        }),
        request({
          name: 'List Dispute Evidence',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/disputes/{{disputeId}}/evidence',
        }),
      ],
    },
    {
      name: 'Reviews',
      item: [
        request({
          name: 'Create Review',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/orders/{{orderId}}/reviews',
          body: { rating: 5, comment: 'تجربة ممتازة' },
        }),
        request({
          name: 'User Reviews',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/users/{{userId}}/reviews',
          noAuth: true,
        }),
      ],
    },
    {
      name: 'Notifications',
      item: [
        request({
          name: 'List Notifications',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/notifications',
          event: [saveVar('json?.data?.notifications?.[0]?.id', 'notificationId')],
        }),
        request({
          name: 'Unread Count',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/notifications/unread-count',
        }),
        request({
          name: 'Mark All Read',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/notifications/read-all',
        }),
        request({
          name: 'Mark Notification Read',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/notifications/{{notificationId}}/read',
        }),
        request({
          name: 'Delete Notification',
          method: 'DELETE',
          url: '{{baseUrl}}/api/v1/notifications/{{notificationId}}',
        }),
        request({
          name: 'Clear Notifications',
          method: 'DELETE',
          url: '{{baseUrl}}/api/v1/notifications',
        }),
      ],
    },
    {
      name: 'Webhooks',
      item: [
        request({
          name: 'Kashier Payment Webhook',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/payments/webhooks/kashier',
          noAuth: true,
          body: {},
          description: 'Provider callback. Requires header x-kashier-signature. Not for manual storefront use.',
        }),
        request({
          name: 'Shipping Provider Webhook',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/shipping/webhooks/mock',
          noAuth: true,
          body: {},
          description: 'Provider callback. Replace mock with the configured shipping provider name.',
        }),
        request({
          name: 'Identity Webhook',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/identity/webhook',
          noAuth: true,
          body: {},
          description: 'Identity provider callback. Unavailable until IDENTITY_PROVIDER is configured.',
        }),
      ],
    },
  ],
};

const out = path.join(__dirname, '..', 'postman', 'Dolabi-Main.postman_collection.json');
fs.writeFileSync(out, JSON.stringify(collection, null, 2));
console.log('Wrote', out);
