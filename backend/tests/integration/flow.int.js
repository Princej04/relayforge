const http = require('node:http');
const request = require('supertest');
const app = require('../../src/app');
const prisma = require('../../src/config/db');
const redis = require('../../src/config/redis');
const { deliveryQueue, closeQueue } = require('../../src/queues/delivery.queue');
const { publishBatch } = require('../../src/publishers/outbox.publisher');
const { processDelivery } = require('../../src/services/delivery.service');

// These tests delete data, so refuse to run against any other database
if (!new URL(process.env.DATABASE_URL).pathname.endsWith('_test')) {
  throw new Error('Run integration tests with: npm run test:int');
}

let server;
let destination;
let responseStatus;
let hits;

beforeAll((done) => {
  server = http.createServer((req, res) => {
    hits += 1;
    res.writeHead(responseStatus);
    res.end();
  });
  server.listen(0, '127.0.0.1', () => {
    process.env.ALLOWED_PRIVATE_HOSTS = `127.0.0.1:${server.address().port}`;
    done();
  });
});

beforeEach(async () => {
  responseStatus = 200;
  hits = 0;
  await prisma.deliveryAttempt.deleteMany();
  await prisma.outbox.deleteMany();
  await prisma.delivery.deleteMany();
  await prisma.event.deleteMany();
  await prisma.destination.deleteMany();
  await deliveryQueue.obliterate({ force: true });
  destination = await prisma.destination.create({
    data: { name: 'Test', url: `http://127.0.0.1:${server.address().port}/` },
  });
});

afterAll(async () => {
  server.close();
  await closeQueue();
  await prisma.$disconnect();
  redis.disconnect();
});

const sendEvent = () =>
  request(app)
    .post('/api/v1/events')
    .set('X-API-Key', 'test-key')
    .set('Idempotency-Key', 'order-1')
    .send({ eventType: 'order.completed', destinationId: destination.id, data: { id: 1 } });

async function publishedJob() {
  await publishBatch();
  const [job] = await deliveryQueue.getJobs(['waiting']);
  return job.data;
}

test('ten simultaneous requests create exactly one event', async () => {
  const responses = await Promise.all(Array.from({ length: 10 }, sendEvent));

  expect(responses.map((r) => r.status)).toEqual(Array(10).fill(202));
  expect(new Set(responses.map((r) => r.body.data.eventId)).size).toBe(1);
  expect(await prisma.event.count()).toBe(1);
  expect(await prisma.delivery.count()).toBe(1);
  expect(await prisma.outbox.count()).toBe(1);
});

test('two workers with the same job deliver it once', async () => {
  await sendEvent();
  const job = await publishedJob();

  const results = await Promise.all([processDelivery(job), processDelivery(job)]);

  expect(results.sort()).toEqual(['SKIPPED', 'SUCCESS']);
  expect(hits).toBe(1);
  expect(await prisma.deliveryAttempt.count()).toBe(1);
});

test('a temporary failure schedules a retry through the outbox', async () => {
  responseStatus = 500;
  await sendEvent();

  await expect(processDelivery(await publishedJob())).resolves.toBe('RETRY_SCHEDULED');

  const next = await prisma.outbox.findFirst({ where: { attemptNumber: 2 } });
  expect(next.status).toBe('PENDING');
});