import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef } from 'react'
import { useToast } from '../components/toast'
import { errorText } from '../components/ui'
import { repo } from '../db/repo'
import { isBackupDue } from '../lib/autoBackup'
import { exportBackupFile } from '../lib/exports'
import { isIOS, useToday } from './browser'
import { useAppData } from './data'

export function useBackupStatus() {
  const { settings } = useAppData()
  const today = useToday()
  const last = settings.lastBackupAt
  /** Expenses added or edited since the last backup file. */
  const unsaved = useLiveQuery(() => repo.countUnsaved(last), [last]) ?? 0
  return { last, unsaved, due: isBackupDue({ every: settings.autoBackup ?? 'daily', unsaved, lastBackupAt: last, today }) }
}

/**
 * Saves a backup file to the device's Downloads when one is due. Files there do not belong to the app,
 * so they stay when the app is removed. iPhones always ask where to save a file, so there the home
 * screen shows a reminder instead.
 */
export function AutoBackup() {
  const { due } = useBackupStatus()
  const toast = useToast()
  const running = useRef(false)

  useEffect(() => {
    if (!due || isIOS()) return
    const backUp = async () => {
      if (running.current) return
      running.current = true
      try {
        await exportBackupFile()
      } catch (e) {
        toast({ text: errorText(e, 'The automatic backup was not created. Export one from Settings.') })
      } finally {
        running.current = false
      }
    }
    // Browsers block or question downloads that do not follow a tap. Saving an expense is a tap.
    // Otherwise, such as on opening the app the next day, wait for the first one.
    if (navigator.userActivation?.isActive) void backUp()
    const onClick = () => void backUp()
    document.addEventListener('click', onClick, { capture: true, once: true })
    return () => document.removeEventListener('click', onClick, { capture: true })
  }, [due, toast])
  return null
}
