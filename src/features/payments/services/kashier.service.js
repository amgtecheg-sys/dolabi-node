const crypto = require('crypto');

const getBaseUrl = () =>
  process.env.KASHIER_MODE === 'live' ? 'https://api.kashier.io' : 'https://test-api.kashier.io';

const isMock = () => process.env.KASHIER_MOCK === '1' || process.env.NODE_ENV === 'test';

const isConfigured = () =>
  isMock() ||
  Boolean(process.env.KASHIER_MERCHANT_ID && process.env.KASHIER_SECRET_KEY && process.env.KASHIER_API_KEY);

const createPaymentSession = async ({ amount, currency, order, customer, redirectUrl, webhookUrl, locale }) => {
  if (!isConfigured()) {
    const error = new Error('Kashier is not configured');
    error.code = 'KASHIER_NOT_CONFIGURED';
    throw error;
  }

  if (isMock()) {
    const sessionId = `mock_${crypto.randomBytes(8).toString('hex')}`;
    return {
      sessionId,
      sessionUrl: `https://payments.kashier.test/session/${sessionId}`,
      status: 'CREATED',
    };
  }

  const expireAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const response = await fetch(`${getBaseUrl()}/v3/payment/sessions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: process.env.KASHIER_SECRET_KEY,
      'api-key': process.env.KASHIER_API_KEY,
    },
    body: JSON.stringify({
      merchantId: process.env.KASHIER_MERCHANT_ID,
      order,
      amount: String(amount),
      currency,
      expireAt,
      maxFailureAttempts: 3,
      type: 'external',
      display: locale === 'en' ? 'en' : 'ar',
      merchantRedirect: redirectUrl,
      serverWebhook: webhookUrl,
      customer,
    }),
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body?.message || 'Kashier session creation failed');
    error.code = 'KASHIER_SESSION_FAILED';
    throw error;
  }

  return {
    sessionId: body._id,
    sessionUrl: body.sessionUrl,
    status: body.status,
  };
};

const buildSignaturePayload = (data) => {
  const keys = [...(data.signatureKeys || [])].sort();
  return keys
    .map((key) => `${key}=${encodeURIComponent(data[key] == null ? '' : String(data[key]))}`)
    .join('&');
};

const verifyWebhookSignature = (payload, signature) => {
  const apiKey = process.env.KASHIER_PAYMENT_API_KEY;
  if (!apiKey || !payload?.data || !signature) return false;
  const computed = crypto.createHmac('sha256', apiKey).update(buildSignaturePayload(payload.data)).digest('hex');
  const left = Buffer.from(String(signature).toLowerCase());
  const right = Buffer.from(computed.toLowerCase());
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
};

const signMockPayload = (data) =>
  crypto
    .createHmac('sha256', process.env.KASHIER_PAYMENT_API_KEY || 'test-kashier-payment-key')
    .update(buildSignaturePayload(data))
    .digest('hex');

module.exports = {
  createPaymentSession,
  verifyWebhookSignature,
  signMockPayload,
  isConfigured,
  isMock,
};
