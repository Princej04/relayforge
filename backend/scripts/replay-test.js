const { setTimeout: sleep } = require('node:timers/promises');

const base = `http://localhost:${process.env.PORT || 3000}/api/v1`;

async function call(method, path, body, extraHeaders) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': process.env.API_KEY,
      ...extraHeaders,
    },
    body: body && JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${res.status} ${json.error.message}`);
  return json.data;
}

async function waitForResult(deliveryId) {
  for (let i = 0; i < 30; i += 1) {
    await sleep(1000);
    const { status } = await call('GET', `/deliveries/${deliveryId}`);
    if (['SUCCESS', 'FAILED'].includes(status)) return status;
  }
  throw new Error('Not finished. Are the publisher, worker and mock receiver running?');
}

async function main() {
  const destination = await call('POST', '/destinations', {
    name: 'Replay demo',
    url: 'http://localhost:4000/fail400',
  });
  const { deliveryId } = await call(
    'POST',
    '/events',
    { eventType: 'order.completed', destinationId: destination.id, data: { demo: true } },
    { 'Idempotency-Key': `replay-${Date.now()}` }
  );
  console.log('First run:', await waitForResult(deliveryId));

  await call('PATCH', `/destinations/${destination.id}`, { url: 'http://localhost:4000/ok' });
  await call('POST', `/dlq/${deliveryId}/replay`);
  console.log('After replay:', await waitForResult(deliveryId));

  const attempts = await call('GET', `/deliveries/${deliveryId}/attempts`);
  for (const a of attempts) {
    console.log(`  cycle ${a.cycle} attempt ${a.attemptNumber}: ${a.status} ${a.httpStatusCode}`);
  }

  try {
    await call('POST', `/dlq/${deliveryId}/replay`);
  } catch (err) {
    console.log('Second replay:', err.message);
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});