import { useEffect, useState } from 'react'
import { getHealth } from './services/api'

export default function App() {
  const [health, setHealth] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    getHealth()
      .then(setHealth)
      .catch(() => setError('Cannot reach the API'))
  }, [])

  return (
    <main className="min-h-screen bg-slate-100 p-8">
      <h1 className="text-2xl font-bold text-slate-900">RelayForge</h1>
      {error && <p className="mt-4 text-red-600">{error}</p>}
      {!error && !health && <p className="mt-4 text-slate-500">Checking services...</p>}
      {health && (
        <ul className="mt-4 max-w-xs space-y-2">
          {Object.entries(health).map(([name, status]) => (
            <li key={name} className="flex justify-between rounded bg-white p-3 shadow">
              <span className="capitalize">{name}</span>
              <span className={status === 'up' ? 'text-green-600' : 'text-red-600'}>{status}</span>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}