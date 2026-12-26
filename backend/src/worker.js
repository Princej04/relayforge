const { Worker } = require('bullmq');
const createConnection = require('./queues/connection');
const { QUEUE_NAME } = require('./queues/delivery.queue');

const connection = createConnection();

const worker = new Worker(
  QUEUE_NAME,
  async (job) => {
    console.log(`Processing job ${job.id}`, job.data);
  },
  { connection, concurrency: 5 }
);

worker.on('ready', () => console.log('Worker ready'));
worker.on('completed', (job) => console.log(`Job ${job.id} completed`));
worker.on('failed', (job, err) => console.error(`Job ${job?.id} failed:`, err.message));
worker.on('error', (err) => console.error('Worker error:', err.message));

async function shutdown() {
  console.log('Shutting down worker');
  await worker.close();
  await connection.quit();
  process.exit(0);
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);