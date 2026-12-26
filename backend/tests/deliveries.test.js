jest.mock('../src/config/db', () => ({
  event: { count: jest.fn() },
  delivery: { findUnique: jest.fn(), updateMany: jest.fn(), groupBy: jest.fn() },
  outbox: { create: jest.fn() },
  $transaction: jest.fn(),
}));
jest.mock('../src/config/redis', () => ({}));

const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/config/db');

const KEY = 'test-key';
const api = (method, path) => request(app)[method](path).set('X-API-Key', KEY);
const failed = {
  id: 'd1',
  status: 'FAILED',
  cycle: 1,
  event: { destination: { isActive: true } },
};

beforeAll(() => {
  process.env.API_KEY = KEY;
});

beforeEach(() => {
  jest.resetAllMocks();
  prisma.$transaction.mockImplementation((work) => work(prisma));
  prisma.delivery.findUnique.mockResolvedValue(failed);
  prisma.delivery.updateMany.mockResolvedValue({ count: 1 });
});

test('replay starts a new cycle through the outbox', async () => {
  const res = await api('post', '/api/v1/dlq/d1/replay');
  expect(res.status).toBe(202);
  expect(res.body.data).toEqual({ id: 'd1', status: 'PENDING', cycle: 2 });
  expect(prisma.outbox.create).toHaveBeenCalledWith({
    data: { deliveryId: 'd1', cycle: 2, attemptNumber: 1 },
  });
});

test.each([
  ['a delivery that has not failed', { ...failed, status: 'SUCCESS' }, 409],
  ['an inactive destination', { ...failed, event: { destination: { isActive: false } } }, 422],
  ['a missing delivery', null, 404],
])('refuses to replay %s', async (_, row, status) => {
  prisma.delivery.findUnique.mockResolvedValue(row);
  const res = await api('post', '/api/v1/deliveries/d1/replay');
  expect(res.status).toBe(status);
  expect(prisma.outbox.create).not.toHaveBeenCalled();
});

test('only one of two simultaneous replays wins', async () => {
  prisma.delivery.updateMany.mockResolvedValue({ count: 0 });
  const res = await api('post', '/api/v1/dlq/d1/replay');
  expect(res.status).toBe(409);
  expect(prisma.outbox.create).not.toHaveBeenCalled();
});

test('summarises delivery counts', async () => {
  prisma.event.count.mockResolvedValue(6);
  prisma.delivery.groupBy.mockResolvedValue([
    { status: 'SUCCESS', _count: { _all: 3 } },
    { status: 'PENDING', _count: { _all: 1 } },
    { status: 'RETRY_SCHEDULED', _count: { _all: 2 } },
  ]);
  const res = await api('get', '/api/v1/metrics/summary');
  expect(res.body.data).toEqual({ totalEvents: 6, successful: 3, failed: 0, pending: 3 });
});