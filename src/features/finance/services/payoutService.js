const { fromDecimal, toDecimal, subtractMoney } = require('../../../shared/money');
const { OwnerPayout, SecurityDeposit } = require('../models/financeModels');
const { recordEntry } = require('./ledgerService');

const createPendingPayout = async (order) => {
  const existing = await OwnerPayout.findOne({ order: order._id });
  if (existing) return existing;

  const gross = order.orderType === 'rent' ? order.rentalPrice : order.itemPrice;
  const payout = await OwnerPayout.create({
    order: order._id,
    owner: order.owner,
    grossAmount: gross,
    commissionAmount: order.commissionAmount,
    netAmount: subtractMoney(gross, order.commissionAmount),
    currency: order.currency,
    status: 'pending',
  });

  if (fromDecimal(order.depositAmount) > 0) {
    await SecurityDeposit.findOneAndUpdate(
      { order: order._id },
      {
        $setOnInsert: {
          order: order._id,
          amount: order.depositAmount,
          currency: order.currency,
          status: 'held',
        },
      },
      { upsert: true }
    );
  }

  await recordEntry({
    orderId: order._id,
    userId: order.owner,
    type: 'payout.pending',
    debit: 0,
    credit: fromDecimal(payout.netAmount),
    currency: order.currency,
    description: `Owner payout pending for ${order.orderNumber}`,
  });

  return payout;
};

const releasePayout = async (orderId) => {
  const payout = await OwnerPayout.findOneAndUpdate(
    { order: orderId, status: { $in: ['pending', 'on_hold'] } },
    { $set: { status: 'available' } },
    { returnDocument: 'after' }
  );
  return payout;
};

const holdPayout = async (orderId) => {
  await OwnerPayout.updateOne({ order: orderId, status: { $in: ['pending', 'available'] } }, { $set: { status: 'on_hold' } });
};

const releaseDeposit = async (orderId) => {
  const deposit = await SecurityDeposit.findOneAndUpdate(
    { order: orderId, status: 'held' },
    { $set: { status: 'released' } },
    { returnDocument: 'after' }
  );
  if (deposit) {
    await recordEntry({
      orderId,
      type: 'deposit.release',
      debit: 0,
      credit: fromDecimal(deposit.amount),
      currency: deposit.currency,
      description: 'Security deposit released',
    });
  }
  return deposit;
};

const financialSummary = async (userId) => {
  const payouts = await OwnerPayout.find({ owner: userId });
  const sum = (status) =>
    payouts.filter((item) => item.status === status).reduce((total, item) => total + fromDecimal(item.netAmount), 0);
  return {
    pending: sum('pending'),
    available: sum('available'),
    paid: sum('paid'),
    onHold: sum('on_hold'),
    currency: payouts[0]?.currency || 'EGP',
  };
};

module.exports = {
  createPendingPayout,
  releasePayout,
  holdPayout,
  releaseDeposit,
  financialSummary,
};
