jest.mock('../src/config/db', () => ({
  destination: { create: jest.fn(), update: jest.fn(), findUnique: jest.fn() },
}));
jest.mock('../src/config/redis', () => ({}));

const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/config/db');

const KEY = 'test-key';
const api = (method, path) => request(app)[method](path).set('X-API-Key', KEY);

beforeAll(() => {
  process.env.API_KEY = KEY;
});
beforeEach(() => jest.clearAllMocks());

test('rejects a request without an API key', async () => {
  const res = await request(app).get('/api/v1/destinations');
  expect(res.status).toBe(401);
});

test('rejects invalid input', async () => {
  const res = await api('post', '/api/v1/destinations').send({ name: '' });
  expect(res.status).toBe(400);
  expect(prisma.destination.create).not.toHaveBeenCalled();
});

test('rejects malformed JSON', async () => {
  const res = await api('post', '/api/v1/destinations')
    .set('Content-Type', 'application/json')
    .send('{bad');
  expect(res.status).toBe(400);
});

test('rejects a private URL', async () => {
  const res = await api('post', '/api/v1/destinations').send({
    name: 'Internal',
    url: 'http://127.0.0.1/hook',
  });
  expect(res.status).toBe(400);
  expect(prisma.destination.create).not.toHaveBeenCalled();
});

test('creates a destination', async () => {
  prisma.destination.create.mockImplementation(async ({ data }) => ({ id: '1', ...data }));
  const res = await api('post', '/api/v1/destinations').send({
    name: 'Public',
    url: 'http://93.184.215.14/hook',
  });
  expect(res.status).toBe(201);
  expect(res.body.data.name).toBe('Public');
});

test('returns 404 for a missing destination', async () => {
  prisma.destination.findUnique.mockResolvedValue(null);
  const res = await api('get', '/api/v1/destinations/missing');
  expect(res.status).toBe(404);
});

test('DELETE deactivates instead of removing', async () => {
  prisma.destination.update.mockResolvedValue({ id: '1', isActive: false });
  const res = await api('delete', '/api/v1/destinations/1');
  expect(res.status).toBe(200);
  expect(prisma.destination.update).toHaveBeenCalledWith({
    where: { id: '1' },
    data: { isActive: false },
  });
});