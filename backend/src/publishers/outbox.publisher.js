const { setTimeout: sleep } = require('node:timers/promises');
const prisma = require('../config/db');
const { deliveryQueue } = require('../queues/delivery.queue');

const ADD_TIMEOUT_MS = 2000;

// BullMQ waits for Redis to come back, so put a limit on how long we wait
async function withTimeout(promise, ms) {
  const timer = new AbortController();
  const timeout = sleep(ms, null, { signal: timer.signal }).then(() => {
    throw new Error('Timed out publishing to Redis');
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    timer.abort();
  }
}

function addJob(row) {
  return deliveryQueue.add(
    'deliver',
    {
      eventId: row.eventId,
      deliveryId: row.deliveryId,
      cycle: row.cycle,
      attemptNumber: row.attemptNumber,
    },
    {
      jobId: `${row.deliveryId}-${row.cycle}-${row.attemptNumber}`,
      delay: Math.max(0, row.availableAt.getTime() - Date.now()),
    }
  );
}

async function publishBatch(size = 10) {
  return prisma.$transaction(
    async (tx) => {
      const rows = await tx.$queryRaw`
        SELECT o.id, o."deliveryId", o.cycle, o."attemptNumber", o."availableAt", d."eventId"
        FROM "Outbox" o
        JOIN "Delivery" d ON d.id = o."deliveryId"
        WHERE o.status = 'PENDING'
        ORDER BY o."createdAt"
        LIMIT ${size}
        FOR UPDATE OF o SKIP LOCKED`;

      let published = 0;
      for (const row of rows) {
        try {
          await withTimeout(addJob(row), ADD_TIMEOUT_MS);
        } catch (err) {
          await tx.outbox.update({
            where: { id: row.id },
            data: { publishTries: { increment: 1 }, lastError: err.message },
          });
          return { published, failed: true };
        }
        await tx.outbox.update({
          where: { id: row.id },
          data: {
            status: 'PUBLISHED',
            publishedAt: new Date(),
            publishTries: { increment: 1 },
            lastError: null,
          },
        });
        published += 1;
      }
      return { published, failed: false };
    },
    { timeout: 15000 }
  );
}

module.exports = { publishBatch };