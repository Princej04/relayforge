const prisma = require('../config/db');
const { sendWebhook } = require('./webhook.service');

const LEASE_MS = 60000;

// Only one worker can move a delivery to PROCESSING for a given attempt
function claim({ deliveryId, cycle, attemptNumber }) {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.delivery.updateMany({
      where: {
        id: deliveryId,
        cycle,
        attemptCount: attemptNumber - 1,
        status: { in: ['PENDING', 'RETRY_SCHEDULED'] },
      },
      data: {
        status: 'PROCESSING',
        attemptCount: attemptNumber,
        lastAttemptAt: new Date(),
        nextAttemptAt: null,
        leaseExpiresAt: new Date(Date.now() + LEASE_MS),
      },
    });
    if (count === 0) return null;

    return tx.deliveryAttempt.create({ data: { deliveryId, cycle, attemptNumber } });
  });
}

function saveResult({ deliveryId, cycle, attemptNumber }, attemptId, result) {
  const succeeded = result.outcome === 'success';
  const status = succeeded ? 'SUCCESS' : 'FAILED';

  return prisma.$transaction(async (tx) => {
    const { count } = await tx.delivery.updateMany({
      where: { id: deliveryId, cycle, attemptCount: attemptNumber, status: 'PROCESSING' },
      data: {
        status,
        leaseExpiresAt: null,
        lastError: succeeded ? null : result.errorMessage,
        completedAt: new Date(),
      },
    });
    // Someone else has taken over this delivery, so leave it alone
    if (count === 0) return 'STALE';

    await tx.deliveryAttempt.update({
      where: { id: attemptId },
      data: {
        status: succeeded ? 'SUCCEEDED' : 'FAILED',
        httpStatusCode: result.statusCode,
        responseBody: result.responseBody,
        errorMessage: result.errorMessage,
        durationMs: result.durationMs,
        completedAt: new Date(),
      },
    });
    return status;
  });
}

async function processDelivery(job) {
  const attempt = await claim(job);
  if (!attempt) return 'SKIPPED';

  const { event } = await prisma.delivery.findUnique({
    where: { id: job.deliveryId },
    include: { event: { include: { destination: true } } },
  });

  const result = event.destination.isActive
    ? await sendWebhook({
        url: event.destination.url,
        eventId: event.id,
        eventType: event.eventType,
        payload: event.payload,
      })
    : { outcome: 'permanent', errorMessage: 'Destination is inactive', durationMs: 0 };

  return saveResult(job, attempt.id, result);
}

module.exports = { processDelivery };