const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const { getStorageProvider } = require('../../../services/storage');
const { getUploadsRoot } = require('../../../config/uploadsPath');
const { processListingImage } = require('../../listing-images/services/imageProcessor');

const storedPathFor = (uploaded) =>
  uploaded.storageProvider === 'local' ? `/uploads/${uploaded.storageKey}` : uploaded.url;

const saveCategoryImage = async (file) => {
  const processed = await processListingImage(file);
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${processed.extension}`;
  const uploaded = await getStorageProvider().upload({
    buffer: processed.buffer,
    folder: 'categories',
    filename,
    mimeType: processed.mimeType,
  });
  return storedPathFor(uploaded);
};

const localUploadPath = (image) => {
  if (!image || typeof image !== 'string') return null;
  let pathname = image;
  if (image.startsWith('http://') || image.startsWith('https://')) {
    try {
      pathname = new URL(image).pathname;
    } catch (_err) {
      return null;
    }
  }
  if (!pathname.startsWith('/uploads/categories/')) return null;
  return path.join(getUploadsRoot(), pathname.replace(/^\/uploads\//, ''));
};

const deleteCategoryImage = async (image) => {
  const absolute = localUploadPath(image);
  if (!absolute) return;
  await fs.rm(absolute, { force: true });
};

module.exports = { saveCategoryImage, deleteCategoryImage };
