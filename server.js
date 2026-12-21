const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, 'config.env') });

const dbConnection = require('./src/config/database');
const { createApp } = require('./src/app');
const { cleanupOrphanImages } = require('./src/features/listing-images/services/listingImageService');
const { startDeadlineWorker } = require('./src/shared/jobs/deadlineJob');

dbConnection();

const app = createApp();
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Dolabi server is running on port ${PORT}`);
});

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
setInterval(() => {
  cleanupOrphanImages().catch((err) => {
    console.error('Orphan listing image cleanup failed:', err.message);
  });
}, CLEANUP_INTERVAL_MS).unref();

startDeadlineWorker();
