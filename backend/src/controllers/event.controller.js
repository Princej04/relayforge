const service = require('../services/event.service');
const { eventSchema, idempotencyKeySchema } = require('../validators/event.validator');
const { paginationSchema, parse } = require('../validators/destination.validator');

async function create(req, res) {
  const idempotencyKey = parse(idempotencyKeySchema, req.get('Idempotency-Key'));
  const input = parse(eventSchema, req.body);
  const { event, duplicate } = await service.ingest(input, idempotencyKey);

  res.status(202).json({
    success: true,
    data: {
      eventId: event.id,
      deliveryId: event.delivery.id,
      status: event.delivery.status,
      duplicate,
    },
  });
}

async function list(req, res) {
  const { items, meta } = await service.list(parse(paginationSchema, req.query));
  res.json({ success: true, data: items, meta });
}

async function getById(req, res) {
  res.json({ success: true, data: await service.getById(req.params.id) });
}

module.exports = { create, list, getById };