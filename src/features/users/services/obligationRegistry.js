const checkers = [];

const registerObligationChecker = (name, fn) => {
  checkers.push({ name, fn });
};

const resetObligationCheckers = () => {
  checkers.length = 0;
};

const collectObligations = async (userId) => {
  const obligations = [];
  for (const checker of checkers) {
    const found = await checker.fn(userId);
    if (Array.isArray(found) && found.length) obligations.push(...found);
  }
  return obligations;
};

module.exports = {
  registerObligationChecker,
  resetObligationCheckers,
  collectObligations,
};
