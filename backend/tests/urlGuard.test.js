const { validateDestinationUrl, UnsafeUrlError } = require('../src/utils/urlGuard');

const resolvesTo = (...addresses) => async () => addresses.map((address) => ({ address }));

afterEach(() => {
  delete process.env.ALLOWED_PRIVATE_HOSTS;
});

test('accepts a public destination', async () => {
  await expect(
    validateDestinationUrl('https://example.com/hook', resolvesTo('93.184.215.14'))
  ).resolves.toBe('https://example.com/hook');
});

test.each([
  'http://localhost:4000',
  'http://127.0.0.1',
  'http://2130706433',
  'http://10.0.0.5',
  'http://192.168.1.1',
  'http://169.254.169.254/latest/meta-data',
  'http://[::1]',
  'http://[::ffff:127.0.0.1]',
  'http://[fd00::1]',
  'ftp://example.com',
  'file:///etc/passwd',
  'http://user:pass@example.com',
  'not-a-url',
])('rejects %s', async (url) => {
  await expect(validateDestinationUrl(url)).rejects.toThrow(UnsafeUrlError);
});

test('rejects a hostname if any resolved address is private', async () => {
  await expect(
    validateDestinationUrl('https://sneaky.example', resolvesTo('93.184.215.14', '10.0.0.1'))
  ).rejects.toThrow('private or reserved');
});

test('allows an explicitly allowlisted host and port only', async () => {
  process.env.ALLOWED_PRIVATE_HOSTS = 'localhost:4000';
  await expect(validateDestinationUrl('http://localhost:4000/hook')).resolves.toBeDefined();
  await expect(validateDestinationUrl('http://localhost:5432')).rejects.toThrow(UnsafeUrlError);
});