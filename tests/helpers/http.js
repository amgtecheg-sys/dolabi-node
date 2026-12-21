const request = require('supertest');
const { createApp } = require('../../src/app');
const { getTestOutbox } = require('../../src/features/auth/services/authService');

const app = createApp();
let sequence = 0;

const buildUser = (overrides = {}) => {
  sequence += 1;
  return {
    fullName: 'Sara Adel',
    email: `sara.${sequence}@example.com`,
    password: 'Secret12',
    consents: { terms: true, privacy: true, marketing: false },
    ...overrides,
  };
};

const authHeader = (token) => ({ Authorization: `Bearer ${token}` });

const codeFor = (email, template) => {
  const message = getTestOutbox()
    .filter((item) => item.to === email && item.template === template)
    .at(-1);
  if (!message) throw new Error(`No ${template} email for ${email}`);
  const match = message.text.match(/\b(\d{6})\b/);
  if (!match) throw new Error(`Verification code missing from ${template} email`);
  return match[1];
};

module.exports = { request, app, buildUser, authHeader, codeFor };
