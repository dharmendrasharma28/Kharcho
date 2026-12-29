import { useSyncExternalStore } from 'react'
import { todayISO } from '../lib/dates'

const currentDay = () => todayISO()

/** Today's local date. Updates when midnight passes or the app is reopened the next day. */
export const useToday = () =>
  useSyncExternalStore((notify) => {
    const timer = setInterval(notify, 30_000)
    document.addEventListener('visibilitychange', notify)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', notify)
    }
  }, currentDay)

export const useOnline = () =>
  useSyncExternalStore(
    (notify) => {
      addEventListener('online', notify)
      addEventListener('offline', notify)
      return () => {
        removeEventListener('online', notify)
        removeEventListener('offline', notify)
      }
    },
    () => navigator.onLine,
  )

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export const isIOS = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  // iPads report themselves as Macs, but Macs have no touch screen.
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
let installEvent: InstallPromptEvent | null = null
const installListeners = new Set<() => void>()
const setInstallEvent = (e: InstallPromptEvent | null) => {
  installEvent = e
  installListeners.forEach((l) => l())
}

/** Must run at startup: Chrome fires this event once, often before any screen is mounted. */
export function captureInstallPrompt() {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    setInstallEvent(e as InstallPromptEvent)
  })
  addEventListener('appinstalled', () => setInstallEvent(null))
}

/** A function that opens the browser's install dialog, or null when the browser does not offer one. */
export function useInstallPrompt(): (() => Promise<void>) | null {
  const event = useSyncExternalStore(
    (notify) => {
      installListeners.add(notify)
      return () => installListeners.delete(notify)
    },
    () => installEvent,
  )
  if (!event) return null
  return async () => {
    await event.prompt()
    await event.userChoice
    setInstallEvent(null)
  }
}
