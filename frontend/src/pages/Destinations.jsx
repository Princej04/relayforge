import { useCallback, useState } from 'react'
import Pagination from '../components/Pagination'
import { usePolling } from '../hooks/usePolling'
import {
  createDestination,
  deactivateDestination,
  errorMessage,
  listDestinations,
  updateDestination,
} from '../services/api'

const empty = { id: null, name: '', url: '' }
const input = 'rounded border border-slate-300 bg-white p-2'

export default function Destinations() {
  const [page, setPage] = useState(1)
  const [form, setForm] = useState(empty)
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState('')

  const load = useCallback(() => listDestinations(page), [page])
  const { data, error, refresh } = usePolling(load, 5000)

  async function run(action) {
    setActionError('')
    try {
      await action()
      refresh()
      return true
    } catch (err) {
      setActionError(errorMessage(err))
      return false
    }
  }

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    const body = { name: form.name, url: form.url }
    const saved = await run(() =>
      form.id ? updateDestination(form.id, body) : createDestination(body),
    )
    if (saved) setForm(empty)
    setSaving(false)
  }

  return (
    <>
      <h1 className="text-2xl font-bold">Destinations</h1>

      <form onSubmit={submit} className="mt-4 flex flex-wrap gap-2 rounded bg-white p-4 shadow">
        <input
          className={input}
          placeholder="Name"
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <input
          className={`${input} min-w-64 flex-1`}
          placeholder="https://example.com/webhook"
          required
          value={form.url}
          onChange={(e) => setForm({ ...form, url: e.target.value })}
        />
        <button disabled={saving} className="rounded bg-slate-900 px-4 text-white disabled:opacity-50">
          {form.id ? 'Save' : 'Create'}
        </button>
        {form.id && (
          <button type="button" className="px-2 text-slate-500" onClick={() => setForm(empty)}>
            Cancel
          </button>
        )}
      </form>

      {(actionError || error) && <p className="mt-3 text-red-600">{actionError || error}</p>}
      {!data && !error && <p className="mt-4 text-slate-500">Loading...</p>}

      {data && (
        <>
          <ul className="mt-4 divide-y divide-slate-200 rounded bg-white shadow">
            {data.data.length === 0 && <li className="p-4 text-slate-500">No destinations yet.</li>}
            {data.data.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{item.name}</p>
                  <p className="truncate text-sm text-slate-500">{item.url}</p>
                </div>
                <span className={item.isActive ? 'text-green-600' : 'text-slate-400'}>
                  {item.isActive ? 'Active' : 'Inactive'}
                </span>
                <button
                  className="text-blue-600"
                  onClick={() => setForm({ id: item.id, name: item.name, url: item.url })}
                >
                  Edit
                </button>
                <button
                  className={item.isActive ? 'text-red-600' : 'text-green-700'}
                  onClick={() =>
                    run(() =>
                      item.isActive
                        ? deactivateDestination(item.id)
                        : updateDestination(item.id, { isActive: true }),
                    )
                  }
                >
                  {item.isActive ? 'Deactivate' : 'Activate'}
                </button>
              </li>
            ))}
          </ul>
          <Pagination meta={data.meta} onChange={setPage} />
        </>
      )}
    </>
  )
}