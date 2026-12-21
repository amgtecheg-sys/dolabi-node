const sharp = require('sharp');
const APIError = require('../../../utils/apiError');

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const detectMime = (buffer) => {
  if (!buffer || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'image/png';
  if (
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
};

const processListingImage = async (file) => {
  if (!file?.buffer?.length) throw new APIError('errors.invalidImageType', 400);
  if (file.size > MAX_FILE_SIZE) throw new APIError('errors.fileTooLarge', 400);

  const detected = detectMime(file.buffer);
  if (!detected || !ALLOWED_MIME.has(detected)) {
    throw new APIError('errors.invalidImageType', 400);
  }

  try {
    const image = sharp(file.buffer, { failOn: 'error', animated: false }).rotate();
    const metadata = await image.metadata();
    if (!metadata.width || !metadata.height) throw new Error('missing dimensions');

    const outputMime = detected === 'image/png' ? 'image/png' : detected === 'image/webp' ? 'image/webp' : 'image/jpeg';
    const processed =
      outputMime === 'image/png'
        ? await image.png({ compressionLevel: 8 }).toBuffer()
        : outputMime === 'image/webp'
          ? await image.webp({ quality: 82 }).toBuffer()
          : await image.jpeg({ quality: 85, mozjpeg: true }).toBuffer();

    return {
      buffer: processed,
      mimeType: outputMime,
      size: processed.length,
      width: metadata.width,
      height: metadata.height,
      extension: outputMime === 'image/png' ? '.png' : outputMime === 'image/webp' ? '.webp' : '.jpg',
    };
  } catch (_err) {
    throw new APIError('errors.corruptImage', 400);
  }
};

module.exports = { processListingImage, detectMime, MAX_FILE_SIZE, ALLOWED_MIME };
