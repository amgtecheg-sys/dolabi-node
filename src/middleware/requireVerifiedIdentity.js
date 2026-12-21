const { assertIdentityVerified } = require('../features/identity/services/identityPolicy');

const requireVerifiedIdentity = (req, _res, next) => {
  try {
    assertIdentityVerified(req.user);
    return next();
  } catch (err) {
    return next(err);
  }
};

module.exports = requireVerifiedIdentity;
