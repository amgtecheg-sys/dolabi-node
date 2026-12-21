const APIError = require('../../../utils/apiError');

class UnconfiguredIdentityProvider {
  get name() {
    return 'unconfigured';
  }

  async submit() {
    throw new APIError('errors.identityProviderNotConfigured', 503);
  }

  async parseWebhook() {
    throw new APIError('errors.identityProviderNotConfigured', 503);
  }
}

module.exports = UnconfiguredIdentityProvider;
