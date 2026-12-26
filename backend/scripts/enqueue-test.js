const { deliveryQueue, closeQueue } = require('../src/queues/delivery.queue');

async function main() {
  const job = await deliveryQueue.add('deliver', {
    eventId: 'evt_test',
    deliveryId: 'delivery_test',
  });
  console.log(`Added job ${job.id}`);
  await closeQueue();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});