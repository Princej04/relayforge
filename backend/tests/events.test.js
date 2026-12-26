jest.mock('../src/config/db', () => ({
  event: { findUnique: jest.fn(), create: jest.fn() },
  destination: { findUnique: jest.fn() },
  delivery: { create: jest.fn() },
  outbox: { create: jest.fn() },
  $transaction: jest.fn(),
}));
jest.mock('../src/config/redis', () => ({}));

const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/config/db');

const KEY = 'test-key';
const body = {
  eventType: 'order.completed',
  destinationId: '0eded347-5d93-4797-8b70-ec480e827ae5',
  data: { orderId: 'order_1', amount: 2500 },
};

const send = (payload = body, idempotencyKey = 'order-1') => {
  const req = request(app).post('/api/v1/events').set('X-API-Key', KEY);
  if (idempotencyKey) req.set('Idempotency-Key', idempotencyKey);
  return req.send(payload);
};

// Stores whatever the service saves, so a later request can find it
let stored;

beforeAll(() => {
  process.env.API_KEY = KEY;
});

beforeEach(() => {
  jest.resetAllMocks();
  stored = null;
  prisma.$transaction.mockImplementation((work) => work(prisma));
  prisma.destination.findUnique.mockResolvedValue({ isActive: true });
  prisma.event.findUnique.mockImplementation(async () => stored);
  prisma.event.create.mockImplementation(async ({ data }) => {
    stored = { id: 'event-1', ...data, delivery: { id: 'delivery-1', status: 'PENDING' } };
    return { id: 'event-1', ...data };
  });
  prisma.delivery.create.mockResolvedValue({ id: 'delivery-1', status: 'PENDING', cycle: 1 });
});

test('accepts a valid event and writes an outbox row', async () => {
  const res = await send();
  expect(res.status).toBe(202);
  expect(res.body.data).toMatchObject({ eventId: 'event-1', duplicate: false });
  expect(prisma.outbox.create).toHaveBeenCalledWith({
    data: { deliveryId: 'delivery-1', cycle: 1, attemptNumber: 1 },
  });
});

test.each([
  ['missing data', { ...body, data: undefined }],
  ['bad event type', { ...body, eventType: 'a b\n' }],
  ['bad destination id', { ...body, destinationId: 'abc' }],
  ['null character', { ...body, data: { note: 'a\u0000b' } }],
])('rejects %s', async (_, payload) => {
  const res = await send(payload);
  expect(res.status).toBe(400);
  expect(prisma.event.create).not.toHaveBeenCalled();
});

test('requires an Idempotency-Key', async () => {
  const res = await send(body, null);
  expect(res.status).toBe(400);
});

test('rejects an inactive destination', async () => {
  prisma.destination.findUnique.mockResolvedValue({ isActive: false });
  const res = await send();
  expect(res.status).toBe(422);
});

test('returns the original event for a repeated request', async () => {
  await send();
  const res = await send({ ...body, data: { amount: 2500, orderId: 'order_1' } });
  expect(res.status).toBe(202);
  expect(res.body.data).toMatchObject({ eventId: 'event-1', duplicate: true });
  expect(prisma.event.create).toHaveBeenCalledTimes(1);
});

test('rejects the same key with a different payload', async () => {
  await send();
  const res = await send({ ...body, data: { amount: 1 } });
  expect(res.status).toBe(409);
});

test('handles losing a race on the same key', async () => {
  await send();
  const winner = stored;
  prisma.event.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(winner);
  prisma.event.create.mockRejectedValue({ code: 'P2002' });
  const res = await send();
  expect(res.status).toBe(202);
  expect(res.body.data.duplicate).toBe(true);
});