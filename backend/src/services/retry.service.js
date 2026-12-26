const BASE_DELAY_MS = 1000;
const MAX_DELAY_MS = 60 * 60 * 1000;

// Retry-After is either a number of seconds or an HTTP date
function parseRetryAfter(value) {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return Number(value) * 1000;
  const date = Date.parse(value);
  return Number.isNaN(date) ? 0 : Math.max(0, date - Date.now());
}

function retryDelay(attemptNumber, retryAfter) {
  const backoff = BASE_DELAY_MS * 2 ** (attemptNumber - 1);
  const jitter = Math.random() * backoff * 0.2;
  const delay = Math.max(backoff + jitter, parseRetryAfter(retryAfter));
  return Math.round(Math.min(delay, MAX_DELAY_MS));
}

// The one place that decides what happens after an attempt
async function settle(tx, delivery, result, extraWhere = {}) {
  const { id, cycle, attemptCount, maxAttempts } = delivery;
  const succeeded = result.outcome === 'success';
  const retry = result.outcome === 'retryable' && attemptCount < maxAttempts;

  let status = 'FAILED';
  if (succeeded) status = 'SUCCESS';
  if (retry) status = 'RETRY_SCHEDULED';

  const nextAttemptAt = retry
    ? new Date(Date.now() + retryDelay(attemptCount, result.retryAfter))
    : null;

  const { count } = await tx.delivery.updateMany({
    where: { id, cycle, attemptCount, status: 'PROCESSING', ...extraWhere },
    data: {
      status,
      nextAttemptAt,
      leaseExpiresAt: null,
      lastError: succeeded ? null : result.errorMessage,
      completedAt: retry ? null : new Date(),
    },
  });
  if (count === 0) return null;

  if (retry) {
    await tx.outbox.create({
      data: {
        deliveryId: id,
        cycle,
        attemptNumber: attemptCount + 1,
        availableAt: nextAttemptAt,
      },
    });
  }
  return status;
}

module.exports = { retryDelay, settle };