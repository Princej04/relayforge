import { usePolling } from '../hooks/usePolling'
import { getSummary } from '../services/api'

const cards = [
  { key: 'totalEvents', label: 'Total events', color: 'text-slate-900' },
  { key: 'successful', label: 'Successful', color: 'text-green-600' },
  { key: 'failed', label: 'Failed', color: 'text-red-600' },
  { key: 'pending', label: 'Pending', color: 'text-amber-600' },
]

export default function Dashboard() {
  const { data, error } = usePolling(getSummary)

  return (
    <>
      <h1 className="text-2xl font-bold">Dashboard</h1>
      {error && <p className="mt-4 text-red-600">{error}</p>}
      {!data && !error && <p className="mt-4 text-slate-500">Loading...</p>}
      {data && (
        <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
          {cards.map((card) => (
            <div key={card.key} className="rounded bg-white p-4 shadow">
              <p className="text-sm text-slate-500">{card.label}</p>
              <p className={`mt-1 text-3xl font-bold ${card.color}`}>{data[card.key]}</p>
            </div>
          ))}
        </div>
      )}
    </>
  )
}