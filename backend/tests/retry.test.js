jest.mock('../src/config/db', () => ({
  delivery: { findMany: jest.fn(), updateMany: jest.fn() },
  deliveryAttempt: { updateMany: jest.fn() },
  outbox: { create: jest.fn(), updateMany: jest.fn() },
  $transaction: jest.fn(),
}));

const prisma = require('../src/config/db');
const { retryDelay, settle } = require('../src/services/retry.service');
const { recoverExpiredLeases, republishOverdue } = require('../src/services/recovery.service');

const delivery = { id: 'd1', cycle: 1, attemptCount: 1, maxAttempts: 5 };
const temporary = { outcome: 'retryable', errorMessage: 'HTTP 500' };

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(Math, 'random').mockReturnValue(0);
  prisma.$transaction.mockImplementation((work) => work(prisma));
  prisma.delivery.updateMany.mockResolvedValue({ count: 1 });
});

afterEach(() => jest.restoreAllMocks());

test('doubles the delay after each attempt', () => {
  expect([1, 2, 3, 4].map((n) => retryDelay(n))).toEqual([1000, 2000, 4000, 8000]);
});

test('respects a longer Retry-After, up to one hour', () => {
  expect(retryDelay(1, '30')).toBe(30000);
  expect(retryDelay(1, '999999')).toBe(3600000);
  expect(retryDelay(3, '1')).toBe(4000);
});

test('schedules the next attempt through the outbox', async () => {
  await expect(settle(prisma, delivery, temporary)).resolves.toBe('RETRY_SCHEDULED');
  expect(prisma.outbox.create.mock.calls[0][0].data).toMatchObject({
    deliveryId: 'd1',
    cycle: 1,
    attemptNumber: 2,
  });
});

test.each([
  ['attempts run out', { ...delivery, attemptCount: 5 }, temporary],
  ['the failure is permanent', delivery, { outcome: 'permanent' }],
])('fails when %s', async (_, row, result) => {
  await expect(settle(prisma, row, result)).resolves.toBe('FAILED');
  expect(prisma.outbox.create).not.toHaveBeenCalled();
});

test('recovers a delivery whose worker stopped', async () => {
  prisma.delivery.findMany.mockResolvedValue([delivery]);
  await expect(recoverExpiredLeases()).resolves.toBe(1);
  expect(prisma.deliveryAttempt.updateMany.mock.calls[0][0].data.status).toBe('ABANDONED');
  expect(prisma.outbox.create).toHaveBeenCalled();
});

test('leaves a delivery alone if it finished in the meantime', async () => {
  prisma.delivery.findMany.mockResolvedValue([delivery]);
  prisma.delivery.updateMany.mockResolvedValue({ count: 0 });
  await expect(recoverExpiredLeases()).resolves.toBe(0);
  expect(prisma.outbox.create).not.toHaveBeenCalled();
});

test('republishes an overdue delivery', async () => {
  prisma.delivery.findMany.mockResolvedValue([delivery]);
  prisma.outbox.updateMany.mockResolvedValue({ count: 1 });
  await expect(republishOverdue()).resolves.toBe(1);
  expect(prisma.outbox.updateMany.mock.calls[0][0].where.attemptNumber).toBe(2);
});