const crypto = require('node:crypto');
const prisma = require('../config/db');
const canonicalJson = require('../utils/canonicalJson');
const { HttpError } = require('../utils/errors');

function hashRequest({ eventType, destinationId, data }) {
  return crypto
    .createHash('sha256')
    .update(canonicalJson([eventType, destinationId, data]))
    .digest('hex');
}

function findByKey(idempotencyKey) {
  return prisma.event.findUnique({
    where: { idempotencyKey },
    include: { delivery: true },
  });
}

function replayExisting(event, requestHash) {
  if (event.requestHash !== requestHash) {
    throw new HttpError(409, 'Idempotency-Key was already used with a different request');
  }
  return { event, duplicate: true };
}

async function ingest(input, idempotencyKey) {
  const requestHash = hashRequest(input);

  const existing = await findByKey(idempotencyKey);
  if (existing) return replayExisting(existing, requestHash);

  const destination = await prisma.destination.findUnique({
    where: { id: input.destinationId },
  });
  if (!destination) throw new HttpError(404, 'Destination not found');
  if (!destination.isActive) throw new HttpError(422, 'Destination is inactive');

  try {
    const event = await prisma.$transaction(async (tx) => {
      const created = await tx.event.create({
        data: {
          destinationId: input.destinationId,
          eventType: input.eventType,
          payload: input.data,
          idempotencyKey,
          requestHash,
        },
      });
      const delivery = await tx.delivery.create({ data: { eventId: created.id } });
      await tx.outbox.create({
        data: { deliveryId: delivery.id, cycle: delivery.cycle, attemptNumber: 1 },
      });
      return { ...created, delivery };
    });
    return { event, duplicate: false };
  } catch (err) {
    // Another request with the same key committed first
    if (err.code !== 'P2002') throw err;
    const winner = await findByKey(idempotencyKey);
    if (!winner) throw err;
    return replayExisting(winner, requestHash);
  }
}

async function list({ page, limit }) {
  const [items, total] = await prisma.$transaction([
    prisma.event.findMany({
      omit: { requestHash: true },
      include: { delivery: { select: { id: true, status: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.event.count(),
  ]);
  return { items, meta: { page, limit, total } };
}

async function getById(id) {
  const event = await prisma.event.findUnique({
    where: { id },
    omit: { requestHash: true },
    include: { delivery: true },
  });
  if (!event) throw new HttpError(404, 'Event not found');
  return event;
}

module.exports = { ingest, list, getById };