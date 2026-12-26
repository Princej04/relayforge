jest.mock('../src/config/db', () => ({ $transaction: jest.fn() }));
jest.mock('../src/queues/delivery.queue', () => ({ deliveryQueue: { add: jest.fn() } }));

const prisma = require('../src/config/db');
const { deliveryQueue } = require('../src/queues/delivery.queue');
const { publishBatch } = require('../src/publishers/outbox.publisher');

const row = (id) => ({
  id,
  eventId: `event-${id}`,
  deliveryId: `delivery-${id}`,
  cycle: 1,
  attemptNumber: 1,
  availableAt: new Date(),
});

let tx;

beforeEach(() => {
  jest.resetAllMocks();
  tx = { $queryRaw: jest.fn(), outbox: { update: jest.fn() } };
  prisma.$transaction.mockImplementation((work) => work(tx));
});

const statuses = () => tx.outbox.update.mock.calls.map(([args]) => args.data.status);

test('publishes pending rows and marks them published', async () => {
  tx.$queryRaw.mockResolvedValue([row('1'), row('2')]);
  await expect(publishBatch()).resolves.toEqual({ published: 2, failed: false });
  expect(deliveryQueue.add).toHaveBeenCalledWith(
    'deliver',
    { eventId: 'event-1', deliveryId: 'delivery-1', cycle: 1, attemptNumber: 1 },
    { jobId: 'delivery-1-1-1', delay: 0 }
  );
  expect(statuses()).toEqual(['PUBLISHED', 'PUBLISHED']);
});

test('delays a job that is not due yet', async () => {
  tx.$queryRaw.mockResolvedValue([{ ...row('1'), availableAt: new Date(Date.now() + 8000) }]);
  await publishBatch();
  const { delay } = deliveryQueue.add.mock.calls[0][2];
  expect(delay).toBeGreaterThan(7000);
  expect(delay).toBeLessThanOrEqual(8000);
});

test('leaves the row pending when publishing fails', async () => {
  tx.$queryRaw.mockResolvedValue([row('1'), row('2')]);
  deliveryQueue.add.mockRejectedValue(new Error('Redis down'));
  await expect(publishBatch()).resolves.toEqual({ published: 0, failed: true });
  expect(deliveryQueue.add).toHaveBeenCalledTimes(1);
  expect(statuses()).toEqual([undefined]);
});

test('a republished row reuses the same job ID', async () => {
  tx.$queryRaw.mockResolvedValue([row('1')]);
  await publishBatch();
  await publishBatch();
  const ids = deliveryQueue.add.mock.calls.map((call) => call[2].jobId);
  expect(ids).toEqual(['delivery-1-1-1', 'delivery-1-1-1']);
});