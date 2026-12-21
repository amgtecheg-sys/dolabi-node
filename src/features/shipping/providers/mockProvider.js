const crypto = require('crypto');

const mockProvider = {
  name: 'mock',
  supports: {
    createShipment: true,
    cancelShipment: true,
    trackShipment: true,
    getRates: true,
    generateLabel: false,
    pickupScheduling: false,
    returnShipment: true,
  },
  async createShipment() {
    const trackingNumber = `MOCK-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    return { trackingNumber, status: 'ready_for_pickup' };
  },
  async cancelShipment() {
    return { status: 'cancelled' };
  },
  async trackShipment(trackingNumber) {
    return { trackingNumber, status: 'in_transit', history: [] };
  },
  async getRates() {
    return { amount: 50, currency: 'EGP' };
  },
  async createReturnShipment() {
    const trackingNumber = `MOCK-RET-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    return { trackingNumber, status: 'ready_for_pickup' };
  },
};

module.exports = mockProvider;
