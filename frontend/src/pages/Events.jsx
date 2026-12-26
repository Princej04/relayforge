import { useCallback, useState } from 'react'
import { Link } from 'react-router'
import Pagination from '../components/Pagination'
import StatusBadge from '../components/StatusBadge'
import { usePolling } from '../hooks/usePolling'
import { listEvents } from '../services/api'

export default function Events() {
  const [page, setPage] = useState(1)
  const load = useCallback(() => listEvents(page), [page])
  const { data, error } = usePolling(load)

  return (
    <>
      <h1 className="text-2xl font-bold">Events</h1>
      {error && <p className="mt-4 text-red-600">{error}</p>}
      {!data && !error && <p className="mt-4 text-slate-500">Loading...</p>}
      {data && (
        <>
          <ul className="mt-4 divide-y divide-slate-200 rounded bg-white shadow">
            {data.data.length === 0 && <li className="p-4 text-slate-500">No events yet.</li>}
            {data.data.map((event) => (
              <li key={event.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{event.eventType}</p>
                  <p className="text-sm text-slate-500">
                    {new Date(event.createdAt).toLocaleString()}
                  </p>
                </div>
                <StatusBadge status={event.delivery.status} />
                <Link className="text-blue-600" to={`/deliveries/${event.delivery.id}`}>
                  Details
                </Link>
              </li>
            ))}
          </ul>
          <Pagination meta={data.meta} onChange={setPage} />
        </>
      )}
    </>
  )
}