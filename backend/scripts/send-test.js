const { setTimeout: sleep } = require('node:timers/promises');

const base = `http://localhost:${process.env.PORT || 3000}/api/v1`;
const mode = process.argv[2] || 'ok';

async function call(path, body, extraHeaders) {
  const res = await fetch(`${base}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': process.env.API_KEY,
      ...extraHeaders,
    },
    body: body && JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(json.error)}`);
  return json.data;
}

async function main() {
  const destination = await call('/destinations', {
    name: `Mock ${mode}`,
    url: `http://localhost:4000/${mode}`,
  });
  const { eventId } = await call(
    '/events',
    { eventType: 'order.completed', destinationId: destination.id, data: { mode } },
    { 'Idempotency-Key': `test-${Date.now()}` }
  );

  for (let i = 0; i < 90; i += 1) {
    await sleep(1000);
    const { delivery } = await call(`/events/${eventId}`);
    if (['SUCCESS', 'FAILED'].includes(delivery.status)) {
      console.log(mode, delivery.status, `attempts=${delivery.attemptCount}`, delivery.lastError || '');
      return;
    }
  }
  console.log('Not finished. Are the publisher and worker running?');
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});