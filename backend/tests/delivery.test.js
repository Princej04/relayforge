jest.mock('../src/config/db', () => ({
  delivery: { updateMany: jest.fn(), findUnique: jest.fn() },
  deliveryAttempt: { create: jest.fn(), update: jest.fn() },
  $transaction: jest.fn(),
}));
jest.mock('../src/services/webhook.service', () => ({ sendWebhook: jest.fn() }));

const prisma = require('../src/config/db');
const { sendWebhook } = require('../src/services/webhook.service');
const { processDelivery } = require('../src/services/delivery.service');

const job = { deliveryId: 'd1', cycle: 1, attemptNumber: 1 };
const destination = { url: 'https://example.com', isActive: true };

beforeEach(() => {
  jest.resetAllMocks();
  prisma.$transaction.mockImplementation((work) => work(prisma));
  prisma.delivery.updateMany.mockResolvedValue({ count: 1 });
  prisma.delivery.findUnique.mockResolvedValue({ event: { id: 'e1', destination } });
  prisma.deliveryAttempt.create.mockResolvedValue({ id: 'a1' });
  sendWebhook.mockResolvedValue({ outcome: 'success', statusCode: 200, durationMs: 5 });
});

test('delivers and records the attempt', async () => {
  await expect(processDelivery(job)).resolves.toBe('SUCCESS');
  expect(prisma.deliveryAttempt.update.mock.calls[0][0].data.status).toBe('SUCCEEDED');
});

test('skips a duplicate job without sending', async () => {
  prisma.delivery.updateMany.mockResolvedValue({ count: 0 });
  await expect(processDelivery(job)).resolves.toBe('SKIPPED');
  expect(sendWebhook).not.toHaveBeenCalled();
});

test('records a failed delivery', async () => {
  sendWebhook.mockResolvedValue({ outcome: 'permanent', errorMessage: 'HTTP 400' });
  await expect(processDelivery(job)).resolves.toBe('FAILED');
});

test('does not send to an inactive destination', async () => {
  prisma.delivery.findUnique.mockResolvedValue({
    event: { destination: { isActive: false } },
  });
  await expect(processDelivery(job)).resolves.toBe('FAILED');
  expect(sendWebhook).not.toHaveBeenCalled();
});

test('does not overwrite a delivery that moved on', async () => {
  prisma.delivery.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
  await expect(processDelivery(job)).resolves.toBe('STALE');
  expect(prisma.deliveryAttempt.update).not.toHaveBeenCalled();
});