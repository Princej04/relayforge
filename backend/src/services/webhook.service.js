const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const {
  isBlockedAddress,
  isAllowlisted,
  safeLookup,
  UnsafeUrlError,
} = require('../utils/urlGuard');

const TIMEOUT_MS = 10000;
const MAX_BODY_BYTES = 2048;
const RETRYABLE_STATUSES = [408, 429, 500, 502, 503, 504];

function classify(statusCode) {
  if (statusCode >= 200 && statusCode < 300) return 'success';
  return RETRYABLE_STATUSES.includes(statusCode) ? 'retryable' : 'permanent';
}

function sendWebhook({ url, eventId, eventType, payload }, timeoutMs = TIMEOUT_MS) {
  const startedAt = Date.now();

  return new Promise((resolve) => {
    const finish = (result) => resolve({ ...result, durationMs: Date.now() - startedAt });

    const fail = (err) => {
      let errorMessage = err.message || err.code || 'Request failed';
      if (err.name === 'AbortError') errorMessage = `Timed out after ${timeoutMs} ms`;
      finish({
        outcome: err instanceof UnsafeUrlError ? 'permanent' : 'retryable',
        errorMessage,
      });
    };

    try {
      const target = new URL(url);
      if (!['http:', 'https:'].includes(target.protocol)) {
        throw new UnsafeUrlError('Only http and https URLs are allowed');
      }

      const allowed = isAllowlisted(target.host);
      const hostname = target.hostname.replace(/^\[|\]$/g, '');
      // Node skips the lookup function for IP addresses, so check those here
      if (!allowed && net.isIP(hostname) && isBlockedAddress(hostname)) {
        throw new UnsafeUrlError('URL points to a private or reserved address');
      }

      const body = JSON.stringify(payload);
      const client = target.protocol === 'https:' ? https : http;
      const req = client.request(target, {
        method: 'POST',
        agent: false,
        lookup: allowed ? undefined : safeLookup,
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          'X-Event-ID': eventId,
          'X-Event-Type': eventType,
        },
      });

      req.on('error', fail);
      req.on('response', (res) => {
        const chunks = [];
        let size = 0;
        const done = () => {
          const text = Buffer.concat(chunks).subarray(0, MAX_BODY_BYTES).toString('utf8');
          const succeeded = classify(res.statusCode) === 'success';
          finish({
            outcome: classify(res.statusCode),
            statusCode: res.statusCode,
            // PostgreSQL text columns cannot hold null characters
            responseBody: text.replaceAll('\u0000', ''),
            errorMessage: succeeded ? null : `HTTP ${res.statusCode}`,
            retryAfter: res.headers['retry-after'],
          });
        };

        res.on('data', (chunk) => {
          chunks.push(chunk);
          size += chunk.length;
          if (size >= MAX_BODY_BYTES) {
            done();
            res.destroy();
          }
        });
        res.on('end', done);
        // The status already arrived, so it decides the outcome
        res.on('error', done);
      });
      req.end(body);
    } catch (err) {
      fail(err);
    }
  });
}

module.exports = { sendWebhook, classify };