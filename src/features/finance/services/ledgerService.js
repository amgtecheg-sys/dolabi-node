const crypto = require('crypto');
const { FinancialLedger } = require('../models/financeModels');
const { toDecimal } = require('../../../shared/money');

const recordEntry = async ({ orderId, userId, type, debit = 0, credit = 0, currency, description, reversalOf }) => {
  const entry = await FinancialLedger.create({
    reference: `LED-${crypto.randomBytes(8).toString('hex')}`,
    order: orderId || null,
    user: userId || null,
    type,
    debit: toDecimal(debit),
    credit: toDecimal(credit),
    currency,
    description,
    reversalOf: reversalOf || null,
  });
  return entry;
};

const reverseEntry = async (reference, reason) => {
  const original = await FinancialLedger.findOne({ reference });
  if (!original) return null;
  return recordEntry({
    orderId: original.order,
    userId: original.user,
    type: `${original.type}.reversal`,
    debit: original.credit,
    credit: original.debit,
    currency: original.currency,
    description: reason || `Reversal of ${reference}`,
    reversalOf: reference,
  });
};

module.exports = { recordEntry, reverseEntry };
