const prisma = require('../config/db');
const { HttpError } = require('../utils/errors');
const { validateDestinationUrl } = require('../utils/urlGuard');

async function create({ name, url }) {
  const safeUrl = await validateDestinationUrl(url);
  return prisma.destination.create({ data: { name, url: safeUrl } });
}

async function list({ page, limit }) {
  const [items, total] = await prisma.$transaction([
    prisma.destination.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.destination.count(),
  ]);
  return { items, meta: { page, limit, total } };
}

async function getById(id) {
  const destination = await prisma.destination.findUnique({ where: { id } });
  if (!destination) throw new HttpError(404, 'Destination not found');
  return destination;
}

async function update(id, changes) {
  const data = { ...changes };
  if (data.url) data.url = await validateDestinationUrl(data.url);
  return prisma.destination.update({ where: { id }, data });
}

function deactivate(id) {
  return prisma.destination.update({ where: { id }, data: { isActive: false } });
}

module.exports = { create, list, getById, update, deactivate };