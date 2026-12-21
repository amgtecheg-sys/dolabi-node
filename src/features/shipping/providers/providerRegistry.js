const APIError = require('../../../utils/apiError');
const mockProvider = require('./mockProvider');

const getShippingProvider = () => {
  const requested = (process.env.SHIPPING_PROVIDER || '').toLowerCase();
  if (requested === 'mock') {
    if (process.env.NODE_ENV === 'production') {
      throw new APIError('errors.mockShippingForbidden', 500);
    }
    return mockProvider;
  }
  throw new APIError('errors.shippingProviderNotConfigured', 503);
};

module.exports = { getShippingProvider };
