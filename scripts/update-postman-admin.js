const fs = require('fs');
const path = require('path');

const collectionPath = path.join(__dirname, '..', 'postman', 'Dolabi-Admin.postman_collection.json');

const buildHeaders = (contentType = 'application/json', auth = true) => {
    const headers = [];
    if (auth) {
        headers.push({
            key: 'Authorization',
            value: 'Bearer {{adminToken}}',
            description: 'Admin JWT Token'
        });
    }
    if (contentType) {
        headers.push({
            key: 'Content-Type',
            value: contentType
        });
    }
    headers.push({
        key: 'Accept-Language',
        value: '{{lang}}',
        description: 'ar or en'
    });
    return headers;
};

/**
 * @param {string} rawUrl
 * @param {Array<{key: string, value: string, description?: string}>} optionalQuery
 *        Extra query params added as disabled (ready to toggle on in Postman).
 */
const parseUrl = (rawUrl, optionalQuery = []) => {
    const [pathPart, queryPart] = rawUrl.split('?');
    const cleanPath = pathPart.replace(/^\{\{baseUrl\}\}\/?/, '');
    const pathSegments = cleanPath.split('/').filter(Boolean);

    const query = [];
    if (queryPart) {
        queryPart.split('&').forEach((param) => {
            const [k, v] = param.split('=');
            query.push({ key: k, value: v || '' });
        });
    }
    optionalQuery.forEach((q) => query.push({ ...q, disabled: true }));

    return {
        raw: rawUrl,
        host: ['{{baseUrl}}'],
        path: pathSegments,
        query: query.length > 0 ? query : undefined
    };
};

const saveVarScript = (varName, jsonPath) => [
    {
        listen: 'test',
        script: {
            type: 'text/javascript',
            exec: [
                'const json = pm.response.json();',
                `const val = json?.${jsonPath};`,
                'if (val) {',
                `    pm.collectionVariables.set('${varName}', val);`,
                `    console.log('✅ ${varName} saved:', val);`,
                '}'
            ]
        }
    }
];

const autoSelectFirstScript = (varName, listPath, idField = '_id') => [
    {
        listen: 'test',
        script: {
            type: 'text/javascript',
            exec: [
                'const json = pm.response.json();',
                `const first = json?.${listPath}?.[0];`,
                `if (first?.${idField}) {`,
                `    pm.collectionVariables.set('${varName}', first.${idField});`,
                `    console.log('✅ ${varName} auto-selected:', first.${idField});`,
                '}'
            ]
        }
    }
];

const jsonBody = (obj) => ({ mode: 'raw', raw: JSON.stringify(obj, null, 2) });
const formBody = (fields) => ({ mode: 'formdata', formdata: fields });
const text = (key, value, description) => ({ key, value: String(value), type: 'text', ...(description && { description }) });
const file = (key, description) => ({ key, type: 'file', src: [], ...(description && { description }) });

const get = (name, url, { event, description, optionalQuery } = {}) => ({
    name,
    ...(event && { event }),
    request: {
        method: 'GET',
        header: buildHeaders(null),
        url: parseUrl(url, optionalQuery),
        ...(description && { description })
    }
});

const send = (name, method, url, body, { event, description } = {}) => ({
    name,
    ...(event && { event }),
    request: {
        method,
        header: buildHeaders(body.mode === 'formdata' ? null : 'application/json'),
        url: parseUrl(url),
        body,
        ...(description && { description })
    }
});

const del = (name, url, description) => ({
    name,
    request: {
        method: 'DELETE',
        header: buildHeaders(null),
        url: parseUrl(url),
        ...(description && { description })
    }
});

const statusToggle = (name, url, field = 'isActive', description) =>
    send(name, 'PATCH', url, jsonBody({ [field]: true }), {
        description: description || `Set ${field} to true or false (must be a real boolean, not a string).`
    });

// ---------------------------------------------------------------------------
// Sample rug-store data (matches scripts/seed-rug-store.js conventions)
// ---------------------------------------------------------------------------

const rugVariations = [
    {
        size: "5' x 8'",
        sizeEn: "5' x 8' (150×240 cm)",
        sizeAr: '٥×٨ قدم (١٥٠×٢٤٠ سم)',
        price: 4500,
        priceAfterDiscount: 3800,
        image: '/uploads/products/alhambra-5x8.jpg',
        stock: 8,
        sku: 'ALH-5X8-TER',
        isDefault: true
    },
    {
        size: "8' x 10'",
        sizeEn: "8' x 10' (240×300 cm)",
        sizeAr: '٨×١٠ قدم (٢٤٠×٣٠٠ سم)',
        price: 7900,
        priceAfterDiscount: 6900,
        image: '/uploads/products/alhambra-8x10.jpg',
        stock: 6,
        sku: 'ALH-8X10-TER',
        isDefault: false
    },
    {
        size: "9' x 12'",
        sizeEn: "9' x 12' (270×360 cm)",
        sizeAr: '٩×١٢ قدم (٢٧٠×٣٦٠ سم)',
        price: 10500,
        priceAfterDiscount: 9200,
        image: '/uploads/products/alhambra-9x12.jpg',
        stock: 4,
        sku: 'ALH-9X12-TER',
        isDefault: false
    }
];

const rugAttributes = {
    category: 'Rugs',
    brand: 'Dolabi',
    room: 'living-room',
    rooms: ['living-room', 'dining-room'],
    style: 'traditional',
    color: 'terracotta',
    colorEn: 'Terracotta & Rust',
    colorAr: 'قرميدي ونحاسي',
    colorCode: '#C86A4B',
    materialEn: '100% Pure New Zealand Wool',
    materialAr: 'صوف نيوزيلندي طبيعي 100%',
    weaveEn: 'Hand-Knotted (120 Knots/sq in)',
    weaveAr: 'عقد يدوي فاخر (120 عقدة/بوصة مربعة)',
    pileHeightEn: 'Medium Pile (14mm)',
    pileHeightAr: 'وبرة متوسطة (14 مم)',
    shape: 'rectangular'
};

