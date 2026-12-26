import { useCallback } from 'react'
import { useParams } from 'react-router'
import ReplayButton from '../components/ReplayButton'
import StatusBadge from '../components/StatusBadge'
import { usePolling } from '../hooks/usePolling'
import { getAttempts, getDelivery } from '../services/api'

export default function DeliveryDetails() {
  const { id } = useParams()
  const load = useCallback(async () => {
    const [delivery, attempts] = await Promise.all([getDelivery(id), getAttempts(id)])
    return { delivery, attempts: attempts.data }
  }, [id])
  const { data, error, refresh } = usePolling(load, 2000)

  if (!data) return <p className={error ? 'text-red-600' : 'text-slate-500'}>{error || 'Loading...'}</p>

  const { delivery, attempts } = data
  const { event } = delivery

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{event.eventType}</h1>
        <StatusBadge status={delivery.status} />
        {delivery.status === 'FAILED' && (
          <ReplayButton deliveryId={delivery.id} onReplayed={refresh} />
        )}
      </div>
      {error && <p className="mt-2 text-red-600">{error}</p>}

      <div className="mt-4 rounded bg-white p-4 text-sm shadow">
        <p className="break-all">
          <span className="text-slate-500">Destination:</span> {event.destination.name} (
          {event.destination.url})
        </p>
        <p className="break-all">
          <span className="text-slate-500">Event ID:</span> {event.id}
        </p>
        {delivery.nextAttemptAt && delivery.status === 'RETRY_SCHEDULED' && (
          <p>
            <span className="text-slate-500">Next attempt:</span>{' '}
            {new Date(delivery.nextAttemptAt).toLocaleTimeString()}
          </p>
        )}
        <pre className="mt-3 overflow-x-auto rounded bg-slate-100 p-3">
          {JSON.stringify(event.payload, null, 2)}
        </pre>
      </div>

      <h2 className="mt-6 text-lg font-bold">Attempts</h2>
      <ul className="mt-2 divide-y divide-slate-200 rounded bg-white shadow">
        {attempts.length === 0 && <li className="p-4 text-slate-500">No attempts yet.</li>}
        {attempts.map((attempt) => (
          <li key={attempt.id} className="p-4 text-sm">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-medium">
                Cycle {attempt.cycle}, attempt {attempt.attemptNumber}
              </span>
              <StatusBadge status={attempt.status} />
              {attempt.httpStatusCode && <span>HTTP {attempt.httpStatusCode}</span>}
              {attempt.durationMs != null && <span>{attempt.durationMs} ms</span>}
              <span className="text-slate-500">
                {new Date(attempt.startedAt).toLocaleTimeString()}
              </span>
            </div>
            {attempt.errorMessage && <p className="mt-1 text-red-600">{attempt.errorMessage}</p>}
            {attempt.responseBody && (
              <p className="mt-1 break-all text-slate-500">Response: {attempt.responseBody}</p>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}