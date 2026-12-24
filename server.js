const loadEnv = require('./src/config/loadEnv');

loadEnv();

const { connectDatabase } = require('./src/config/database');
const { createApp } = require('./src/app');
const { cleanupOrphanImages } = require('./src/features/listing-images/services/listingImageService');
const { startDeadlineWorker } = require('./src/shared/jobs/deadlineJob');

connectDatabase();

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