const collection = {
    info: {
        _postman_id: 'dolabi-admin-collection-v3',
        name: 'Dolabi - Admin API',
        description:
            'Complete Postman Collection for the Dolabi marketplace Admin API (renting and selling occasion wear): Products with size variations, Orders, Inventory, Category Types, Categories (with their banners), Brands, Banners, Coupons, Shipping Methods, Gallery, Videos, Journal, Pages, and Users.\n\nGenerated by scripts/update-postman-admin.js — edit the script, not this file.',
        schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'
    },
    item: [
        // ================= AUTH =================
        {
            name: 'Auth',
            description: 'Admin authentication via Firebase Google Sign-In token.',
            item: [
                {
                    name: 'Google Login (Admin)',
                    event: [
                        {
                            listen: 'test',
                            script: {
                                type: 'text/javascript',
                                exec: [
                                    'const json = pm.response.json();',
                                    'if (json.token) {',
                                    "  pm.collectionVariables.set('adminToken', json.token);",
                                    "  console.log('✅ adminToken saved:', json.token);",
                                    '}'
                                ]
                            }
                        }
                    ],
                    request: {
                        method: 'POST',
                        header: buildHeaders('application/json', false),
                        url: parseUrl('{{baseUrl}}/api/v1/admin/auth/google'),
                        body: jsonBody({ firebaseIdToken: '{{firebaseIdToken}}' }),
                        description:
                            'Exchange a Firebase ID token (set {{firebaseIdToken}} first) for an admin JWT token. The token is saved automatically to {{adminToken}}.'
                    }
                }
            ]
        },

        // ================= PRODUCTS =================
        {
            name: 'Products',
            description:
                'Rug products with size variations (each size has its own price, discount price, image, stock and SKU) and rug attributes (room, style, color, material, weave, pile height, shape).',
            item: [
                get('Get All Products (Admin)', '{{baseUrl}}/api/v1/admin/products?page=1&limit=20&sort=-createdAt&lang={{lang}}', {
                    event: autoSelectFirstScript('productId', 'data.products'),
                    optionalQuery: [
                        { key: 'room', value: 'living-room' },
                        { key: 'style', value: 'traditional' },
                        { key: 'color', value: 'terracotta' },
                        { key: 'shape', value: 'rectangular' },
                        { key: 'isActive', value: 'true' },
                        { key: 'price[gte]', value: '1000' },
                        { key: 'price[lte]', value: '10000' }
                    ],
                    description: 'Paginated list of all products (active and inactive). Toggle the disabled query params to filter.'
                }),
                send(
                    'Create Rug with Size Variations (JSON)',
                    'POST',
                    '{{baseUrl}}/api/v1/admin/products',
                    jsonBody({
                        nameEn: 'Alhambra Hand-Knotted Wool Rug',
                        nameAr: 'سجادة الحمراء صوف معقودة يدوياً',
                        descriptionEn:
                            'Inspired by timeless Andalusian arabesques, featuring intricate motifs in warm rust and terracotta hues. Woven from 100% hand-spun New Zealand wool.',
                        descriptionAr:
                            'مستوحاة من الزخارف الأندلسية الخالدة، بتفاصيل دقيقة بتدرجات القرميدي والنحاسي الدافئ. محاكة يدوياً من صوف نيوزيلندي طبيعي 100%.',
                        ...rugAttributes,
                        coverImage: '/uploads/products/alhambra-cover.jpg',
                        images: ['/uploads/products/alhambra-1.jpg', '/uploads/products/alhambra-2.jpg'],
                        variations: rugVariations,
                        isFeatured: true,
                        isNewArrival: true,
                        isBestSeller: false,
                        isActive: true,
                        tags: ['wool', 'hand-knotted', 'traditional', 'terracotta', 'living-room']
                    }),
                    {
                        event: saveVarScript('productId', 'data.product._id'),
                        description:
                            'Create a rug with multiple sizes. price / priceAfterDiscount / stock / sizes are derived from the variations automatically (default variation = price, sum of variation stock = stock).'
                    }
                ),
                send(
                    'Create Rug with Size Variations (Multipart Form-Data & Images)',
                    'POST',
                    '{{baseUrl}}/api/v1/admin/products',
                    formBody([
                        text('nameEn', 'Atlas Moroccan Berber Rug'),
                        text('nameAr', 'سجادة أطلس بربرية مغربية'),
                        text('descriptionEn', 'Hand-woven Beni Ourain style rug with a plush shag pile and minimalist diamond pattern.'),
                        text('descriptionAr', 'سجادة منسوجة يدوياً على طراز بني ورين بوبر كثيف ونقشة معينات بسيطة.'),
                        text('category', 'Rugs'),
                        text('brand', 'Dolabi'),
                        text('room', 'bedroom'),
                        text('rooms', 'bedroom,living-room', 'Comma separated or JSON array'),
                        text('style', 'moroccan'),
                        text('color', 'cream'),
                        text('colorEn', 'Cream & Ivory'),
                        text('colorAr', 'كريمي وعاجي'),
                        text('colorCode', '#F4EFE6'),
                        text('materialEn', '100% Natural Sheep Wool'),
                        text('materialAr', 'صوف أغنام طبيعي 100%'),
                        text('weaveEn', 'Hand-Woven Shag'),
                        text('weaveAr', 'نسج يدوي بوبر كثيف'),
                        text('pileHeightEn', 'High Pile (30mm)'),
                        text('pileHeightAr', 'وبرة عالية (30 مم)'),
                        text('shape', 'rectangular', 'rectangular, round, runner, square, oval, other'),
                        file('coverImage', 'Main cover image'),
                        file('images', 'Additional gallery images (select multiple files)'),
                        text(
                            'variations',
                            JSON.stringify([
                                { size: "4' x 6'", sizeEn: "4' x 6' (120×180 cm)", sizeAr: '٤×٦ قدم (١٢٠×١٨٠ سم)', price: 3200, priceAfterDiscount: 2800, stock: 10, sku: 'ATL-4X6-CRM', isDefault: true },
                                { size: "6' x 9'", sizeEn: "6' x 9' (180×270 cm)", sizeAr: '٦×٩ قدم (١٨٠×٢٧٠ سم)', price: 5600, priceAfterDiscount: 4900, stock: 5, sku: 'ATL-6X9-CRM' }
                            ]),
                            'Variations JSON string'
                        ),
                        file('variation_0_image', "Image for variation 0 (4' x 6')"),
                        file('variation_1_image', "Image for variation 1 (6' x 9')"),
                        text('isFeatured', 'true'),
                        text('isNewArrival', 'true'),
                        text('isBestSeller', 'false'),
                        text('isActive', 'true'),
                        text('tags', 'wool,moroccan,shag,cream,bedroom', 'Comma separated or JSON array')
                    ]),
                    {
                        event: saveVarScript('productId', 'data.product._id'),
                        description:
                            'Create a rug with file uploads for the cover image, gallery images, and per-size images (variation_0_image, variation_1_image, ...).'
                    }
                ),
                send(
                    'Create Simple Rug (Without Variations)',
                    'POST',
                    '{{baseUrl}}/api/v1/admin/products',
                    jsonBody({
                        nameEn: 'Sahara Natural Jute Runner',
                        nameAr: 'سجادة ممر صحراء من الجوت الطبيعي',
                        descriptionEn: 'Hand-braided natural jute runner, perfect for hallways and entryways.',
                        descriptionAr: 'سجادة ممر مضفرة يدوياً من الجوت الطبيعي، مثالية للطرقات والمداخل.',
                        price: 1800,
                        priceAfterDiscount: 1500,
                        stock: 25,
                        category: 'Rugs',
                        brand: 'Dolabi',
                        room: 'hallway',
                        rooms: ['hallway'],
                        style: 'jute',
                        color: 'mustard',
                        colorEn: 'Mustard & Amber',
                        colorAr: 'خردلي وعنبري',
                        colorCode: '#D8973C',
                        materialEn: '100% Natural Jute',
                        materialAr: 'جوت طبيعي 100%',
                        weaveEn: 'Hand-Braided Flatweave',
                        weaveAr: 'نسج مسطح مضفر يدوياً',
                        pileHeightEn: 'Flat (5mm)',
                        pileHeightAr: 'مسطحة (5 مم)',
                        shape: 'runner',
                        sizes: ['Runner (80×300 cm)'],
                        coverImage: '/uploads/products/sahara-runner.jpg',
                        isFeatured: false,
                        isNewArrival: true,
                        isBestSeller: false,
                        isActive: true,
                        tags: ['jute', 'runner', 'natural', 'hallway']
                    }),
                    {
                        event: saveVarScript('productId', 'data.product._id'),
                        description: 'Create a single-size rug. price, stock and coverImage are required when there are no variations.'
                    }
                ),
                send(
                    'Create Rug with Colors & Color Images (Multipart Form-Data)',
                    'POST',
                    '{{baseUrl}}/api/v1/admin/products',
                    formBody([
                        text('nameEn', 'Nile Flatweave Cotton Rug'),
                        text('nameAr', 'سجادة النيل قطن منسوجة'),
                        text('descriptionEn', 'Reversible flatweave cotton rug available in several colours.'),
                        text('descriptionAr', 'سجادة قطن منسوجة بوجهين متوفرة بأكثر من لون.'),
                        text('price', '2400'),
                        text('stock', '30'),
                        text('category', 'Rugs'),
                        text('style', 'modern'),
                        text('shape', 'rectangular'),
                        text(
                            'colors',
                            JSON.stringify([
                                { color: 'navy', colorEn: 'Navy Blue', colorAr: 'كحلي', colorCode: '#1F2A44', isDefault: true },
                                { color: 'sage', colorEn: 'Sage Green', colorAr: 'أخضر زيتي', colorCode: '#9CAF88' }
                            ]),
                            'Colors JSON string. color = key used in ?color= filters; colorEn / colorAr = display names'
                        ),
                        file('color_0_images', 'Images for color 0 (navy) — select one or more files'),
                        file('color_1_images', 'Images for color 1 (sage) — select one or more files'),
                        file('coverImage', 'Optional. If omitted, the first image of the default color is used')
                    ]),
                    {
                        event: saveVarScript('productId', 'data.product._id'),
                        description:
                            'Each color has its own images. Upload them with color_<index>_images (or colors[<index>][images]). The default color (isDefault, else the first) fills the product color fields and the cover image when they are not sent.'
                    }
                ),
                get('Get Product By Id (Admin)', '{{baseUrl}}/api/v1/admin/products/{{productId}}?lang={{lang}}', {
                    description: 'Full product details including all variations, prices and stock.'
                }),
                send(
                    'Update Product (JSON)',
                    'PUT',
                    '{{baseUrl}}/api/v1/admin/products/{{productId}}',
                    jsonBody({
                        nameEn: 'Alhambra Hand-Knotted Wool Rug (Updated)',
                        nameAr: 'سجادة الحمراء صوف معقودة يدوياً (محدثة)',
                        rooms: ['living-room', 'dining-room', 'office'],
                        colorEn: 'Terracotta & Rust',
                        colorAr: 'قرميدي ونحاسي',
                        variations: [
                            { ...rugVariations[0], price: 4700, priceAfterDiscount: 3950, stock: 12 },
                            { ...rugVariations[1], price: 8100, priceAfterDiscount: 7100, stock: 9 }
                        ],
                        isFeatured: true
                    }),
                    { description: 'Update any product field. Sending variations replaces the whole variations array.' }
                ),
                send(
                    'Update Product (with Images - Multipart Form-Data)',
                    'PUT',
                    '{{baseUrl}}/api/v1/admin/products/{{productId}}',
                    formBody([
                        text('nameEn', 'Alhambra Hand-Knotted Wool Rug'),
                        text('style', 'traditional'),
                        file('coverImage', 'New cover image (optional, replaces the old file)'),
                        file('images', 'New gallery images (optional, replaces all old gallery images)'),
                        text(
                            'variations',
                            JSON.stringify([
                                { size: "5' x 8'", sizeEn: "5' x 8' (150×240 cm)", sizeAr: '٥×٨ قدم (١٥٠×٢٤٠ سم)', price: 4500, stock: 8, isDefault: true },
                                { size: "8' x 10'", sizeEn: "8' x 10' (240×300 cm)", sizeAr: '٨×١٠ قدم (٢٤٠×٣٠٠ سم)', price: 7900, stock: 6 }
                            ])
                        ),
                        file('variation_0_image', "New image for 5' x 8'"),
                        file('variation_1_image', "New image for 8' x 10'")
                    ]),
                    { description: 'Update a product with new images and updated variations.' }
                ),
                send(
                    'Update Product Colors (Multipart Form-Data)',
                    'PUT',
                    '{{baseUrl}}/api/v1/admin/products/{{productId}}',
                    formBody([
                        text(
                            'colors',
                            JSON.stringify([
                                { _id: '{{productColorId}}', color: 'navy', colorEn: 'Navy Blue', colorAr: 'كحلي', colorCode: '#1F2A44', isDefault: true },
                                { color: 'ruby', colorEn: 'Ruby Red', colorAr: 'أحمر ياقوتي', colorCode: '#9B1B30' }
                            ]),
                            'Sending colors replaces the whole list. A color with its _id and no images keeps its current images.'
                        ),
                        file('color_1_images', 'Images for the new color (ruby)')
                    ]),
                    {
                        description:
                            'To keep some images and add new ones, send "images": ["/uploads/products/old.jpg"] inside the color and upload the new files too. Image files of removed colors are deleted.'
                    }
                ),
                statusToggle('Change Product Status', '{{baseUrl}}/api/v1/admin/products/{{productId}}/status', 'isActive', 'Show / hide the product on the storefront.'),
                statusToggle('Toggle Best Seller', '{{baseUrl}}/api/v1/admin/products/{{productId}}/best-seller', 'isBestSeller'),
                statusToggle('Toggle New Arrival', '{{baseUrl}}/api/v1/admin/products/{{productId}}/new-arrival', 'isNewArrival'),
                statusToggle('Toggle Featured', '{{baseUrl}}/api/v1/admin/products/{{productId}}/featured', 'isFeatured'),
                del('Delete Product', '{{baseUrl}}/api/v1/admin/products/{{productId}}', 'Delete a product and its cover, gallery and variation image files.')
            ]
        },

        // ================= ORDERS =================
        {
            name: 'Orders',
            description: 'Manage customer orders, statuses, shipping tracking, cancellation, and refunds.',
            item: [
                get('Get All Orders (Admin)', '{{baseUrl}}/api/v1/admin/orders?page=1&limit=20&sort=-createdAt&lang={{lang}}', {
                    event: autoSelectFirstScript('orderId', 'data.orders'),
                    optionalQuery: [
                        { key: 'orderStatus', value: 'Pending' },
                        { key: 'paymentStatus', value: 'Unpaid' }
                    ],
                    description: 'Paginated orders list. Toggle orderStatus / paymentStatus to filter.'
                }),
                get('Get Order By Id (Admin)', '{{baseUrl}}/api/v1/admin/orders/{{orderId}}?lang={{lang}}', {
                    description: 'Single order details including customer, shipping address and purchased size items.'
                }),
                send('Update Order Status', 'PATCH', '{{baseUrl}}/api/v1/admin/orders/{{orderId}}/status', jsonBody({ orderStatus: 'Processing' }), {
                    description: 'Allowed values: Pending, Confirmed, Processing, Packed, Shipped, Out For Delivery, Delivered, Cancelled, Refunded'
                }),
                send(
                    'Assign Shipping / Tracking Number',
                    'PATCH',
                    '{{baseUrl}}/api/v1/admin/orders/{{orderId}}/shipping',
                    jsonBody({ trackingNumber: 'BSTA-EG-99887766' }),
                    { description: 'Assign a courier tracking number. Also sets orderStatus to Shipped.' }
                ),
                send('Cancel Order (Admin)', 'PATCH', '{{baseUrl}}/api/v1/admin/orders/{{orderId}}/cancel', jsonBody({ reason: 'Cancelled by admin / customer request' }), {
                    description: 'Cancel an order with a recorded reason.'
                }),
                send('Refund Order (Admin)', 'PATCH', '{{baseUrl}}/api/v1/admin/orders/{{orderId}}/refund', jsonBody({ reason: 'Customer returned the rug in original condition' }), {
                    description: 'Refund an order. Only allowed when orderStatus is Delivered or Cancelled.'
                })
            ]
        },

        // ================= INVENTORY =================
        {
            name: 'Inventory',
            description: 'Warehouse stock tracking, low stock alerts, stock increments/decrements, and audit history.',
            item: [
                get('Get All Inventory', '{{baseUrl}}/api/v1/admin/inventory?page=1&limit=20&lang={{lang}}', {
                    description: 'Inventory list with populated product names, categories and cover images.'
                }),
                get('Get Low Stock Products', '{{baseUrl}}/api/v1/admin/inventory/low-stock?lang={{lang}}', {
                    description: 'Products at or below their low stock threshold.'
                }),
                get('Get Product Inventory Record', '{{baseUrl}}/api/v1/admin/inventory/{{productId}}?lang={{lang}}'),
                send('Set Product Stock', 'PATCH', '{{baseUrl}}/api/v1/admin/inventory/{{productId}}', jsonBody({ quantity: 120, note: 'Direct warehouse stock recount' }), {
                    description: 'Set stock to an exact quantity (number >= 0).'
                }),
                send('Increase Product Stock', 'PATCH', '{{baseUrl}}/api/v1/admin/inventory/{{productId}}/increase', jsonBody({ quantity: 30, note: 'Received new batch from supplier' }), {
                    description: 'Increase stock by quantity (number > 0).'
                }),
                send('Decrease Product Stock', 'PATCH', '{{baseUrl}}/api/v1/admin/inventory/{{productId}}/decrease', jsonBody({ quantity: 5, note: 'Damaged rugs removed from inventory' }), {
                    description: 'Decrease stock by quantity (number > 0, cannot exceed current stock).'
                }),
                get('Get Inventory History', '{{baseUrl}}/api/v1/admin/inventory/history/{{productId}}?lang={{lang}}', {
                    description: 'Audit log of all stock changes (set, increase, decrease).'
                })
            ]
        },

        // ================= CATEGORY TYPES =================
        {
            name: 'Category Types',
            description:
                'Types of categories (e.g. room, size, style, color, or any new type you add). Each type lists the extra fields its categories need:\n- image, colorCode, dimensions, shape\n- required: true = must be sent when creating a category of this type.\nThe type key (e.g. "size") is what you send as `type` when creating a category. It cannot be changed after creation.\nDefault types (general, room, size, style, color) are created automatically on first server start.',
            item: [
                get('Get Available Fields', '{{baseUrl}}/api/v1/admin/category-types/fields', {
                    description: 'Fields a category type can ask for, with input type and labels (use it to build the admin form).'
                }),
                get('Get All Category Types', '{{baseUrl}}/api/v1/admin/category-types?lang={{lang}}', {
                    event: [
                        {
                            listen: 'test',
                            script: {
                                type: 'text/javascript',
                                exec: [
                                    'const json = pm.response.json();',
                                    'const first = json?.data?.categoryTypes?.[0];',
                                    'if (first?._id) {',
                                    "    pm.collectionVariables.set('categoryTypeId', first._id);",
                                    "    pm.collectionVariables.set('categoryTypeKey', first.key);",
                                    "    console.log('✅ categoryType auto-selected:', first.key);",
                                    '}'
                                ]
                            }
                        }
                    ],
                    optionalQuery: [{ key: 'isActive', value: 'true' }],
                    description: 'All types with their fields and how many categories use each one.'
                }),
                send(
                    'Add Type Category',
                    'POST',
                    '{{baseUrl}}/api/v1/admin/category-types',
                    jsonBody({
                        key: 'material',
                        nameEn: 'Shop by Material',
                        nameAr: 'تسوق حسب الخامة',
                        order: 5,
                        isActive: true,
                        fields: [
                            { name: 'image', required: true }
                        ]
                    }),
                    {
                        event: [
                            {
                                listen: 'test',
                                script: {
                                    type: 'text/javascript',
                                    exec: [
                                        'const json = pm.response.json();',
                                        'const t = json?.data?.categoryType;',
                                        'if (t?._id) {',
                                        "    pm.collectionVariables.set('categoryTypeId', t._id);",
                                        "    pm.collectionVariables.set('categoryTypeKey', t.key);",
                                        "    console.log('✅ categoryType saved:', t.key);",
                                        '}'
                                    ]
                                }
                            }
                        ],
                        description:
                            'Add a new category type. key: lowercase English letters, numbers and dashes (generated from nameEn if omitted). fields: which category fields this type uses and which are required.\nExamples:\n- size: [{"name":"dimensions","required":true},{"name":"shape","required":true},{"name":"image","required":false}]\n- color: [{"name":"colorCode","required":true},{"name":"image","required":false}]'
                    }
                ),
                get('Get Category Type By Id', '{{baseUrl}}/api/v1/admin/category-types/{{categoryTypeId}}?lang={{lang}}'),
                send(
                    'Update Category Type',
                    'PUT',
                    '{{baseUrl}}/api/v1/admin/category-types/{{categoryTypeId}}',
                    jsonBody({
                        nameEn: 'Shop by Material',
                        nameAr: 'تسوق حسب الخامة',
                        fields: [
                            { name: 'image', required: true },
                            { name: 'colorCode', required: false }
                        ]
                    }),
                    { description: 'Update name, order or fields. Sending fields replaces the whole list. key cannot be changed.' }
                ),
                statusToggle('Change Category Type Status', '{{baseUrl}}/api/v1/admin/category-types/{{categoryTypeId}}/status', 'isActive', 'Inactive types cannot be used for new categories.'),
                del('Delete Category Type', '{{baseUrl}}/api/v1/admin/category-types/{{categoryTypeId}}', 'Only allowed when no category uses this type.')
            ]
        },

        // ================= CATEGORIES =================
        {
            name: 'Categories',
            description:
                'Rug store sections. Pick the category type with `type` (a key from Category Types), then send the fields that type asks for:\n- room / style / general: image\n- size: dimensions + shape (image optional)\n- color: colorCode (image optional)\nFields the type does not use are ignored, and empty values are ignored.',
            item: [
                get('Get All Categories (Admin)', '{{baseUrl}}/api/v1/admin/categories?lang={{lang}}', {
                    event: autoSelectFirstScript('categoryId', 'data.categories'),
                    optionalQuery: [
                        { key: 'type', value: '{{categoryTypeKey}}', description: 'Category type key' },
                        { key: 'isActive', value: 'true' },
                        { key: 'isFeaturedOnHome', value: 'true' },
                        { key: 'sort', value: 'order' }
                    ],
                    description: 'Paginated list of all categories (active and inactive).'
                }),
                get('Get Categories Grouped By Section (Admin)', '{{baseUrl}}/api/v1/admin/categories/by-type', {
                    description: 'All categories grouped by type. `sections` lists every type with its categories; rooms / sizes / styles / colors / general are kept for existing dashboards.'
                }),
                get('Get Category Types (For Create Category)', '{{baseUrl}}/api/v1/admin/categories/types', {
                    description: 'Active category types only (key, nameEn, nameAr, fields) to fill the type dropdown when creating a category. Send the chosen `key` as `type`, and show the inputs listed in `fields`.'
                }),
                send(
                    'Create Category',
                    'POST',
                    '{{baseUrl}}/api/v1/admin/categories',
                    formBody([
                        text('nameEn', "5' x 8' (150×240 cm)"),
                        text('nameAr', '٥×٨ قدم (١٥٠×٢٤٠ سم)'),
                        text('type', 'size', 'Category type key, e.g. general, room, size, style, color, or {{categoryTypeKey}}'),
                        text('dimensions', "5'x8'", 'Used by: size'),
                        text('shape', 'rectangular', 'Used by: size — rectangular, round, runner, square, oval, other'),
                        text('colorCode', '#264E36', 'Used by: color — hex value'),
                        file('image', 'Required by: general, room, style. Optional for: size, color'),
                        text('order', '1'),
                        text('isFeaturedOnHome', 'true'),
                        text('isActive', 'true')
                    ]),
                    {
                        event: saveVarScript('categoryId', 'data.category._id'),
                        description:
                            'One request for every category type. Change `type` and fill the fields that type needs; fields that do not belong to the type are dropped automatically. If a required field is missing the response lists it.'
                    }
                ),
                get('Get Category By Id (Admin)', '{{baseUrl}}/api/v1/admin/categories/{{categoryId}}?lang={{lang}}'),
                send(
                    'Update Category',
                    'PUT',
                    '{{baseUrl}}/api/v1/admin/categories/{{categoryId}}',
                    formBody([
                        text('nameEn', "5' x 8' Rectangular"),
                        text('nameAr', '٥×٨ قدم مستطيل'),
                        { ...text('type', 'color', 'Change the type (optional); the new type required fields must be sent'), disabled: true },
                        text('dimensions', "5'x8'"),
                        { ...text('colorCode', '#264E36'), disabled: true },
                        text('order', '2'),
                        text('isFeaturedOnHome', 'true'),
                        text('isActive', 'true'),
                        file('image', 'New image (optional)')
                    ]),
                    { description: 'Send only the fields you want to change. Changing a name regenerates the slug.' }
                ),
                statusToggle('Change Category Status', '{{baseUrl}}/api/v1/admin/categories/{{categoryId}}/status'),
                statusToggle('Toggle Category Featured on Home', '{{baseUrl}}/api/v1/admin/categories/{{categoryId}}/featured-home', 'isFeaturedOnHome'),
                get('Get Category Banners', '{{baseUrl}}/api/v1/admin/categories/{{categoryId}}/banners?lang={{lang}}', {
                    optionalQuery: [{ key: 'isActive', value: 'true' }],
                    description: 'All banners linked to this category.'
                }),
                send(
                    'Add Banner to Category',
                    'POST',
                    '{{baseUrl}}/api/v1/admin/categories/{{categoryId}}/banners',
                    formBody([
                        text('titleEn', 'Living Room Rugs'),
                        text('titleAr', 'سجاد غرفة المعيشة'),
                        text('subtitleEn', 'Soft wool rugs for the heart of your home.'),
                        text('subtitleAr', 'سجاد صوف ناعم لقلب منزلك.'),
                        text('type', 'single', 'Optional, default single'),
                        text('position', 'CATEGORY_PAGE', 'Optional, default CATEGORY_PAGE'),
                        text('link', '/products?room=living-room'),
                        text('order', '1'),
                        file('image', 'Desktop banner image (required)'),
                        file('mobileImage', 'Mobile banner image (optional)')
                    ]),
                    {
                        event: saveVarScript('bannerId', 'data.banner._id'),
                        description: 'Create a banner already linked to this category. The storefront returns it in GET /api/v1/categories/slug/:slug and GET /api/v1/banners?category=.'
                    }
                ),
                del('Delete Category', '{{baseUrl}}/api/v1/admin/categories/{{categoryId}}', 'Banners linked to the category are kept but unlinked (category = null).')
            ]
        },

        // ================= BRANDS =================
        {
            name: 'Brands',
            description: 'Rug brands and manufacturers.',
            item: [
                get('Get All Brands (Admin)', '{{baseUrl}}/api/v1/admin/brands?lang={{lang}}', {
                    event: autoSelectFirstScript('brandId', 'data.brands')
                }),
                send(
                    'Create Brand',
                    'POST',
                    '{{baseUrl}}/api/v1/admin/brands',
                    formBody([
                        text('nameEn', 'Dolabi Atelier'),
                        text('nameAr', 'أتيليه دولابي'),
                        text('descriptionEn', 'In-house collection of hand-knotted and hand-woven rugs.'),
                        text('descriptionAr', 'مجموعة دولابي الخاصة من السجاد المعقود والمنسوج يدوياً.'),
                        text('isActive', 'true'),
                        file('logo', 'Required')
                    ]),
                    { event: saveVarScript('brandId', 'data.brand._id') }
                ),
                get('Get Brand By Id (Admin)', '{{baseUrl}}/api/v1/admin/brands/{{brandId}}?lang={{lang}}'),
                send(
                    'Update Brand',
                    'PUT',
                    '{{baseUrl}}/api/v1/admin/brands/{{brandId}}',
                    formBody([
                        text('nameEn', 'Dolabi Atelier'),
                        text('nameAr', 'أتيليه دولابي'),
                        text('descriptionEn', 'Handcrafted rugs made by master weavers.'),
                        text('descriptionAr', 'سجاد مصنوع يدوياً على أيدي أمهر النساجين.'),
                        file('logo', 'New logo (optional)')
                    ])
                ),
                statusToggle('Change Brand Status', '{{baseUrl}}/api/v1/admin/brands/{{brandId}}/status'),
                del('Delete Brand', '{{baseUrl}}/api/v1/admin/brands/{{brandId}}')
            ]
        },

        // ================= BANNERS =================
        {
            name: 'Banners',
            description:
                'Homepage sliders, promotional banners, and scheduling.\ntype: slider | single | offer | advertisement\nposition: HOME_HERO | HOME_TOP | HOME_MIDDLE | HOME_BOTTOM | CATEGORY_PAGE | PRODUCT_PAGE | OFFER_PAGE\ncategory: optional category id. Send an empty value to unlink.',
            item: [
                get('Get All Banners (Admin)', '{{baseUrl}}/api/v1/admin/banners?lang={{lang}}', {
                    event: autoSelectFirstScript('bannerId', 'data.banners'),
                    optionalQuery: [
                        { key: 'position', value: 'HOME_HERO' },
                        { key: 'type', value: 'single' },
                        { key: 'category', value: '{{categoryId}}', description: 'Category id, or "none" for banners without a category' },
                        { key: 'isActive', value: 'true' }
                    ]
                }),
                send(
                    'Create Banner',
                    'POST',
                    '{{baseUrl}}/api/v1/admin/banners',
                    formBody([
                        text('titleEn', 'SOFT TEXTURES, CALM HOMES.'),
                        text('titleAr', 'خامات ناعمة، منازل هادئة ومريحة.'),
                        text('subtitleEn', 'Modern rugs designed for every living space.'),
                        text('subtitleAr', 'سجاد عصري مصمم لكل زاوية في منزلك.'),
                        text('type', 'single', 'slider, single, offer, advertisement'),
                        text('position', 'HOME_HERO', 'HOME_HERO, HOME_TOP, HOME_MIDDLE, HOME_BOTTOM, CATEGORY_PAGE, PRODUCT_PAGE, OFFER_PAGE'),
                        text('link', '/products?room=living-room'),
                        { ...text('category', '{{categoryId}}', 'Optional: link the banner to a category'), disabled: true },
                        text('order', '1'),
                        text('isActive', 'true'),
                        text('startDate', '2026-11-01T00:00:00.000Z', 'Optional'),
                        text('endDate', '2027-01-31T23:59:59.000Z', 'Optional, must be after startDate'),
                        file('image', 'Desktop banner image (required)'),
                        file('mobileImage', 'Mobile banner image (optional)')
                    ]),
                    { event: saveVarScript('bannerId', 'data.banner._id') }
                ),
                get('Get Banner By Id (Admin)', '{{baseUrl}}/api/v1/admin/banners/{{bannerId}}?lang={{lang}}'),
                send(
                    'Update Banner',
                    'PUT',
                    '{{baseUrl}}/api/v1/admin/banners/{{bannerId}}',
                    formBody([
                        text('titleEn', 'FIND THE RIGHT RUG FOR EVERY SEASON'),
                        text('titleAr', 'اعثر على السجادة المثالية لكل فصل'),
                        text('subtitleEn', 'Explore warm palettes and insulating natural wool textures.'),
                        text('subtitleAr', 'استكشف التشكيلات الدافئة وأنسجة الصوف الطبيعية.'),
                        text('link', '/products?style=traditional'),
                        text('position', 'HOME_TOP'),
                        { ...text('category', '{{categoryId}}', 'Category id to link, or empty to unlink'), disabled: true },
                        file('image', 'New desktop image (optional)'),
                        file('mobileImage', 'New mobile image (optional)')
                    ])
                ),
                statusToggle('Change Banner Status', '{{baseUrl}}/api/v1/admin/banners/{{bannerId}}/status'),
                send(
                    'Reorder Banners',
                    'PATCH',
                    '{{baseUrl}}/api/v1/admin/banners/reorder',
                    jsonBody({ position: 'HOME_HERO', orderedIds: ['{{bannerId}}'] }),
                    { description: 'Reorder banners inside one position or one category (send position and/or category). orderedIds = banner ids in the new order (index becomes order).' }
                ),
                send(
                    'Schedule Banner',
                    'PATCH',
                    '{{baseUrl}}/api/v1/admin/banners/{{bannerId}}/schedule',
                    jsonBody({ startDate: '2026-11-01T00:00:00.000Z', endDate: '2027-01-31T23:59:59.000Z' }),
                    { description: 'Set startDate and/or endDate. endDate must be after startDate.' }
                ),
                del('Delete Banner', '{{baseUrl}}/api/v1/admin/banners/{{bannerId}}')
            ]
        },

        // ================= COUPONS =================
        {
            name: 'Coupons',
            description: 'Discount codes. discountType: percentage | fixed.',
            item: [
                get('Get All Coupons (Admin)', '{{baseUrl}}/api/v1/admin/coupons?lang={{lang}}', {
                    event: autoSelectFirstScript('couponId', 'data.coupons')
                }),
                send(
                    'Create Coupon',
                    'POST',
                    '{{baseUrl}}/api/v1/admin/coupons',
                    jsonBody({
                        code: 'TEBA15',
                        discountType: 'percentage',
                        discountValue: 15,
                        minimumOrder: 2000,
                        maximumDiscount: 1000,
                        usageLimit: 200,
                        startDate: '2026-11-01T00:00:00.000Z',
                        expireDate: '2027-12-31T23:59:59.000Z',
                        isActive: true,
                        descriptionEn: '15% off all rugs',
                        descriptionAr: 'خصم 15% على جميع السجاد'
                    }),
                    {
                        event: saveVarScript('couponId', 'data.coupon._id'),
                        description: 'minimumOrder = minimum cart total; maximumDiscount = cap for percentage discounts (null = no cap); usageLimit null = unlimited.'
                    }
                ),
                get('Get Coupon By Id (Admin)', '{{baseUrl}}/api/v1/admin/coupons/{{couponId}}?lang={{lang}}'),
                send(
                    'Update Coupon',
                    'PATCH',
                    '{{baseUrl}}/api/v1/admin/coupons/{{couponId}}',
                    jsonBody({ discountValue: 20, minimumOrder: 3000, maximumDiscount: 1500, usageLimit: 300, expireDate: '2027-12-31T23:59:59.000Z' })
                ),
                statusToggle('Change Coupon Status', '{{baseUrl}}/api/v1/admin/coupons/{{couponId}}/status'),
                del('Delete Coupon', '{{baseUrl}}/api/v1/admin/coupons/{{couponId}}')
            ]
        },

        // ================= SHIPPING METHODS =================
        {
            name: 'Shipping Methods',
            description: 'Delivery options, costs, and estimated arrival windows (estimatedDays max 20 characters).',
            item: [
                get('Get All Shipping Methods (Admin)', '{{baseUrl}}/api/v1/admin/shipping-methods?lang={{lang}}', {
                    event: autoSelectFirstScript('shippingMethodId', 'data.methods')
                }),
                send(
                    'Create Shipping Method',
                    'POST',
                    '{{baseUrl}}/api/v1/admin/shipping-methods',
                    jsonBody({
                        nameEn: 'Express Courier Delivery',
                        nameAr: 'توصيل سريع عبر المندوب',
                        cost: 50,
                        estimatedDaysEn: '1-2 business days',
                        estimatedDaysAr: '1-2 يوم عمل',
                        descriptionEn: 'Fast doorstep delivery across Cairo and Giza',
                        descriptionAr: 'شحن مباشر وسريع حتى باب المنزل في القاهرة والجيزة',
                        isActive: true
                    }),
                    { event: saveVarScript('shippingMethodId', 'data.method._id') }
                ),
                get('Get Shipping Method By Id (Admin)', '{{baseUrl}}/api/v1/admin/shipping-methods/{{shippingMethodId}}?lang={{lang}}'),
                send(
                    'Update Shipping Method',
                    'PATCH',
                    '{{baseUrl}}/api/v1/admin/shipping-methods/{{shippingMethodId}}',
                    jsonBody({ cost: 60, estimatedDaysEn: '1-3 business days', estimatedDaysAr: '1-3 أيام عمل' })
                ),
                statusToggle('Change Shipping Method Status', '{{baseUrl}}/api/v1/admin/shipping-methods/{{shippingMethodId}}/status'),
                del('Delete Shipping Method', '{{baseUrl}}/api/v1/admin/shipping-methods/{{shippingMethodId}}')
            ]
        },

        // ================= GALLERY =================
        {
            name: 'Gallery',
            description: 'Lookbook / room-setting photos. Each item is an image with an order.',
            item: [
                get('Get All Gallery (Admin)', '{{baseUrl}}/api/v1/admin/gallery?lang={{lang}}', {
                    event: autoSelectFirstScript('galleryId', 'data.gallery')
                }),
                send(
                    'Create Gallery Item',
                    'POST',
                    '{{baseUrl}}/api/v1/admin/gallery',
                    formBody([text('order', '1'), text('isActive', 'true'), file('image', 'Required')]),
                    { event: saveVarScript('galleryId', 'data.gallery._id') }
                ),
                get('Get Gallery Item By Id (Admin)', '{{baseUrl}}/api/v1/admin/gallery/{{galleryId}}?lang={{lang}}'),
                send(
                    'Update Gallery Item',
                    'PUT',
                    '{{baseUrl}}/api/v1/admin/gallery/{{galleryId}}',
                    formBody([text('order', '2'), file('image', 'New image (optional)')])
                ),
                statusToggle('Change Gallery Status', '{{baseUrl}}/api/v1/admin/gallery/{{galleryId}}/status'),
                send(
                    'Reorder Gallery',
                    'PATCH',
                    '{{baseUrl}}/api/v1/admin/gallery/reorder',
                    jsonBody({ orderedIds: ['{{galleryId}}'] }),
                    { description: 'orderedIds = gallery item ids in the new order (index becomes order).' }
                ),
                del('Delete Gallery Item', '{{baseUrl}}/api/v1/admin/gallery/{{galleryId}}')
            ]
        },

        // ================= VIDEOS =================
        {
            name: 'Videos',
            description:
                'Videos shown on the website (home page `videos` section and GET /api/v1/videos). Upload a video file (MP4, WebM, OGG, MOV, max 100 MB) or send a link (e.g. YouTube) in `video`. Thumbnail is an optional image.',
            item: [
                get('Get All Videos (Admin)', '{{baseUrl}}/api/v1/admin/videos?lang={{lang}}', {
                    event: autoSelectFirstScript('videoId', 'data.videos'),
                    optionalQuery: [
                        { key: 'isActive', value: 'true' },
                        { key: 'sort', value: 'order' }
                    ]
                }),
                send(
                    'Upload Video',
                    'POST',
                    '{{baseUrl}}/api/v1/admin/videos',
                    formBody([
                        text('titleEn', 'How Our Rugs Are Hand-Knotted'),
                        text('titleAr', 'إزاي بيتعمل السجاد المعقود يدوياً'),
                        text('descriptionEn', 'A look inside the workshop.'),
                        text('descriptionAr', 'جولة داخل الورشة.'),
                        file('video', 'Video file (MP4, WebM, OGG, MOV — max 100 MB)'),
                        file('thumbnail', 'Thumbnail image (optional)'),
                        text('link', '/products?style=traditional', 'Optional: where the video links to'),
                        text('order', '1'),
                        text('isActive', 'true')
                    ]),
                    { event: saveVarScript('videoId', 'data.video._id') }
                ),
                send(
                    'Add Video by Link',
                    'POST',
                    '{{baseUrl}}/api/v1/admin/videos',
                    jsonBody({
                        titleEn: 'Choosing the Right Rug Size',
                        titleAr: 'إزاي تختار مقاس السجادة المناسب',
                        video: 'https://www.youtube.com/watch?v=VIDEO_ID',
                        order: 2,
                        isActive: true
                    }),
                    {
                        event: saveVarScript('videoId', 'data.video._id'),
                        description: 'Use an external link instead of uploading a file.'
                    }
                ),
                get('Get Video By Id (Admin)', '{{baseUrl}}/api/v1/admin/videos/{{videoId}}?lang={{lang}}'),
                send(
                    'Update Video',
                    'PUT',
                    '{{baseUrl}}/api/v1/admin/videos/{{videoId}}',
                    formBody([
                        text('titleEn', 'Inside the Dolabi Workshop'),
                        text('titleAr', 'داخل ورشة دولابي'),
                        file('video', 'New video file (optional, replaces the old file)'),
                        file('thumbnail', 'New thumbnail (optional)')
                    ])
                ),
                statusToggle('Change Video Status', '{{baseUrl}}/api/v1/admin/videos/{{videoId}}/status'),
                send(
                    'Reorder Videos',
                    'PATCH',
                    '{{baseUrl}}/api/v1/admin/videos/reorder',
                    jsonBody({ orderedIds: ['{{videoId}}'] }),
                    { description: 'orderedIds = video ids in the new order (index becomes order).' }
                ),
                del('Delete Video', '{{baseUrl}}/api/v1/admin/videos/{{videoId}}', 'Deletes the video and its uploaded files.')
            ]
        },

        // ================= JOURNAL =================
        {
            name: 'Journal',
            description: 'Articles, rug care guides, and styling blog entries.',
            item: [
                get('Get All Journals (Admin)', '{{baseUrl}}/api/v1/admin/journal?lang={{lang}}', {
                    event: autoSelectFirstScript('journalId', 'data.journals')
                }),
                send(
                    'Create Journal Article',
                    'POST',
                    '{{baseUrl}}/api/v1/admin/journal',
                    formBody([
                        text('titleEn', 'How to Choose the Right Rug Size for Your Living Room'),
                        text('titleAr', 'كيف تختار مقاس السجادة المناسب لغرفة المعيشة'),
                        text('descriptionEn', 'A simple guide to measuring your space and placing furniture on or around your rug.'),
                        text('descriptionAr', 'دليل بسيط لقياس المساحة وتوزيع الأثاث على السجادة أو حولها.'),
                        text('order', '1'),
                        text('isActive', 'true'),
                        file('image', 'Required')
                    ]),
                    { event: saveVarScript('journalId', 'data.journal._id') }
                ),
                get('Get Journal By Id (Admin)', '{{baseUrl}}/api/v1/admin/journal/{{journalId}}?lang={{lang}}'),
                send(
                    'Update Journal Article',
                    'PUT',
                    '{{baseUrl}}/api/v1/admin/journal/{{journalId}}',
                    formBody([
                        text('titleEn', 'Rug Size Guide: Living Room Edition'),
                        text('titleAr', 'دليل مقاسات السجاد: غرفة المعيشة'),
                        text('descriptionEn', 'Updated guide with layouts for small and large living rooms.'),
                        text('descriptionAr', 'دليل محدث بتوزيعات للغرف الصغيرة والكبيرة.'),
                        file('image', 'New image (optional)')
                    ])
                ),
                statusToggle('Change Journal Status', '{{baseUrl}}/api/v1/admin/journal/{{journalId}}/status'),
                send(
                    'Reorder Journals',
                    'PATCH',
                    '{{baseUrl}}/api/v1/admin/journal/reorder',
                    jsonBody({ orderedIds: ['{{journalId}}'] }),
                    { description: 'orderedIds = journal ids in the new order (index becomes order).' }
                ),
                del('Delete Journal Article', '{{baseUrl}}/api/v1/admin/journal/{{journalId}}')
            ]
        },

        // ================= PAGES =================
        {
            name: 'Pages',
            description: 'Static CMS pages. slug must be one of: about, contact, privacy-policy (each slug can exist only once).',
            item: [
                get('Get All Pages (Admin)', '{{baseUrl}}/api/v1/admin/pages?lang={{lang}}', {
                    event: autoSelectFirstScript('pageId', 'data.pages')
                }),
                send(
                    'Create About Page',
                    'POST',
                    '{{baseUrl}}/api/v1/admin/pages',
                    jsonBody({
                        slug: 'about',
                        titleEn: 'About Dolabi',
                        titleAr: 'عن دولابي',
                        subtitleEn: 'Rugs crafted for calm, beautiful homes',
                        subtitleAr: 'سجاد مصنوع لبيوت هادئة وجميلة',
                        contentEn: 'Dolabi curates hand-knotted, hand-woven and modern rugs made from natural fibers for every room.',
                        contentAr: 'تقدم دولابي تشكيلة مختارة من السجاد المعقود والمنسوج يدوياً والسجاد العصري من ألياف طبيعية لكل غرفة.',
                        isActive: true
                    }),
                    { event: saveVarScript('pageId', 'data.page._id') }
                ),
                send(
                    'Create Contact Page',
                    'POST',
                    '{{baseUrl}}/api/v1/admin/pages',
                    jsonBody({
                        slug: 'contact',
                        titleEn: 'Contact Us',
                        titleAr: 'تواصل معنا',
                        subtitleEn: 'We are happy to help you find the perfect rug',
                        subtitleAr: 'يسعدنا مساعدتك في اختيار السجادة المثالية',
                        contentEn: 'Reach us by phone, email, or visit our showroom.',
                        contentAr: 'تواصل معنا عبر الهاتف أو البريد الإلكتروني أو قم بزيارة معرضنا.',
                        email: 'support@dolabi.com',
                        phone: '+201000000000',
                        addressEn: '90th Street, New Cairo, Cairo, Egypt',
                        addressAr: 'شارع التسعين، القاهرة الجديدة، القاهرة، مصر',
                        isActive: true
                    }),
                    { event: saveVarScript('pageId', 'data.page._id') }
                ),
                send(
                    'Create Privacy Policy Page',
                    'POST',
                    '{{baseUrl}}/api/v1/admin/pages',
                    jsonBody({
                        slug: 'privacy-policy',
                        titleEn: 'Privacy Policy',
                        titleAr: 'سياسة الخصوصية',
                        contentEn: 'We only collect the data needed to process your orders and never share it with third parties.',
                        contentAr: 'نجمع فقط البيانات اللازمة لتنفيذ طلباتك ولا نشاركها مع أي طرف ثالث.',
                        isActive: true
                    }),
                    { event: saveVarScript('pageId', 'data.page._id') }
                ),
                get('Get Page By Id (Admin)', '{{baseUrl}}/api/v1/admin/pages/{{pageId}}?lang={{lang}}'),
                send(
                    'Update Page',
                    'PUT',
                    '{{baseUrl}}/api/v1/admin/pages/{{pageId}}',
                    jsonBody({
                        subtitleEn: 'Handcrafted rugs for every room',
                        subtitleAr: 'سجاد مصنوع يدوياً لكل غرفة',
                        phone: '+201111111111',
                        addressEn: '90th Street, New Cairo, Cairo, Egypt',
                        addressAr: 'شارع التسعين، القاهرة الجديدة، القاهرة، مصر'
                    })
                ),
                statusToggle('Change Page Status', '{{baseUrl}}/api/v1/admin/pages/{{pageId}}/status'),
                del('Delete Page', '{{baseUrl}}/api/v1/admin/pages/{{pageId}}')
            ]
        },

        // ================= USERS =================
        {
            name: 'Users',
            description: 'Customer profiles (Firebase users) and their order overview.',
            item: [
                get('Get All Users', '{{baseUrl}}/api/v1/admin/users?limit=20&lang={{lang}}', {
                    event: autoSelectFirstScript('userUid', 'data.users', 'uid'),
                    optionalQuery: [{ key: 'pageToken', value: '', description: 'nextPageToken from the previous response' }]
                }),
                get('Get User By UID', '{{baseUrl}}/api/v1/admin/users/{{userUid}}?lang={{lang}}')
            ]
        }
    ],
    variable: [
        { key: 'baseUrl', value: 'http://localhost:3000', type: 'string' },
        { key: 'adminToken', value: '', type: 'string', description: 'JWT token returned after Admin Google login' },
        { key: 'firebaseIdToken', value: '', type: 'string', description: 'Firebase ID token from Google Sign-In' },
        { key: 'productId', value: '', type: 'string' },
        { key: 'bannerId', value: '', type: 'string' },
        { key: 'categoryId', value: '', type: 'string' },
        { key: 'categoryTypeId', value: '', type: 'string' },
        { key: 'categoryTypeKey', value: 'size', type: 'string', description: 'Key of a category type (used as `type` when creating categories)' },
        { key: 'brandId', value: '', type: 'string' },
        { key: 'galleryId', value: '', type: 'string' },
        { key: 'videoId', value: '', type: 'string' },
        { key: 'productColorId', value: '', type: 'string', description: '_id of a color inside product.colors' },
        { key: 'journalId', value: '', type: 'string' },
        { key: 'pageId', value: '', type: 'string' },
        { key: 'orderId', value: '', type: 'string' },
        { key: 'couponId', value: '', type: 'string' },
        { key: 'shippingMethodId', value: '', type: 'string' },
        { key: 'userUid', value: '', type: 'string' },
        { key: 'lang', value: 'ar', type: 'string', description: 'ar or en' }
    ]
};

fs.writeFileSync(collectionPath, JSON.stringify(collection, null, 2), 'utf8');
console.log('Successfully generated Postman collection at:', collectionPath);
