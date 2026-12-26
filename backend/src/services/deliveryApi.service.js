const prisma = require('../config/db');
const { HttpError } = require('../utils/errors');

async function paginate(model, args, { page, limit }) {
  const [items, total] = await prisma.$transaction([
    model.findMany({ ...args, skip: (page - 1) * limit, take: limit }),
    model.count({ where: args.where }),
  ]);
  return { items, meta: { page, limit, total } };
}

function list({ page, limit, status }) {
  return paginate(
    prisma.delivery,
    {
      where: status ? { status } : {},
      include: { event: { select: { eventType: true, destinationId: true } } },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    },
    { page, limit }
  );
}

async function getById(id) {
  const delivery = await prisma.delivery.findUnique({
    where: { id },
    include: { event: { omit: { requestHash: true }, include: { destination: true } } },
  });
  if (!delivery) throw new HttpError(404, 'Delivery not found');
  return delivery;
}

async function getAttempts(deliveryId, pagination) {
  await getById(deliveryId);
  return paginate(
    prisma.deliveryAttempt,
    { where: { deliveryId }, orderBy: [{ cycle: 'asc' }, { attemptNumber: 'asc' }] },
    pagination
  );
}

// The dead letter queue is simply the deliveries in FAILED
async function getDeadLetter(id) {
  const delivery = await getById(id);
  if (delivery.status !== 'FAILED') throw new HttpError(404, 'Failed delivery not found');
  return delivery;
}

async function replay(id) {
  const delivery = await getById(id);
  if (delivery.status !== 'FAILED') {
    throw new HttpError(409, 'Only failed deliveries can be replayed');
  }
  if (!delivery.event.destination.isActive) {
    throw new HttpError(422, 'Destination is inactive');
  }

  const cycle = delivery.cycle + 1;
  await prisma.$transaction(async (tx) => {
    // Matching the old cycle means two replay clicks cannot both succeed
    const { count } = await tx.delivery.updateMany({
      where: { id, cycle: delivery.cycle, status: 'FAILED' },
      data: {
        status: 'PENDING',
        cycle,
        attemptCount: 0,
        nextAttemptAt: new Date(),
        leaseExpiresAt: null,
        lastError: null,
        completedAt: null,
      },
    });
    if (count === 0) throw new HttpError(409, 'Delivery was already replayed');

    await tx.outbox.create({ data: { deliveryId: id, cycle, attemptNumber: 1 } });
  });

  return { id, status: 'PENDING', cycle };
}

async function summary() {
  const [totalEvents, groups] = await Promise.all([
    prisma.event.count(),
    prisma.delivery.groupBy({ by: ['status'], _count: { _all: true } }),
  ]);
  const counts = Object.fromEntries(groups.map((g) => [g.status, g._count._all]));
  const count = (status) => counts[status] || 0;

  return {
    totalEvents,
    successful: count('SUCCESS'),
    failed: count('FAILED'),
    pending: count('PENDING') + count('PROCESSING') + count('RETRY_SCHEDULED'),
  };
}

module.exports = { list, getById, getAttempts, getDeadLetter, replay, summary };