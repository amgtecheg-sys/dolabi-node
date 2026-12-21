const cloudinary = require('cloudinary').v2;

const configure = () => {
  if (process.env.CLOUDINARY_URL) return;
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
};

const isConfigured = () =>
  Boolean(
    process.env.CLOUDINARY_URL ||
      (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET)
  );

const cloudinaryStorageProvider = {
  name: 'cloudinary',
  isConfigured,

  async upload({ buffer, folder, filename, mimeType }) {
    configure();
    const publicId = `${folder}/${filename.replace(/\.[^.]+$/, '')}`;
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { public_id: publicId, resource_type: 'image', overwrite: true, format: mimeType.split('/')[1] },
        (err, uploaded) => (err ? reject(err) : resolve(uploaded))
      );
      stream.end(buffer);
    });

    return {
      storageProvider: this.name,
      storageKey: result.public_id,
      url: result.secure_url,
      mimeType,
    };
  },

  async delete(storageKey) {
    configure();
    await cloudinary.uploader.destroy(storageKey, { resource_type: 'image' });
  },
};

module.exports = cloudinaryStorageProvider;
