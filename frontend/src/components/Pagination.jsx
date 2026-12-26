export default function Pagination({ meta, onChange }) {
  const pages = Math.max(1, Math.ceil(meta.total / meta.limit))
  const button = 'rounded border border-slate-300 bg-white px-3 py-1 disabled:opacity-40'

  return (
    <div className="mt-4 flex items-center gap-3 text-sm">
      <button className={button} disabled={meta.page <= 1} onClick={() => onChange(meta.page - 1)}>
        Previous
      </button>
      <span>
        Page {meta.page} of {pages}
      </span>
      <button
        className={button}
        disabled={meta.page >= pages}
        onClick={() => onChange(meta.page + 1)}
      >
        Next
      </button>
    </div>
  )
}