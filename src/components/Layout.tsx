import { ChartColumn, History, House, Plus, Settings, WifiOff, type LucideIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { APP_NAME } from '../config/app'
import { useOnline } from '../hooks/browser'

const NAV: [string, string, LucideIcon][] = [
  ['/', 'Home', House],
  ['/history', 'History', History],
  ['/add', 'Add', Plus],
  ['/reports', 'Reports', ChartColumn],
  ['/settings', 'Settings', Settings],
]

function UpdateNotice() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()
  if (!needRefresh) return null
  return (
    <div role="status" className="card mb-4 flex flex-wrap items-center gap-3 border border-line">
      <p className="min-w-0 flex-1 basis-52 font-medium">A new version is ready. Your data stays as it is.</p>
      <button type="button" className="btn-quiet" onClick={() => setNeedRefresh(false)}>
        Later
      </button>
      <button type="button" className="btn-primary" onClick={() => void updateServiceWorker(true)}>
        Update
      </button>
    </div>
  )
}

export function Layout() {
  const online = useOnline()
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  const first = useRef(true)

  // Start each screen at the top and move screen-reader focus to it.
  useEffect(() => {
    window.scrollTo(0, 0)
    if (first.current) first.current = false
    else main.current?.focus({ preventScroll: true })
  }, [pathname])

  return (
    <div className="lg:flex">
      <nav
        aria-label="Main"
        className="nav-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface lg:sticky lg:inset-auto lg:top-0 lg:h-dvh lg:w-60 lg:shrink-0 lg:border-t-0 lg:border-r lg:p-4"
      >
        <p className="hidden px-3 pt-3 pb-5 text-lg font-bold lg:block">{APP_NAME}</p>
        <ul className="mx-auto flex max-w-lg lg:block lg:space-y-1">
          {NAV.map(([to, label, Icon]) => {
            const isAdd = to === '/add'
            return (
              <li key={to} className="flex-1">
                <NavLink
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) =>
                    `flex h-16 flex-col items-center justify-center gap-0.5 rounded-xl text-[13px] font-semibold lg:h-12 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-base ${
                      isAdd
                        ? 'text-ink lg:bg-gold lg:text-on-gold'
                        : isActive
                          ? 'text-accent lg:bg-sunken'
                          : 'text-muted hover:text-ink'
                    }`
                  }
                >
                  {isAdd ? (
                    <>
                      <span className="-mt-7 flex size-14 items-center justify-center rounded-2xl bg-gold text-on-gold shadow-md lg:m-0 lg:size-auto lg:bg-transparent lg:shadow-none">
                        <Icon className="size-7 lg:size-[22px]" strokeWidth={2.6} aria-hidden />
                      </span>
                      <span>
                        Add<span className="hidden lg:inline"> expense</span>
                      </span>
                    </>
                  ) : (
                    <>
                      <Icon size={22} aria-hidden />
                      <span>{label}</span>
                    </>
                  )}
                </NavLink>
              </li>
            )
          })}
        </ul>
      </nav>
      <main
        ref={main}
        tabIndex={-1}
        className="safe-top min-h-dvh min-w-0 flex-1 pb-[calc(7rem+env(safe-area-inset-bottom))] outline-none lg:pb-12"
      >
        <div className="mx-auto max-w-5xl px-4 pt-4 lg:px-8 lg:pt-8">
          {!online && (
            <p role="status" className="mb-3 flex items-center gap-2 text-sm font-medium text-muted">
              <WifiOff size={16} aria-hidden /> You’re offline. Everything still works and saves on this device.
            </p>
          )}
          <UpdateNotice />
          <Outlet />
        </div>
      </main>
    </div>
  )
}
