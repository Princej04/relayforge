const http = require('node:http');
const dns = require('node:dns');
const { sendWebhook } = require('../src/services/webhook.service');
const { safeLookup } = require('../src/utils/urlGuard');

let server;
let base;
let received;

beforeAll((done) => {
  server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      received = { headers: req.headers, body };
      if (req.url === '/slow') return;
      if (req.url === '/redirect') {
        res.writeHead(302, { Location: '/ok' });
        return res.end();
      }
      if (req.url === '/big') return res.end('x'.repeat(10000));
      res.writeHead(Number(req.url.slice(1)) || 200);
      res.end('done');
    });
  });
  server.listen(0, '127.0.0.1', () => {
    base = `http://127.0.0.1:${server.address().port}`;
    process.env.ALLOWED_PRIVATE_HOSTS = `127.0.0.1:${server.address().port}`;
    done();
  });
});

afterAll((done) => {
  server.closeAllConnections();
  server.close(done);
});

afterEach(() => jest.restoreAllMocks());

const send = (url, timeoutMs) =>
  sendWebhook({ url, eventId: 'evt-1', eventType: 'order.completed', payload: { a: 1 } }, timeoutMs);

test('sends the event data and headers', async () => {
  const result = await send(`${base}/200`);
  expect(result).toMatchObject({ outcome: 'success', statusCode: 200, responseBody: 'done' });
  expect(received.body).toBe('{"a":1}');
  expect(received.headers['x-event-id']).toBe('evt-1');
  expect(received.headers['x-event-type']).toBe('order.completed');
});

test.each([
  [500, 'retryable'],
  [429, 'retryable'],
  [400, 'permanent'],
])('treats HTTP %i as %s', async (status, outcome) => {
  await expect(send(`${base}/${status}`)).resolves.toMatchObject({ outcome, statusCode: status });
});

test('does not follow redirects', async () => {
  await expect(send(`${base}/redirect`)).resolves.toMatchObject({
    outcome: 'permanent',
    statusCode: 302,
  });
});

test('truncates a large response', async () => {
  const result = await send(`${base}/big`);
  expect(result.responseBody).toHaveLength(2048);
});

test('times out', async () => {
  await expect(send(`${base}/slow`, 100)).resolves.toMatchObject({
    outcome: 'retryable',
    errorMessage: 'Timed out after 100 ms',
  });
});

test('reports an unavailable destination as retryable', async () => {
  process.env.ALLOWED_PRIVATE_HOSTS += ',127.0.0.1:1';
  await expect(send('http://127.0.0.1:1')).resolves.toMatchObject({ outcome: 'retryable' });
});

test.each(['http://10.0.0.1/', 'http://localhost:9/'])('blocks %s', async (url) => {
  await expect(send(url)).resolves.toMatchObject({
    outcome: 'permanent',
    errorMessage: 'URL points to a private or reserved address',
  });
});

test('safeLookup passes public addresses through', () => {
  jest
    .spyOn(dns, 'lookup')
    .mockImplementation((host, options, cb) => cb(null, [{ address: '93.184.215.14', family: 4 }]));
  const callback = jest.fn();
  safeLookup('example.com', {}, callback);
  expect(callback).toHaveBeenCalledWith(null, '93.184.215.14', 4);
});