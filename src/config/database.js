const dns = require('dns');
const mongoose = require('mongoose');

/**
 * Some Windows/ISP resolvers refuse Node's querySrv for mongodb+srv.
 * Prefer public DNS so Atlas SRV lookup works reliably.
 */
const ensureDns = () => {
  try {
    const servers = dns.getServers();
    if (!servers.includes('8.8.8.8') && !servers.includes('1.1.1.1')) {
      dns.setServers(['8.8.8.8', '1.1.1.1', ...servers]);
    }
  } catch (_) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }
};

const dbConnection = () => {
  if (mongoose.connection.readyState !== 0) return;

  ensureDns();

  const uri = process.env.DB_URI || process.env.MONGODB_URI;
  if (!uri) {
    console.error(
      'MongoDB connection error: Neither DB_URI nor MONGODB_URI is set in environment variables or config.env!'
    );
    return;
  }

  mongoose
    .connect(uri, {
      serverSelectionTimeoutMS: 10000,
    })
    .then(() => {
      console.log('MongoDB connected successfully');
    })
    .catch((err) => {
      console.error('MongoDB connection error:', err.message || err);
      if (err.name === 'MongooseServerSelectionError') {
        console.error(
          '>> TIP: Check MongoDB Atlas -> Network Access -> IP Access List. Add 0.0.0.0/0 (Allow Access from Anywhere).'
        );
      }
    });
};

module.exports = dbConnection;
module.exports.ensureDns = ensureDns;
