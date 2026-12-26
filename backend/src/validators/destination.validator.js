const { z } = require('zod');
const { HttpError } = require('../utils/errors');

const name = z.string().trim().min(1).max(100);
const url = z.string().trim().max(2048);

const createSchema = z.strictObject({ name, url });

const updateSchema = z
  .strictObject({ name, url, isActive: z.boolean() })
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Provide at least one field');

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

function parse(schema, input) {
  const result = schema.safeParse(input);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    throw new HttpError(400, 'Validation failed', details);
  }
  return result.data;
}

module.exports = { createSchema, updateSchema, paginationSchema, parse };