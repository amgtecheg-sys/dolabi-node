const APIError = require('../../../utils/apiError');

const MODERATION_SCHEMA = {
  type: 'object',
  properties: {
    decision: { type: 'string', enum: ['approved', 'rejected', 'needs_human_review'] },
    reasons: { type: 'array', items: { type: 'string' } },
    flags: { type: 'array', items: { type: 'string' } },
  },
  required: ['decision', 'reasons', 'flags'],
};

const getConfig = () => ({
  apiKey: process.env.GEMINI_API_KEY,
  model: process.env.GEMINI_MODEL || 'gemini-3.5-flash',
  timeoutMs: Number(process.env.GEMINI_TIMEOUT_MS) || 15000,
  retries: Number(process.env.GEMINI_MAX_RETRIES) || 2,
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const parseStructuredResult = (payload) => {
  const text = payload?.candidates?.[0]?.content?.parts?.map((part) => part.text).join('') || '';
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (_err) {
    throw new APIError('errors.moderationInvalidResponse', 502);
  }

  if (!['approved', 'rejected', 'needs_human_review'].includes(parsed.decision)) {
    throw new APIError('errors.moderationInvalidResponse', 502);
  }

  return {
    decision: parsed.decision,
    reasons: Array.isArray(parsed.reasons) ? parsed.reasons.map(String).slice(0, 10) : [],
    flags: Array.isArray(parsed.flags) ? parsed.flags.map(String).slice(0, 10) : [],
  };
};

const callGemini = async (body, config) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${config.model}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': config.apiKey,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      }
    );

    if (!response.ok) {
      const retryable = response.status === 429 || response.status >= 500;
      const error = new Error(`Gemini request failed with status ${response.status}`);
      error.retryable = retryable;
      throw error;
    }

    return response.json();
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutError = new Error('Gemini request timed out');
      timeoutError.retryable = true;
      throw timeoutError;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
};

const moderateListing = async ({ title, description, attributes, images }) => {
  const config = getConfig();
  if (!config.apiKey) {
    const error = new Error('GEMINI_API_KEY is not configured');
    error.code = 'GEMINI_UNCONFIGURED';
    throw error;
  }

  const imageParts = (images || []).slice(0, 4).map((image) => ({
    inlineData: {
      mimeType: image.mimeType,
      data: image.base64,
    },
  }));

  const body = {
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: [
              'You moderate marketplace listings for Dolabi, an occasion-wear marketplace.',
              'Review only the listing title, description, product attributes, and listing photos.',
              'Do not evaluate identity documents or personal contact data.',
              'Reject sexual content involving minors, hate, violence, fraud, or items that are not clothing.',
              'If unsure, return needs_human_review.',
              `Title: ${title}`,
              `Description: ${description}`,
              `Attributes: ${JSON.stringify(attributes || {})}`,
            ].join('\n'),
          },
          ...imageParts,
        ],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      responseJsonSchema: MODERATION_SCHEMA,
    },
  };

  let lastError;
  for (let attempt = 0; attempt <= config.retries; attempt += 1) {
    try {
      const payload = await callGemini(body, config);
      return parseStructuredResult(payload);
    } catch (err) {
      lastError = err;
      if (attempt === config.retries || err.retryable === false) break;
      await sleep(300 * (attempt + 1));
    }
  }

  throw lastError;
};

module.exports = {
  moderateListing,
  parseStructuredResult,
};
