const service = require('../services/destination.service');
const {
  createSchema,
  updateSchema,
  paginationSchema,
  parse,
} = require('../validators/destination.validator');

async function create(req, res) {
  const destination = await service.create(parse(createSchema, req.body));
  res.status(201).json({ success: true, data: destination });
}

async function list(req, res) {
  const { items, meta } = await service.list(parse(paginationSchema, req.query));
  res.json({ success: true, data: items, meta });
}

async function getById(req, res) {
  res.json({ success: true, data: await service.getById(req.params.id) });
}

async function update(req, res) {
  const changes = parse(updateSchema, req.body);
  res.json({ success: true, data: await service.update(req.params.id, changes) });
}

async function deactivate(req, res) {
  res.json({ success: true, data: await service.deactivate(req.params.id) });
}

module.exports = { create, list, getById, update, deactivate };