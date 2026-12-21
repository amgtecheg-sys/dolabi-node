/**
 * Seeds the three storefront content pages: about, contact, privacy-policy.
 * Safe to re-run — upserts by slug.
 *
 * Usage: node scripts/seed-pages.js
 */
const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const { ensureDns } = require('../src/config/database');

dotenv.config({ path: path.join(__dirname, '..', 'config.env') });
ensureDns();

const Page = require('../src/features/page/models/pageModel');

const DEFAULT_PAGES = [
    {
        slug: 'about',
        titleEn: 'About Dolabi',
        titleAr: 'عن دولابي',
        subtitleEn: 'Occasion wear to rent or buy, from independent closets.',
        subtitleAr: 'ملابس مناسبات للإيجار أو الشراء، من دواليب مستقلة.',
        contentEn:
            'Dolabi is a marketplace for renting and selling occasion clothes. List a dress, suit, or accessory from your closet, or find a piece for a wedding, engagement, graduation, or party.\n\nRent it for the event or buy it outright.',
        contentAr:
            'دولابي ماركت بليس لتأجير وبيع ملابس المناسبات. اعرض فستاناً أو بدلة أو إكسسواراً من دولابك، أو دور على قطعة لفرح أو خطوبة أو تخرج أو حفلة.\n\nتقدر تأجرها للمناسبة أو تشتريها.',
    },
    {
        slug: 'contact',
        titleEn: 'Contact Dolabi',
        titleAr: 'تواصل مع دولابي',
        subtitleEn: 'Our support team is available Saturday through Thursday, 9am–9pm',
        subtitleAr: 'فريق دعم العملاء متاح من السبت إلى الخميس، من 9 صباحاً إلى 9 مساءً',
        contentEn:
            'We would love to hear from you. Reach out about a rental, a purchase, listing your closet, or a partnership — our team will respond within 24 hours.',
        contentAr:
            'يسعدنا تواصلكم. للاستفسار عن إيجار أو شراء، أو لعرض دولابك، أو للتعاون — فريقنا يرد خلال 24 ساعة.',
        email: 'info@dolabi.com',
        phone: '+20 100 000 0000',
        addressEn: 'Cairo, Egypt',
        addressAr: 'القاهرة، مصر',
    },
    {
        slug: 'privacy-policy',
        titleEn: 'Privacy Policy',
        titleAr: 'سياسة الخصوصية',
        subtitleEn: 'How Dolabi collects, uses, and protects your information',
        subtitleAr: 'كيف تجمع دولابي معلوماتك وتستخدمها وتحميها',
        contentEn:
            'Last updated: November 2026\n\nDolabi ("we", "us", or "our") is a marketplace for renting and selling occasion clothes. We respect your privacy. This Privacy Policy explains what personal data we collect when you visit our website, list an item, or place a rental or purchase, how we use it, and the choices you have.\n\n1. Information We Collect\nWe collect information you provide directly (name, email, phone, shipping address, payment details) and technical data such as IP address, browser type, and pages visited.\n\n2. How We Use Your Information\nWe use your data to process orders, provide customer support, improve our products and website, and send marketing communications only when you have opted in.\n\n3. Sharing of Information\nWe do not sell your personal data. We share it only with trusted service providers (payment, shipping, analytics) who process it on our behalf under strict agreements.\n\n4. Data Retention\nWe retain order and account data as long as needed for legal, accounting, and service purposes, then delete or anonymize it.\n\n5. Your Rights\nDepending on your location, you may request access, correction, deletion, or portability of your personal data by contacting info@dolabi.com.\n\n6. Cookies\nWe use essential cookies for the site to function and optional analytics cookies. You can control cookies through your browser settings.\n\n7. Contact\nFor privacy questions, email info@dolabi.com.',
        contentAr:
            'آخر تحديث: نوفمبر 2026\n\nدولابي ماركت بليس لتأجير وبيع ملابس المناسبات. تحترم دولابي ("نحن") خصوصيتك. توضح سياسة الخصوصية هذه البيانات الشخصية التي نجمعها عند زيارة موقعنا أو عرض قطعة أو تقديم طلب إيجار أو شراء، وكيف نستخدمها، والخيارات المتاحة لك.\n\n1. المعلومات التي نجمعها\nنجمع المعلومات التي تقدمها مباشرة (الاسم، البريد الإلكتروني، الهاتف، عنوان الشحن، بيانات الدفع) وبيانات تقنية مثل عنوان IP ونوع المتصفح والصفحات التي تزورها.\n\n2. كيف نستخدم معلوماتك\nنستخدم بياناتك لمعالجة الطلبات، وتقديم دعم العملاء، وتحسين منتجاتنا وموقعنا، وإرسال رسائل تسويقية فقط عند موافقتك.\n\n3. مشاركة المعلومات\nلا نبيع بياناتك الشخصية. نشاركها فقط مع مزودي خدمات موثوقين (الدفع، الشحن، التحليلات) الذين يعالجونها نيابةً عنا بموجب اتفاقيات صارمة.\n\n4. الاحتفاظ بالبيانات\nنحتفظ ببيانات الطلبات والحسابات طالما لزم الأمر لأغراض قانونية ومحاسبية وخدمية، ثم نحذفها أو نجعلها مجهولة الهوية.\n\n5. حقوقك\nحسب موقعك، يمكنك طلب الوصول إلى بياناتك أو تصحيحها أو حذفها أو نقلها عبر التواصل على info@dolabi.com.\n\n6. ملفات تعريف الارتباط\nنستخدم ملفات ضرورية لعمل الموقع وملفات تحليلات اختيارية. يمكنك التحكم فيها من إعدادات المتصفح.\n\n7. التواصل\nلأسئلة الخصوصية، راسلنا على info@dolabi.com.',
    },
];

(async () => {
    try {
        await mongoose.connect(process.env.DB_URI || process.env.MONGODB_URI);
        console.log('Connected to DB');

        for (const page of DEFAULT_PAGES) {
            const result = await Page.findOneAndUpdate(
                { slug: page.slug },
                { $set: page },
                { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
            );
            console.log(`  upserted page: ${result.slug} (${result._id})`);
        }

        console.log('Done seeding pages.');
    } catch (err) {
        console.error('Seed failed:', err);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
})();
