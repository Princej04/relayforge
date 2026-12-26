# RelayForge: Reliable Event Delivery Platform

RelayForge accepts events through a REST API and delivers them to registered webhook URLs in the background. It retries temporary failures, records every attempt, and lets you replay failed deliveries from a dashboard.

**Stack:** Node.js, Express, PostgreSQL, Prisma, Redis, BullMQ, React, Tailwind CSS, Jest, Docker Compose

## Architecture

```mermaid
flowchart LR
  Client[External app] -->|POST /api/v1/events| API[Express API]
  UI[React dashboard] --> API
  API -->|event + delivery + outbox in one transaction| DB[(PostgreSQL)]
  Publisher[Outbox publisher and sweeper] <--> DB
  Publisher -->|jobs| Queue[(Redis / BullMQ)]
  Queue --> Worker[Delivery worker]
  Worker <--> DB
  Worker -->|HTTP POST| Destination[Webhook destination]
```

## Delivery lifecycle

```mermaid
stateDiagram-v2
  [*] --> PENDING
  PENDING --> PROCESSING
  PROCESSING --> SUCCESS
  PROCESSING --> RETRY_SCHEDULED: temporary failure
  RETRY_SCHEDULED --> PROCESSING
  PROCESSING --> FAILED: permanent or 5 attempts used
  FAILED --> PENDING: replay
```

## Design decisions

| Problem | Solution |
|---|---|
| API crashes before queueing a job | Transactional outbox |
| Client sends the same event twice | Unique idempotency key and request hash |
| Two workers get the same job | Conditional update claims the delivery |
| Worker dies mid-delivery | 60 s lease, recovered by a sweeper |
| Temporary destination failure | Exponential backoff (about 1, 2, 4, 8 s) with jitter |
| Old job runs after a replay | Each replay starts a new `cycle` |
| User-supplied URLs (SSRF) | Private addresses blocked at registration and at connection, no redirects |

**Delivery guarantee:** at-least-once. A destination can receive an event more than once and should de-duplicate on the `X-Event-ID` header.

## Run with Docker

```bash
cp .env.example .env   # then set POSTGRES_PASSWORD and API_KEY
docker compose up --build -d
```

Open http://localhost:8080 and enter your API key. For a demo, register `http://mock:4000/ok`, `/fail400` or `/fail500` as a destination.

The Compose file is for local use: it includes a mock receiver and allows it as a private destination.

## API

Every `/api/v1` request needs an `X-API-Key` header.

| Method | Path |
|---|---|
| POST, GET | `/api/v1/destinations` |
| GET, PATCH, DELETE | `/api/v1/destinations/:id` |
| POST, GET | `/api/v1/events` |
| GET | `/api/v1/events/:id` |
| GET | `/api/v1/deliveries`, `/:id`, `/:id/attempts` |
| GET | `/api/v1/dlq`, `/:id` |
| POST | `/api/v1/deliveries/:id/replay`, `/api/v1/dlq/:id/replay` |
| GET | `/api/v1/metrics/summary` |

Sending an event (also needs an `Idempotency-Key` header):

```json
{
  "eventType": "order.completed",
  "destinationId": "<destination id>",
  "data": { "orderId": "order_12345", "amount": 2500 }
}
```

The API replies `202 Accepted`, which means accepted for delivery, not delivered.

## Tests

In `backend`, with a `.env` file and PostgreSQL and Redis running:

```bash
npm test            # unit and API tests
npm run test:int    # real PostgreSQL and Redis
```

The integration tests use a separate `relayforge_test` database. Create it once:

```bash
docker compose exec -T postgres createdb -U relayforge relayforge_test
```

## Limitations

- Single user with one shared API key.
- Designed around one publisher process.
- Webhook requests are not signed.
- The dashboard polls instead of receiving live updates.
- No load testing has been done, so no performance figures are claimed.