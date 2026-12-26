const colors = {
  SUCCESS: 'bg-green-100 text-green-700',
  SUCCEEDED: 'bg-green-100 text-green-700',
  FAILED: 'bg-red-100 text-red-700',
  ABANDONED: 'bg-red-100 text-red-700',
  RETRY_SCHEDULED: 'bg-amber-100 text-amber-700',
}

export default function StatusBadge({ status }) {
  const color = colors[status] || 'bg-slate-200 text-slate-700'
  return <span className={`rounded px-2 py-1 text-xs font-medium ${color}`}>{status}</span>
}