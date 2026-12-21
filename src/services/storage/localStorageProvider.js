const fs = require('fs/promises');
const path = require('path');
const { getUploadsSubdir } = require('../../config/uploadsPath');
const fileUrl = require('../../utils/fileUrl');

const localStorageProvider = {
  name: 'local',

  async upload({ buffer, folder, filename, mimeType }) {
    const dir = getUploadsSubdir(folder);
    const storageKey = path.posix.join(folder, filename);
    await fs.writeFile(path.join(dir, filename), buffer);
    return {
      storageProvider: this.name,
      storageKey,
      url: fileUrl(`/uploads/${storageKey}`),
      mimeType,
    };
  },

  async delete(storageKey) {
    const absolute = path.join(getUploadsSubdir(), storageKey);
    await fs.rm(absolute, { force: true });
  },
};

module.exports = localStorageProvider;
