/**
 * Builds the admin dashboard Postman collection from the current admin routes.
 * Usage: node scripts/build-admin-postman.js
 */
const fs = require('fs');
const path = require('path');

const jsonHeader = [
  { key: 'Content-Type', value: 'application/json' },
  { key: 'Accept-Language', value: '{{lang}}' },
];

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

const request = ({ name, method, url, body, query, event, description, noAuth }) => {
  const item = {
    name,
    request: {
      method,
      header: jsonHeader,
      url: query
        ? url + (query.length ? `?${query.map((q) => `${q.key}=${encodeURIComponent(q.value)}`).join('&')}` : '')
        : url,
      description: description || '',
    },
  };
  if (body) {
    item.request.body = { mode: 'raw', raw: JSON.stringify(body, null, 2) };
  }
  if (event) item.event = event;
  if (noAuth) item.request.auth = { type: 'noauth' };
  return item;
};

const collection = {
  info: {
    _postman_id: 'dolabi-admin-dashboard-v1',
    name: 'Dolabi - Admin Dashboard API',
    description:
      'Admin dashboard APIs for the current Dolabi marketplace backend.\n\n1. Select environment Dolabi Production.\n2. Fill adminEmail and adminPassword.\n3. Run Auth / Admin Login. The token is saved to {{adminToken}}.\n4. Use the other folders. IDs are saved automatically from list responses when available.\n\nThis collection matches the live admin routes.',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  auth: {
    type: 'bearer',
    bearer: [{ key: 'token', value: '{{adminToken}}', type: 'string' }],
  },
  variable: [
    { key: 'baseUrl', value: 'https://dolabi-store.com' },
    { key: 'lang', value: 'ar' },
    { key: 'adminToken', value: '' },
    { key: 'adminEmail', value: '' },
    { key: 'adminPassword', value: '' },
    { key: 'userId', value: '' },
    { key: 'listingId', value: '' },
    { key: 'categoryId', value: '' },
    { key: 'attributeId', value: '' },
    { key: 'orderId', value: '' },
    { key: 'disputeId', value: '' },
    { key: 'bannerId', value: '' },
    { key: 'firebaseIdToken', value: '' },
  ],
  item: [
    {
      name: 'Auth',
      item: [
        request({
          name: 'Admin Login',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/admin/auth/login',
          noAuth: true,
          body: { email: '{{adminEmail}}', password: '{{adminPassword}}' },
          description: 'Returns data.token. Saved automatically to {{adminToken}}.',
          event: [
            {
              listen: 'test',
              script: {
                type: 'text/javascript',
                exec: [
                  'const json = pm.response.json();',
                  'if (json?.data?.token) {',
                  '  pm.collectionVariables.set("adminToken", json.data.token);',
                  '  pm.environment.set("adminToken", json.data.token);',
                  '}',
                  'pm.test("login succeeded", () => pm.response.to.have.status(200));',
                ],
              },
            },
          ],
        }),
        request({
          name: 'Bootstrap First Admin',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/admin/auth/bootstrap',
          noAuth: true,
          body: { email: '{{adminEmail}}', password: '{{adminPassword}}', fullName: 'Super Admin' },
          description: 'Creates the first admin only when no admin account exists. Disabled in production unless ADMIN_BOOTSTRAP=1.',
        }),
        request({
          name: 'Google Login (legacy Firebase)',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/admin/auth/google',
          noAuth: true,
          body: { firebaseIdToken: '{{firebaseIdToken}}' },
          description: 'Legacy Firebase admin login. Prefer Admin Login for the new dashboard.',
        }),
      ],
    },
    {
      name: 'Dashboard',
      item: [
        request({
          name: 'Overview',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/admin/dashboard/overview',
          description: 'Live counts: users, listings, orders, revenue, commission, payouts, refunds, disputes, shipping.',
        }),
      ],
    },
    {
      name: 'Users',
      item: [
        request({
          name: 'List Users',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/admin/users',
          query: [{ key: 'q', value: '', description: 'Search by name or email', disabled: true }],
          event: [saveVar('json?.data?.users?.[0]?.id', 'userId')],
        }),
        request({
          name: 'Get User',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/admin/users/{{userId}}',
        }),
        request({
          name: 'Suspend User',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/admin/users/{{userId}}/status',
          body: { status: 'suspended' },
        }),
        request({
          name: 'Reactivate User',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/admin/users/{{userId}}/status',
          body: { status: 'active' },
        }),
      ],
    },
    {
      name: 'Listings',
      item: [
        request({
          name: 'List Listings',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/admin/listings',
          query: [
            { key: 'page', value: '1' },
            { key: 'limit', value: '20' },
            { key: 'status', value: 'pending_review', disabled: true },
            { key: 'moderationStatus', value: 'pending', disabled: true },
          ],
          event: [saveVar('json?.data?.listings?.[0]?.id', 'listingId')],
        }),
        request({
          name: 'Get Listing',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/admin/listings/{{listingId}}',
          description: 'Includes moderation logs and change logs.',
        }),
        request({
          name: 'Approve Listing',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/admin/listings/{{listingId}}/approve',
        }),
        request({
          name: 'Reject Listing',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/admin/listings/{{listingId}}/reject',
          body: { reason: 'الصور غير واضحة' },
        }),
        request({
          name: 'Pause Listing',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/admin/listings/{{listingId}}/pause',
        }),
        request({
          name: 'Resubmit Listing',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/admin/listings/{{listingId}}/resubmit',
        }),
        request({
          name: 'Feature Listing',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/admin/listings/{{listingId}}/featured',
          body: { isFeatured: true },
        }),
      ],
    },
    {
      name: 'Categories',
      item: [
        request({
          name: 'List Categories',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/admin/categories',
          event: [saveVar('json?.data?.categories?.[0]?.id || json?.data?.[0]?.id', 'categoryId')],
        }),
        {
          name: 'Create Category',
          request: {
            method: 'POST',
            header: [{ key: 'Accept-Language', value: '{{lang}}' }],
            url: '{{baseUrl}}/api/v1/admin/categories',
            description:
              'multipart/form-data. Attach an optional image file. JSON without a file is also accepted.',
            body: {
              mode: 'formdata',
              formdata: [
                { key: 'nameEn', value: 'Accessories', type: 'text' },
                { key: 'nameAr', value: 'إكسسوارات', type: 'text' },
                { key: 'slug', value: 'accessories', type: 'text' },
                { key: 'isActive', value: 'true', type: 'text' },
                { key: 'image', type: 'file', src: [] },
              ],
            },
          },
        },
        {
          name: 'Update Category',
          request: {
            method: 'PUT',
            header: [{ key: 'Accept-Language', value: '{{lang}}' }],
            url: '{{baseUrl}}/api/v1/admin/categories/{{categoryId}}',
            description:
              'Dashboard sends PUT multipart/form-data. PATCH JSON is also accepted. Image file is optional on update.',
            body: {
              mode: 'formdata',
              formdata: [
                { key: 'nameEn', value: 'Accessories', type: 'text' },
                { key: 'nameAr', value: 'إكسسوارات', type: 'text' },
                { key: 'isActive', value: 'true', type: 'text' },
                { key: 'image', type: 'file', src: [] },
              ],
            },
          },
        },
        request({
          name: 'Toggle Category Status',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/admin/categories/{{categoryId}}/status',
        }),
        request({
          name: 'Delete Category',
          method: 'DELETE',
          url: '{{baseUrl}}/api/v1/admin/categories/{{categoryId}}',
        }),
      ],
    },
    {
      name: 'Attributes',
      item: [
        request({
          name: 'List Attributes',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/admin/attributes',
          event: [saveVar('json?.data?.attributes?.[0]?.id', 'attributeId')],
        }),
        request({
          name: 'Create Attribute',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/admin/attributes',
          body: {
            key: 'size',
            nameEn: 'Size',
            nameAr: 'المقاس',
            type: 'select',
            options: [
              { key: 'm', labelEn: 'M', labelAr: 'م' },
              { key: 'l', labelEn: 'L', labelAr: 'ل' },
            ],
          },
        }),
        request({
          name: 'Update Attribute',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/admin/attributes/{{attributeId}}',
          body: { isActive: true },
        }),
        request({
          name: 'Deactivate Attribute',
          method: 'DELETE',
          url: '{{baseUrl}}/api/v1/admin/attributes/{{attributeId}}',
        }),
        request({
          name: 'List Category Attributes',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/admin/attributes/categories/{{categoryId}}',
        }),
        request({
          name: 'Bind Attribute To Category',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/admin/attributes/categories/{{categoryId}}',
          body: { attributeId: '{{attributeId}}', required: true, sortOrder: 1 },
        }),
        request({
          name: 'Update Category Attribute',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/admin/attributes/categories/{{categoryId}}/{{attributeId}}',
          body: { required: false },
        }),
        request({
          name: 'Unbind Category Attribute',
          method: 'DELETE',
          url: '{{baseUrl}}/api/v1/admin/attributes/categories/{{categoryId}}/{{attributeId}}',
        }),
      ],
    },
    {
      name: 'Banners',
      item: [
        request({
          name: 'List Banners',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/admin/banners',
          event: [saveVar('json?.data?.banners?.[0]?._id || json?.data?.banners?.[0]?.id', 'bannerId')],
        }),
        {
          name: 'Create Banner',
          request: {
            method: 'POST',
            header: [{ key: 'Accept-Language', value: '{{lang}}' }],
            url: '{{baseUrl}}/api/v1/admin/banners',
            description: 'multipart/form-data. Attach image and optional mobileImage files.',
            body: {
              mode: 'formdata',
              formdata: [
                { key: 'titleEn', value: 'Home hero', type: 'text' },
                { key: 'titleAr', value: 'بانر الرئيسية', type: 'text' },
                { key: 'type', value: 'slider', type: 'text' },
                { key: 'position', value: 'HOME_HERO', type: 'text' },
                { key: 'image', type: 'file', src: [] },
                { key: 'mobileImage', type: 'file', src: [] },
              ],
            },
          },
        },
        request({
          name: 'Get Banner',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/admin/banners/{{bannerId}}',
        }),
        {
          name: 'Update Banner',
          request: {
            method: 'PUT',
            header: [{ key: 'Accept-Language', value: '{{lang}}' }],
            url: '{{baseUrl}}/api/v1/admin/banners/{{bannerId}}',
            description: 'multipart/form-data. Image files are optional on update.',
            body: {
              mode: 'formdata',
              formdata: [
                { key: 'titleEn', value: 'Home hero updated', type: 'text' },
                { key: 'titleAr', value: 'بانر الرئيسية محدث', type: 'text' },
                { key: 'image', type: 'file', src: [] },
              ],
            },
          },
        },
        request({
          name: 'Change Banner Status',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/admin/banners/{{bannerId}}/status',
          body: { isActive: true },
        }),
        request({
          name: 'Schedule Banner',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/admin/banners/{{bannerId}}/schedule',
          body: { startDate: '2026-12-20', endDate: '2026-12-31' },
        }),
        request({
          name: 'Reorder Banners',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/admin/banners/reorder',
          body: { position: 'HOME_HERO', orderedIds: ['{{bannerId}}'] },
        }),
        request({
          name: 'Delete Banner',
          method: 'DELETE',
          url: '{{baseUrl}}/api/v1/admin/banners/{{bannerId}}',
        }),
      ],
    },
    {
      name: 'Orders',
      item: [
        request({
          name: 'List Orders',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/admin/orders',
          event: [saveVar('json?.data?.orders?.[0]?._id || json?.data?.orders?.[0]?.id', 'orderId')],
        }),
        request({
          name: 'Get Order',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/admin/orders/{{orderId}}',
        }),
      ],
    },
    {
      name: 'Finance',
      item: [
        request({ name: 'List Payments', method: 'GET', url: '{{baseUrl}}/api/v1/admin/payments' }),
        request({ name: 'List Refunds', method: 'GET', url: '{{baseUrl}}/api/v1/admin/refunds' }),
        request({ name: 'List Payouts', method: 'GET', url: '{{baseUrl}}/api/v1/admin/payouts' }),
        request({ name: 'List Ledger', method: 'GET', url: '{{baseUrl}}/api/v1/admin/ledger' }),
      ],
    },
    {
      name: 'Shipping',
      item: [request({ name: 'List Shipments', method: 'GET', url: '{{baseUrl}}/api/v1/admin/shipments' })],
    },
    {
      name: 'Disputes',
      item: [
        request({
          name: 'List Disputes',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/admin/disputes',
          event: [saveVar('json?.data?.disputes?.[0]?._id || json?.data?.disputes?.[0]?.id', 'disputeId')],
        }),
        request({
          name: 'Assign Dispute',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/admin/disputes/{{disputeId}}/assign',
        }),
        request({
          name: 'Resolve Dispute',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/admin/disputes/{{disputeId}}/resolve',
          body: {
            resolution: 'refund_buyer',
            resolutionNotes: 'قرار تجريبي',
            refundAmount: 100,
          },
        }),
      ],
    },
    {
      name: 'Settings',
      item: [
        request({ name: 'List Settings', method: 'GET', url: '{{baseUrl}}/api/v1/admin/settings' }),
        request({
          name: 'Update Setting',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/admin/settings',
          body: {
            key: 'marketplace.commission',
            value: { salePercent: 10, rentPercent: 10, saleFixed: 0, rentFixed: 0 },
            approved: true,
            reason: 'dashboard update',
          },
        }),
      ],
    },
    {
      name: 'Audit',
      item: [request({ name: 'List Audit Logs', method: 'GET', url: '{{baseUrl}}/api/v1/admin/audit-logs' })],
    },
  ],
};

const out = path.join(__dirname, '..', 'postman', 'Dolabi-Admin-Dashboard.postman_collection.json');
fs.writeFileSync(out, JSON.stringify(collection, null, 2));
console.log('Wrote', out);
