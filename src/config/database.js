const dns = require('dns');
const mongoose = require('mongoose');

const PUBLIC_DNS_SERVERS = ['8.8.8.8', '1.1.1.1'];
const SYSTEM_DNS_SERVERS = dns.getServers();

let connectPromise = null;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const parseDnsServers = (value) =>
  String(value || '')
    .split(',')
    .map((server) => server.trim())
    .filter(Boolean);

/**
 * Windows/ISP resolvers often refuse Node's querySrv for mongodb+srv.
 * Hostinger and other Linux hosts should keep the system resolver first.
 */
const ensureDns = (mode = 'auto') => {
  const customServers = parseDnsServers(process.env.MONGO_DNS_SERVERS);
  if (customServers.length) {
    dns.setServers(customServers);
    return customServers;
  }

  const resolvedMode = mode === 'auto' ? (process.platform === 'win32' ? 'public' : 'system') : mode;

  if (resolvedMode === 'public') {
    const servers = [...PUBLIC_DNS_SERVERS, ...SYSTEM_DNS_SERVERS.filter((server) => !PUBLIC_DNS_SERVERS.includes(server))];
    dns.setServers(servers);
    return servers;
  }

  if (SYSTEM_DNS_SERVERS.length) dns.setServers(SYSTEM_DNS_SERVERS);
  return dns.getServers();
};

const isDatabaseReady = () => mongoose.connection.readyState === 1;

const logConnectError = (err, dnsMode) => {
  console.error(`MongoDB connection error (${dnsMode} DNS):`, err.message || err);
  if (err.code) console.error('MongoDB error code:', err.code);
  if (err.cause && err.cause.message) console.error('MongoDB cause:', err.cause.message);
  if (err.name === 'MongooseServerSelectionError' || err.name === 'MongoServerSelectionError') {
    console.error(
      '>> TIP: Check MongoDB Atlas -> Network Access -> IP Access List, and confirm this host can open outbound TCP 27017.'
    );
  }
};

const connectWithDnsMode = async (uri, dnsMode) => {
  ensureDns(dnsMode);
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect().catch(() => {});
  }

  await mongoose.connect(uri, {
    family: 4,
    serverSelectionTimeoutMS: 10000,
  });
};

const connectDatabase = async ({ retry = true } = {}) => {
  if (isDatabaseReady()) return mongoose.connection;
  if (connectPromise) return connectPromise;

  connectPromise = (async () => {
    const uri = process.env.DB_URI || process.env.MONGODB_URI;
    if (!uri) {
      console.error(
        'MongoDB connection error: Neither DB_URI nor MONGODB_URI is set in environment variables or config.env!'
      );
      connectPromise = null;
      return null;
    }

    const dnsModes = process.platform === 'win32' ? ['public', 'system'] : ['system', 'public'];
    let delayMs = 5000;

    while (true) {
      for (const dnsMode of dnsModes) {
        try {
          await connectWithDnsMode(uri, dnsMode);
          console.log(`MongoDB connected successfully using ${dnsMode} DNS`);
          return mongoose.connection;
        } catch (err) {
          logConnectError(err, dnsMode);
          await mongoose.disconnect().catch(() => {});
        }
      }

      if (!retry) {
        connectPromise = null;
        return null;
      }

      console.error(`MongoDB retrying in ${delayMs}ms`);
      await sleep(delayMs);
      delayMs = Math.min(delayMs * 2, 30000);
    }
  })();

  return connectPromise;
};

const dbConnection = () => {
  connectDatabase().catch((err) => {
    console.error('MongoDB connection error:', err.message || err);
  });
};

module.exports = dbConnection;
module.exports.ensureDns = ensureDns;
module.exports.connectDatabase = connectDatabase;
module.exports.isDatabaseReady = isDatabaseReady;
