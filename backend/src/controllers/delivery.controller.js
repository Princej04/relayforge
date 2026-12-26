const { z } = require('zod');
const service = require('../services/deliveryApi.service');
const { paginationSchema, parse } = require('../validators/destination.validator');

const listSchema = paginationSchema.extend({
  status: z.enum(['PENDING', 'PROCESSING', 'SUCCESS', 'RETRY_SCHEDULED', 'FAILED']).optional(),
});

async function list(req, res) {
  const { items, meta } = await service.list(parse(listSchema, req.query));
  res.json({ success: true, data: items, meta });
}

async function listDeadLetters(req, res) {
  const pagination = parse(paginationSchema, req.query);
  const { items, meta } = await service.list({ ...pagination, status: 'FAILED' });
  res.json({ success: true, data: items, meta });
}

async function getById(req, res) {
  res.json({ success: true, data: await service.getById(req.params.id) });
}

async function getDeadLetter(req, res) {
  res.json({ success: true, data: await service.getDeadLetter(req.params.id) });
}

async function getAttempts(req, res) {
  const pagination = parse(paginationSchema, req.query);
  const { items, meta } = await service.getAttempts(req.params.id, pagination);
  res.json({ success: true, data: items, meta });
}

async function replay(req, res) {
  res.status(202).json({ success: true, data: await service.replay(req.params.id) });
}

async function summary(req, res) {
  res.json({ success: true, data: await service.summary() });
}

module.exports = {
  list,
  listDeadLetters,
  getById,
  getDeadLetter,
  getAttempts,
  replay,
  summary,
};