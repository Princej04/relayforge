import { useState } from 'react'
import { errorMessage, replayDelivery } from '../services/api'

export default function ReplayButton({ deliveryId, onReplayed }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function replay() {
    setBusy(true)
    setError('')
    try {
      await replayDelivery(deliveryId)
      onReplayed()
    } catch (err) {
      setError(errorMessage(err))
    }
    setBusy(false)
  }

  return (
    <span>
      <button
        onClick={replay}
        disabled={busy}
        className="rounded bg-slate-900 px-3 py-1 text-sm text-white disabled:opacity-50"
      >
        Replay
      </button>
      {error && <span className="ml-2 text-sm text-red-600">{error}</span>}
    </span>
  )
}