const { Worker } = require('bullmq');
const createConnection = require('./queues/connection');
const { QUEUE_NAME } = require('./queues/delivery.queue');
const { processDelivery } = require('./services/delivery.service');
const prisma = require('./config/db');

const connection = createConnection();

const worker = new Worker(
  QUEUE_NAME,
  async (job) => {
    const status = await processDelivery(job.data);
    console.log(`Delivery ${job.data.deliveryId}: ${status}`);
  },
  { connection, concurrency: 5 }
);

worker.on('ready', () => console.log(`Worker ready (pid ${process.pid})`));
worker.on('failed', (job, err) => console.error(`Job ${job?.id} failed:`, err.message));
worker.on('error', (err) => console.error('Worker error:', err.message));

async function shutdown() {
  console.log('Shutting down worker');
  await worker.close();
  await connection.quit();
  await prisma.$disconnect();
  process.exit(0);
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);