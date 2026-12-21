const mongoose = require('mongoose');

const isUnsupportedTransaction = (err) =>
  /replica set|mongos|Transaction numbers are only allowed/i.test(
    `${err?.message || ''} ${err?.errmsg || ''}`
  );

const withTransaction = async (work) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (err) {
    if (!isUnsupportedTransaction(err)) throw err;
  } finally {
    await session.endSession();
  }

  return work(null);
};

module.exports = withTransaction;
