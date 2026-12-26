const prisma = require('../config/db');
const { settle } = require('./retry.service');

const OVERDUE_MS = 5 * 60 * 1000;

// A worker that dies mid-delivery leaves the row in PROCESSING
async function recoverExpiredLeases() {
  const expired = await prisma.delivery.findMany({
    where: { status: 'PROCESSING', leaseExpiresAt: { lt: new Date() } },
    take: 50,
  });

  let recovered = 0;
  for (const delivery of expired) {
    const error = 'Worker stopped before saving a result';
    const status = await prisma.$transaction(async (tx) => {
      const next = await settle(
        tx,
        delivery,
        { outcome: 'retryable', errorMessage: error },
        { leaseExpiresAt: { lt: new Date() } }
      );
      if (!next) return null;

      await tx.deliveryAttempt.updateMany({
        where: {
          deliveryId: delivery.id,
          cycle: delivery.cycle,
          attemptNumber: delivery.attemptCount,
          status: 'IN_PROGRESS',
        },
        data: { status: 'ABANDONED', errorMessage: error, completedAt: new Date() },
      });
      return next;
    });
    if (status) recovered += 1;
  }
  return recovered;
}

// Covers jobs that were published but then lost, for example if Redis lost data
async function republishOverdue() {
  const cutoff = new Date(Date.now() - OVERDUE_MS);
  const overdue = await prisma.delivery.findMany({
    where: {
      status: { in: ['PENDING', 'RETRY_SCHEDULED'] },
      nextAttemptAt: { lt: cutoff },
    },
    orderBy: { nextAttemptAt: 'asc' },
    take: 50,
  });

  let republished = 0;
  for (const delivery of overdue) {
    const { count } = await prisma.outbox.updateMany({
      where: {
        deliveryId: delivery.id,
        cycle: delivery.cycle,
        attemptNumber: delivery.attemptCount + 1,
        status: 'PUBLISHED',
        publishedAt: { lt: cutoff },
      },
      data: { status: 'PENDING' },
    });
    republished += count;
  }
  return republished;
}

module.exports = { recoverExpiredLeases, republishOverdue };