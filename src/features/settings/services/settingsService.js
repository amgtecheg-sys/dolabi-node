const APIError = require('../../../utils/apiError');
const { SystemSetting, SettingHistory } = require('../models/systemSettingModel');

const TEST_POLICY = Object.freeze({
  source: 'test',
  approved: true,
  currency: 'EGP',
  commission: { salePercent: 10, rentPercent: 10, saleFixed: 0, rentFixed: 0 },
  deposit: { requiredFor: ['rent'], percent: 20 },
  shipping: { defaultCost: 50 },
  deadlines: {
    ownerApproval: { hours: 12, startsOn: 'order_created', onExpire: 'cancel_order' },
    payment: { hours: 6, startsOn: 'owner_approved', onExpire: 'cancel_order' },
  },
  inspection: { hours: 24, actor: 'recipient', startsOn: 'delivered' },
  payout: { releaseOn: 'inspection_accepted' },
  reviews: { eligibleOn: 'completed' },
  returns: { autoApprove: false },
});

const REQUIRED_KEYS = [
  'currency',
  'commission',
  'deposit',
  'shipping',
  'deadlines',
  'inspection',
  'payout',
  'reviews',
];

const isTestPolicy = () => process.env.NODE_ENV === 'test' || process.env.MARKETPLACE_TEST_POLICY === '1';

const getSetting = async (key) => SystemSetting.findOne({ key });

const getMarketplacePolicy = async () => {
  if (isTestPolicy()) return { ...TEST_POLICY };

  const settings = await SystemSetting.find({ key: { $in: REQUIRED_KEYS.map((key) => `marketplace.${key}`) } });
  const policy = { source: 'database', approved: true };
  for (const key of REQUIRED_KEYS) {
    const row = settings.find((item) => item.key === `marketplace.${key}`);
    if (!row || !row.approved) {
      throw new APIError('errors.marketplacePolicyNotApproved', 503, { key });
    }
    policy[key] = row.value;
  }
  return policy;
};

const listSettings = async () => {
  const rows = await SystemSetting.find().sort({ key: 1 });
  return rows.map((row) => ({
    key: row.key,
    value: row.value,
    approved: row.approved,
    effectiveFrom: row.effectiveFrom,
    updatedAt: row.updatedAt,
  }));
};

const upsertSetting = async ({ key, value, approved = false, actor, reason }) => {
  const current = await SystemSetting.findOne({ key });
  await SettingHistory.create({
    key,
    previousValue: current ? current.value : null,
    nextValue: value,
    approved,
    changedBy: actor || null,
    reason: reason || null,
  });

  const saved = await SystemSetting.findOneAndUpdate(
    { key },
    { $set: { value, approved, updatedBy: actor || null, effectiveFrom: new Date() } },
    { upsert: true, returnDocument: 'after' }
  );
  return saved;
};

module.exports = {
  TEST_POLICY,
  getMarketplacePolicy,
  getSetting,
  listSettings,
  upsertSetting,
  isTestPolicy,
};
