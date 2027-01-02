/**
 * Builds the category APIs Postman collection for admin and user clients.
 * Usage: node scripts/build-categories-postman.js
 */
const fs = require('fs');
const path = require('path');

const jsonHeader = [
  { key: 'Content-Type', value: 'application/json' },
  { key: 'Accept-Language', value: '{{lang}}' },
];

const langHeader = [{ key: 'Accept-Language', value: '{{lang}}' }];

const saveCategoryId = {
  listen: 'test',
  script: {
    type: 'text/javascript',
    exec: [
      'const json = pm.response.json();',
      'const value = json?.data?.category?.id || json?.data?.categories?.[0]?.id;',
      'if (value) pm.collectionVariables.set("categoryId", String(value));',
    ],
  },
};

const expectImageFields = {
  listen: 'test',
  script: {
    type: 'text/javascript',
    exec: [
      'const json = pm.response.json();',
      'const category = json?.data?.category || json?.data?.categories?.[0];',
      'pm.test("category payload includes image fields", () => {',
      '  pm.expect(category).to.be.an("object");',
      '  pm.expect(category).to.have.property("image");',
      '  pm.expect(category).to.have.property("imageUrl");',
      '});',
    ],
  },
};

const request = ({ name, method, url, body, formdata, query, event, description, noAuth }) => {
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
  if (body) item.request.body = { mode: 'raw', raw: JSON.stringify(body, null, 2) };
  if (formdata) item.request.body = { mode: 'formdata', formdata };
  if (event) item.event = event;
  if (noAuth) item.request.auth = { type: 'noauth' };
  return item;
};

const collection = {
  info: {
    _postman_id: 'dolabi-categories-v1',
    name: 'Dolabi - Categories API',
    description:
      'Category APIs for the admin dashboard and the user app.\n\nAdmin:\n1. Fill adminEmail and adminPassword.\n2. Run Admin / Admin Login. The token is saved to {{adminToken}}.\n3. Create or update a category with an optional image file.\n\nUser:\n- Public category endpoints need no auth.\n- Each category returns image and imageUrl. Both are null until an admin uploads an image.\n\nimage is optional. PNG, JPG, and WEBP up to 5 MB are accepted.',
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
    { key: 'categoryId', value: '' },
  ],
  item: [
    {
      name: 'Admin',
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
          name: 'List Categories',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/admin/categories',
          description:
            'Admin list includes inactive categories. Each item has id, _id, nameEn, nameAr, image, and imageUrl.',
          event: [saveCategoryId, expectImageFields],
        }),
        request({
          name: 'Create Category With Image',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/admin/categories',
          description:
            'multipart/form-data. Attach an optional image file. nameEn and nameAr are required. The saved image URL is returned in data.category.image and data.category.imageUrl.',
          formdata: [
            { key: 'nameEn', value: 'Women', type: 'text' },
            { key: 'nameAr', value: 'نساء', type: 'text' },
            { key: 'slug', value: 'women', type: 'text' },
            { key: 'isActive', value: 'true', type: 'text' },
            { key: 'image', type: 'file', src: [] },
          ],
          event: [
            saveCategoryId,
            {
              listen: 'test',
              script: {
                type: 'text/javascript',
                exec: [
                  'pm.test("category created", () => pm.response.to.have.status(201));',
                  'const category = pm.response.json()?.data?.category;',
                  'pm.test("created category includes image fields", () => {',
                  '  pm.expect(category).to.have.property("image");',
                  '  pm.expect(category).to.have.property("imageUrl");',
                  '});',
                ],
              },
            },
          ],
        }),
        request({
          name: 'Create Category JSON',
          method: 'POST',
          url: '{{baseUrl}}/api/v1/admin/categories',
          description: 'JSON create without a file. image stays null until an image is uploaded later.',
          body: { nameEn: 'Accessories', nameAr: 'إكسسوارات', slug: 'accessories' },
          event: [saveCategoryId],
        }),
        request({
          name: 'Update Category With Image',
          method: 'PUT',
          url: '{{baseUrl}}/api/v1/admin/categories/{{categoryId}}',
          description:
            'multipart/form-data. Image file is optional. Send a new image to replace the current one. PATCH on the same URL is also accepted.',
          formdata: [
            { key: 'nameEn', value: 'Women', type: 'text' },
            { key: 'nameAr', value: 'نساء', type: 'text' },
            { key: 'isActive', value: 'true', type: 'text' },
            { key: 'image', type: 'file', src: [] },
          ],
          event: [expectImageFields],
        }),
        request({
          name: 'Update Category JSON',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/admin/categories/{{categoryId}}',
          description: 'JSON update. Send image as a URL string, or omit it to keep the current image.',
          body: { isActive: true },
        }),
        request({
          name: 'Toggle Category Status',
          method: 'PATCH',
          url: '{{baseUrl}}/api/v1/admin/categories/{{categoryId}}/status',
          description: 'Toggles isActive when the body is empty. Send { "isActive": true } to set it explicitly.',
        }),
        request({
          name: 'Delete Category',
          method: 'DELETE',
          url: '{{baseUrl}}/api/v1/admin/categories/{{categoryId}}',
          description: 'Deletes the category when it has no children. If listings are linked, the category is deactivated instead.',
        }),
      ],
    },
    {
      name: 'User',
      item: [
        request({
          name: 'List Categories',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/categories',
          noAuth: true,
          description:
            'Public active categories for the user app. Each item includes image and imageUrl for display.',
          query: [
            { key: 'parent', value: '', disabled: true },
            { key: 'lang', value: '{{lang}}', disabled: true },
          ],
          event: [saveCategoryId, expectImageFields],
        }),
        request({
          name: 'Category Tree',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/categories/tree',
          noAuth: true,
          description: 'Public category tree. Each node includes image, imageUrl, and children.',
        }),
        request({
          name: 'Get Category',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/categories/{{categoryId}}',
          noAuth: true,
          description: 'Public category details, including image and imageUrl.',
          event: [expectImageFields],
        }),
        request({
          name: 'Category Children',
          method: 'GET',
          url: '{{baseUrl}}/api/v1/categories/{{categoryId}}/children',
          noAuth: true,
          description: 'Public child categories. Each child includes image and imageUrl.',
        }),
      ],
    },
  ],
};

const out = path.join(__dirname, '..', 'postman', 'Dolabi-Categories.postman_collection.json');
fs.writeFileSync(out, JSON.stringify(collection, null, 2));
console.log('Wrote', out);
