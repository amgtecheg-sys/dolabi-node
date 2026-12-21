const APIError = require('../../../utils/apiError');
const UnconfiguredIdentityProvider = require('./unconfiguredProvider');

const getIdentityProvider = () => {
  const name = process.env.IDENTITY_PROVIDER;
  if (!name || name === 'unconfigured') return new UnconfiguredIdentityProvider();
  throw new APIError('errors.identityProviderNotConfigured', 503);
};

const isIdentityProviderConfigured = () => {
  const name = process.env.IDENTITY_PROVIDER;
  return Boolean(name && name !== 'unconfigured');
};

module.exports = { getIdentityProvider, isIdentityProviderConfigured };
