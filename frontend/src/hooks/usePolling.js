import { useCallback, useEffect, useState } from 'react'
import { errorMessage } from '../services/api'

// Loads data now and again every few seconds. `load` must be wrapped in useCallback.
export function usePolling(load, intervalMs = 3000) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    let timer

    async function tick() {
      try {
        const result = await load()
        if (cancelled) return
        setData(result)
        setError('')
      } catch (err) {
        if (cancelled) return
        setError(errorMessage(err))
      }
      timer = setTimeout(tick, intervalMs)
    }

    tick()
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [load, intervalMs, version])

  const refresh = useCallback(() => setVersion((v) => v + 1), [])
  return { data, error, refresh }
}