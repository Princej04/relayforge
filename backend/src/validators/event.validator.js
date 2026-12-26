const { z } = require('zod');

const eventSchema = z.strictObject({
  eventType: z
    .string()
    .max(100)
    .regex(/^[A-Za-z0-9_.-]+$/, 'Use letters, numbers, dot, dash or underscore'),
  destinationId: z.uuid(),
  data: z.record(z.string(), z.unknown()),
});

const idempotencyKeySchema = z
  .string({ error: 'Idempotency-Key header is required' })
  .min(1)
  .max(255);

module.exports = { eventSchema, idempotencyKeySchema };