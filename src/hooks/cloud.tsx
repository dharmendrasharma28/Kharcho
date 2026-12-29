import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { RestoreDialog } from '../components/RestoreDialog'
import { useToast } from '../components/toast'
import { errorText, plural } from '../components/ui'
import { isGoogleConfigured } from '../config/google'
import { backupToDrive, connectDrive, deleteDriveBackups, readDriveBackup } from '../db/cloud'
import { repo } from '../db/repo'
import type { Backup } from '../lib/backup'
import { whileBusy } from '../lib/busy'
import { createDrive, SignInExpired, type Drive, type DriveBackup } from '../lib/drive'
import { forgetToken, getToken, loadGoogle, signIn, useGoogleToken } from '../lib/googleAuth'
import { useOnline } from './browser'
import { useAppData } from './data'

interface Cloud {
  /** Something has changed since the last Google backup. */
  hasChanges: boolean
  /** Google currently accepts backups without another tap. */
  isSignedIn: boolean
  busy: boolean
  error: string
  connect: (email: string) => Promise<void>
  backUpNow: () => Promise<void>
  listBackups: () => Promise<DriveBackup[] | null>
  openBackup: (item: DriveBackup) => Promise<void>
  /** Deletes all Google backups and disconnects. Throws if it fails, so the caller can stop. */
  deleteBackups: () => Promise<number>
  disconnect: () => Promise<void>
}
const Context = createContext<Cloud | null>(null)

export function useCloud(): Cloud {
  const cloud = useContext(Context)
  if (!cloud) throw new Error('useCloud must be used inside CloudProvider')
  return cloud
}

/** Quiet time after the last change before an automatic backup. */
const AUTO_BACKUP_DELAY = 4000
/** Wait before trying again after a failed backup. */
const RETRY_DELAY = 60_000

export function CloudProvider({ children }: { children: ReactNode }) {
  const { settings } = useAppData()
  const toast = useToast()
  const token = useGoogleToken()
  const online = useOnline()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [found, setFound] = useState<Backup | null>(null)
  const signature = useLiveQuery(() => repo.dataSignature())
  const isEmpty = useLiveQuery(() => repo.isEmpty())
  const link = settings.cloud
  const hasChanges = !!link && isEmpty === false && signature !== undefined && signature !== link.signature

  const run = useCallback(async <T,>(job: () => Promise<T>, failed: string): Promise<T | null> => {
    setBusy(true)
    setError('')
    try {
      return await whileBusy(job)
    } catch (e) {
      if (e instanceof SignInExpired) forgetToken()
      setError(errorText(e, failed))
      return null
    } finally {
      setBusy(false)
    }
  }, [])

  const openDrive = useCallback(
    async (email?: string): Promise<Drive> => createDrive(getToken() ?? (await signIn(email))),
    [],
  )

  // Fetch Google's library early, so a tap can open its window at once.
  useEffect(() => {
    if (isGoogleConfigured && link && online) loadGoogle().catch(() => {})
  }, [link, online])

  useEffect(() => {
    if (!hasChanges || !token || !online || busy || found) return
    const timer = setTimeout(
      () => void run(() => backupToDrive(repo, createDrive(token)), 'The Google backup did not finish. Try again.'),
      error ? RETRY_DELAY : AUTO_BACKUP_DELAY,
    )
    return () => clearTimeout(timer)
    // The signature restarts the wait whenever another change is made.
  }, [hasChanges, token, online, busy, found, error, signature, run])

  const value = useMemo<Cloud>(
    () => ({
      hasChanges,
      isSignedIn: !!token,
      busy,
      error,
      connect: async (email) => {
        await run(async () => {
          forgetToken()
          const drive = await openDrive(email || undefined)
          const result = await connectDrive(repo, drive)
          await repo.updateSettings({ welcomed: true })
          if (result.kind === 'restored') toast({ text: `${plural(result.expenses, 'expense')} restored from Google` })
          else if (result.kind === 'choose') setFound(result.backup)
          else toast({ text: 'Google backup is on' })
        }, 'Google backup could not be set up. Nothing was changed. Try again.')
      },
      backUpNow: async () => {
        await run(async () => {
          const drive = await openDrive(link?.email)
          // The person may have picked a different account in Google's window.
          const result = await connectDrive(repo, drive)
          if (result.kind === 'choose') setFound(result.backup)
          else if (result.kind === 'restored') toast({ text: `${plural(result.expenses, 'expense')} restored from Google` })
          else if (await backupToDrive(repo, drive)) toast({ text: 'Backed up to Google' })
          else toast({ text: 'There is nothing to back up yet' })
        }, 'The Google backup did not finish. Try again.')
      },
      listBackups: () =>
        run(async () => (await openDrive(link?.email)).list(), 'Your Google backups could not be loaded. Try again.'),
      openBackup: async (item) => {
        const backup = await run(
          async () => readDriveBackup(await openDrive(link?.email), item),
          'That backup could not be opened. Try another one.',
        )
        if (backup) setFound(backup)
      },
      deleteBackups: async () => {
        setBusy(true)
        setError('')
        try {
          const deleted = await whileBusy(async () => deleteDriveBackups(repo, await openDrive(link?.email)))
          forgetToken()
          return deleted
        } catch (e) {
          // Sign in again next time, which also lets the person pick the right account.
          forgetToken()
          throw e
        } finally {
          setBusy(false)
        }
      },
      disconnect: async () => {
        forgetToken()
        setError('')
        await repo.updateSettings({ cloud: undefined })
      },
    }),
    [hasChanges, token, busy, error, link?.email, run, openDrive, toast],
  )

  return (
    <Context value={value}>
      {children}
      {found && <RestoreDialog backup={found} title="Backup found in Google" onClose={() => setFound(null)} />}
    </Context>
  )
}
