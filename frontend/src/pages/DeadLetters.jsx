import { useCallback, useState } from 'react'
import { Link } from 'react-router'
import Pagination from '../components/Pagination'
import ReplayButton from '../components/ReplayButton'
import { usePolling } from '../hooks/usePolling'
import { listDeadLetters } from '../services/api'

export default function DeadLetters() {
  const [page, setPage] = useState(1)
  const load = useCallback(() => listDeadLetters(page), [page])
  const { data, error, refresh } = usePolling(load)

  return (
    <>
      <h1 className="text-2xl font-bold">Dead Letter Queue</h1>
      {error && <p className="mt-4 text-red-600">{error}</p>}
      {!data && !error && <p className="mt-4 text-slate-500">Loading...</p>}
      {data && (
        <>
          <ul className="mt-4 divide-y divide-slate-200 rounded bg-white shadow">
            {data.data.length === 0 && <li className="p-4 text-slate-500">No failed deliveries.</li>}
            {data.data.map((delivery) => (
              <li key={delivery.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{delivery.event.eventType}</p>
                  <p className="text-sm text-red-600">{delivery.lastError}</p>
                  <p className="text-sm text-slate-500">Attempts: {delivery.attemptCount}</p>
                </div>
                <Link className="text-blue-600" to={`/deliveries/${delivery.id}`}>
                  Details
                </Link>
                <ReplayButton deliveryId={delivery.id} onReplayed={refresh} />
              </li>
            ))}
          </ul>
          <Pagination meta={data.meta} onChange={setPage} />
        </>
      )}
    </>
  )
}