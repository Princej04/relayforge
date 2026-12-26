const crypto = require('node:crypto');
const { HttpError } = require('../utils/errors');

const hash = (value) => crypto.createHash('sha256').update(value).digest();

function requireApiKey(req, res, next) {
  const expected = process.env.API_KEY;
  if (!expected) throw new Error('API_KEY is not configured');

  const provided = req.get('X-API-Key') || '';
  if (!crypto.timingSafeEqual(hash(provided), hash(expected))) {
    throw new HttpError(401, 'Missing or invalid API key');
  }
  next();
}

module.exports = requireApiKey;