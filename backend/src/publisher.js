const { setTimeout: sleep } = require('node:timers/promises');
const prisma = require('./config/db');
const { closeQueue } = require('./queues/delivery.queue');
const { publishBatch } = require('./publishers/outbox.publisher');
const { recoverExpiredLeases, republishOverdue } = require('./services/recovery.service');

const POLL_MS = 1000;
const RETRY_MS = 5000;
const SWEEP_MS = 10000;
const stop = new AbortController();

async function sweep() {
  const recovered = await recoverExpiredLeases();
  if (recovered) console.log(`Recovered ${recovered} stuck delivery(ies)`);
  const republished = await republishOverdue();
  if (republished) console.log(`Republishing ${republished} overdue job(s)`);
}

async function run() {
  console.log('Publisher started');
  let lastSweep = 0;
  while (!stop.signal.aborted) {
    let wait = POLL_MS;
    try {
      if (Date.now() - lastSweep >= SWEEP_MS) {
        lastSweep = Date.now();
        await sweep();
      }
      const { published, failed } = await publishBatch();
      if (published) console.log(`Published ${published} job(s)`);
      if (failed) {
        console.error('Publish failed, will retry');
        wait = RETRY_MS;
      } else if (published) {
        wait = 0;
      }
    } catch (err) {
      console.error('Publisher error:', err.message);
      wait = RETRY_MS;
    }
    await sleep(wait, null, { signal: stop.signal }).catch(() => {});
  }

  console.log('Shutting down publisher');
  // Do not hang on exit if Redis is unreachable
  setTimeout(() => process.exit(0), 3000).unref();
  await closeQueue();
  await prisma.$disconnect();
  process.exit(0);
}

process.once('SIGINT', () => stop.abort());
process.once('SIGTERM', () => stop.abort());

run();