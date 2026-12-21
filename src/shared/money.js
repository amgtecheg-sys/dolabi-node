const mongoose = require('mongoose');

const toDecimal = (value) => {
  if (value == null || value === '') return mongoose.Types.Decimal128.fromString('0.00');
  if (value instanceof mongoose.Types.Decimal128) return value;
  const numeric = Number(value.toString ? value.toString() : value);
  if (!Number.isFinite(numeric)) {
    throw new Error('Invalid money amount');
  }
  return mongoose.Types.Decimal128.fromString(numeric.toFixed(2));
};

const fromDecimal = (value) => {
  if (value == null) return 0;
  return Number(value.toString());
};

const addMoney = (...values) => toDecimal(values.reduce((sum, value) => sum + fromDecimal(value), 0));

const subtractMoney = (left, right) => toDecimal(fromDecimal(left) - fromDecimal(right));

const percentOf = (amount, percent) => toDecimal((fromDecimal(amount) * Number(percent || 0)) / 100);

const moneyEquals = (left, right) => fromDecimal(left).toFixed(2) === fromDecimal(right).toFixed(2);

module.exports = {
  toDecimal,
  fromDecimal,
  addMoney,
  subtractMoney,
  percentOf,
  moneyEquals,
};
