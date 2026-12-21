const APIError = require('../../../utils/apiError');
const { IDENTITY_STATUS } = require('../../auth/models/authModels');

const ACTION_REQUIRES_IDENTITY = Object.freeze({
  browse: false,
  save_listing_draft: false,
  publish_listing: true,
  create_order: true,
});

const assertIdentityVerified = (user) => {
  if (user.identityVerificationStatus !== IDENTITY_STATUS.VERIFIED) {
    throw new APIError('errors.identityVerificationRequired', 403);
  }
};

const assertActionAllowed = (user, action) => {
  if (!Object.prototype.hasOwnProperty.call(ACTION_REQUIRES_IDENTITY, action)) {
    throw new APIError('errors.unknownAction', 400);
  }
  if (ACTION_REQUIRES_IDENTITY[action]) assertIdentityVerified(user);
};

module.exports = {
  ACTION_REQUIRES_IDENTITY,
  assertIdentityVerified,
  assertActionAllowed,
};
