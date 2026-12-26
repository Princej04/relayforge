const { Queue } = require('bullmq');
const createConnection = require('./connection');

const QUEUE_NAME = 'event-delivery';
const connection = createConnection();

const deliveryQueue = new Queue(QUEUE_NAME, {
  connection,
  defaultJobOptions: { attempts: 1, removeOnComplete: true, removeOnFail: true },
});

async function closeQueue() {
  await deliveryQueue.close();
  await connection.quit();
}

module.exports = { QUEUE_NAME, deliveryQueue, closeQueue };