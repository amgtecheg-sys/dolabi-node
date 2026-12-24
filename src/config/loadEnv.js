const path = require('path');
const dotenv = require('dotenv');

const loadEnv = () => {
  const root = path.join(__dirname, '..', '..');
  dotenv.config({ path: path.join(root, 'config.env') });
  dotenv.config({ path: path.join(root, '.env') });
};

module.exports = loadEnv;
