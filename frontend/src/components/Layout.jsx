import { NavLink, Outlet } from 'react-router'

const links = [
  { to: '/', label: 'Dashboard' },
  { to: '/destinations', label: 'Destinations' },
  { to: '/events', label: 'Events' },
  { to: '/dlq', label: 'Dead Letters' }
]

export default function Layout() {
  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <nav className="flex flex-wrap items-center gap-4 bg-slate-900 px-6 py-3 text-white">
        <span className="mr-4 font-bold">RelayForge</span>
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.to === '/'}
            className={({ isActive }) => (isActive ? 'underline' : 'text-slate-300')}
          >
            {link.label}
          </NavLink>
        ))}
      </nav>
      <main className="mx-auto max-w-5xl p-6">
        <Outlet />
      </main>
    </div>
  )
}