import { useCallback, useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { isBusy } from '../lib/busy'
import { useToast } from './toast'

const HOUR = 3_600_000

/** Screens where a reload would lose what the user is typing. */
const isForm = (path: string) => /^\/(add|expense|welcome)/.test(path)
/** True while a reload would lose something or interrupt work in progress. */
const isUnsafe = (path: string) => isBusy() || isForm(path) || document.querySelector('dialog[open]') !== null

/**
 * Keeps the app current. It looks for a new version when the app opens, when it returns to the screen and
 * once an hour. The new version is applied when the app has just opened or is in the background, and
 * otherwise waits for a tap. Only app files are replaced: expenses live in IndexedDB, which updates never touch.
 */
export function AppUpdate() {
  const { pathname } = useLocation()
  const toast = useToast()
  const touched = useRef(false)
  const {
    needRefresh: [ready],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => {
        if (navigator.onLine && document.visibilityState === 'visible') registration.update().catch(() => {})
      }
      setInterval(check, HOUR)
      document.addEventListener('visibilitychange', check)
    },
  })
  const apply = useCallback(() => void updateServiceWorker(true), [updateServiceWorker])

  useEffect(() => {
    const mark = () => {
      touched.current = true
    }
    addEventListener('pointerdown', mark)
    addEventListener('keydown', mark)
    return () => {
      removeEventListener('pointerdown', mark)
      removeEventListener('keydown', mark)
    }
  }, [])

  useEffect(() => {
    if (!ready) return
    const tryApply = () => {
      const idle = !touched.current || document.visibilityState === 'hidden'
      if (idle && !isUnsafe(pathname)) apply()
    }
    tryApply()
    document.addEventListener('visibilitychange', tryApply)
    return () => document.removeEventListener('visibilitychange', tryApply)
  }, [ready, pathname, apply])

  // Say so once after an update. Only the build label is kept in localStorage.
  useEffect(() => {
    try {
      const previous = localStorage.getItem('build')
      localStorage.setItem('build', __BUILD_TIME__)
      if (previous && previous !== __BUILD_TIME__) toast({ text: 'App updated. Your data is unchanged.' })
    } catch {
      // Storage is blocked, so the message is skipped.
    }
  }, [toast])

  if (!ready || isForm(pathname)) return null
  return (
    <div role="status" className="card mb-4 flex items-center gap-3 border border-line">
      <p className="min-w-0 flex-1 text-[15px] font-medium">A new version is ready. Your data stays as it is.</p>
      <button type="button" className="btn-primary shrink-0" onClick={apply}>
        Update
      </button>
    </div>
  )
}
