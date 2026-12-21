const localStorageProvider = require('./localStorageProvider');
const cloudinaryStorageProvider = require('./cloudinaryStorageProvider');

const getStorageProvider = () => {
  const requested = (process.env.STORAGE_PROVIDER || '').toLowerCase();
  if (requested === 'cloudinary' || (!requested && cloudinaryStorageProvider.isConfigured())) {
    if (!cloudinaryStorageProvider.isConfigured()) {
      throw new Error('Cloudinary storage is selected but credentials are missing');
    }
    return cloudinaryStorageProvider;
  }
  return localStorageProvider;
};

module.exports = { getStorageProvider };
