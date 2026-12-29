import { ChartColumn, History, House, Plus, Settings, WifiOff, type LucideIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useOnline } from '../hooks/browser'
import { AppUpdate } from './AppUpdate'

const NAV: [string, string, LucideIcon][] = [
  ['/', 'Home', House],
  ['/history', 'History', History],
  ['/add', 'Add', Plus],
  ['/reports', 'Reports', ChartColumn],
  ['/settings', 'Settings', Settings],
]

function BottomNav() {
  return (
    <nav aria-label="Main" className="nav-bottom app-column fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface">
      <ul className="flex">
        {NAV.map(([to, label, Icon]) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex h-16 flex-col items-center justify-center gap-0.5 rounded-xl text-[13px] font-semibold ${
                  to === '/add' ? 'text-ink' : isActive ? 'text-accent' : 'text-muted'
                }`
              }
            >
              {to === '/add' ? (
                <span className="-mt-7 flex size-14 items-center justify-center rounded-2xl bg-gold text-on-gold shadow-md">
                  <Icon size={28} strokeWidth={2.6} aria-hidden />
                </span>
              ) : (
                <Icon size={22} aria-hidden />
              )}
              <span>{label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** One phone-width column on every device. */
export function Layout() {
  const online = useOnline()
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  const first = useRef(true)
  // Entering an expense and the welcome screen use the whole height, with their own buttons.
  const isFullScreen = /^\/(add|expense|welcome)/.test(pathname)

  // Start each screen at the top and move screen-reader focus to it.
  useEffect(() => {
    window.scrollTo(0, 0)
    if (first.current) first.current = false
    else main.current?.focus({ preventScroll: true })
  }, [pathname])

  return (
    <div className="app-column min-h-dvh bg-bg">
      <main
        ref={main}
        tabIndex={-1}
        className={`safe-top px-4 outline-none ${isFullScreen ? '' : 'pb-[calc(7rem+env(safe-area-inset-bottom))]'}`}
      >
        <div className="pt-4">
          {!online && (
            <p role="status" className="mb-3 flex items-center gap-2 text-sm font-medium text-muted">
              <WifiOff size={16} className="shrink-0" aria-hidden /> You’re offline. Expenses still save on this device.
            </p>
          )}
          <AppUpdate />
          <Outlet />
        </div>
      </main>
      {!isFullScreen && <BottomNav />}
    </div>
  )
}
