import { useState } from 'react'
import { getApiKey, saveApiKey } from '../services/api'

export default function ApiKeyGate({ children }) {
  const [hasKey, setHasKey] = useState(Boolean(getApiKey()))
  const [value, setValue] = useState('')

  if (hasKey) return children

  function submit(event) {
    event.preventDefault()
    if (!value.trim()) return
    saveApiKey(value.trim())
    setHasKey(true)
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded bg-white p-6 shadow">
        <h1 className="text-xl font-bold text-slate-900">RelayForge</h1>
        <label className="mt-4 block text-sm text-slate-600">
          API key
          <input
            type="password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="mt-1 w-full rounded border border-slate-300 p-2"
          />
        </label>
        <button className="mt-4 w-full rounded bg-slate-900 p-2 text-white">Continue</button>
      </form>
    </main>
  )
}