import { FILE_PREFIX } from '../config/app'
import { parseBackup, type Backup } from '../lib/backup'
import { todayISO } from '../lib/dates'
import type { Drive, DriveBackup } from '../lib/drive'
import { UserError } from '../lib/types'
import type { createRepo } from './repo'

type Repo = ReturnType<typeof createRepo>

/** Older backups are removed after this many. One file is written per device per day. */
export const KEEP_BACKUPS = 10

export type ConnectResult =
  /** This device was empty and the newest backup was loaded. */
  | { kind: 'restored'; expenses: number }
  /** This device has data and so does Google, so the user decides what to do. */
  | { kind: 'choose'; backup: Backup }
  /** Nothing to restore. */
  | { kind: 'connected' }

/**
 * Saves this device's data to Drive. Reuses today's file and never touches another device's file.
 * Returns false without uploading when there is nothing to save, so an empty app can never replace a good backup.
 */
export async function backupToDrive(repo: Repo, drive: Drive, now = new Date()): Promise<boolean> {
  // Read the signature first: a change made during the upload then counts as not yet backed up.
  const signature = await repo.dataSignature()
  const backup = await repo.exportBackup()
  const { cloud } = await repo.getSettings()
  if (!cloud || (backup.expenses.length === 0 && backup.topics.length === 0)) return false

  const day = todayISO(now)
  const content = JSON.stringify(backup)
  const count = backup.expenses.length
  let fileId = cloud.fileDay === day ? cloud.fileId : undefined
  if (!fileId || !(await drive.update(fileId, content, count))) {
    fileId = await drive.create(`${FILE_PREFIX}-backup-${day}.json`, content, count)
  }
  await repo.updateCloud(cloud.email, { fileId, fileDay: day, lastBackupAt: now.toISOString(), signature })

  try {
    for (const old of (await drive.list()).slice(KEEP_BACKUPS)) await drive.remove(old.id)
  } catch {
    // Tidying up is optional. The backup itself is already saved.
  }
  return true
}

/** Links a Google account, then restores straight away if this device has nothing on it. */
export async function connectDrive(repo: Repo, drive: Drive): Promise<ConnectResult> {
  const email = await drive.email()
  const before = (await repo.getSettings()).cloud
  const isNewLink = before?.email !== email
  if (isNewLink) await repo.updateSettings({ cloud: { email } })

  const empty = await repo.isEmpty()
  // Reconnecting the same account on a device with data is only a renewed sign-in.
  if (!empty && !isNewLink) return { kind: 'connected' }
  const latest = (await drive.list())[0]
  if (!latest) return { kind: 'connected' }
  const backup = parseBackup(await drive.read(latest.id))
  if (!empty) return { kind: 'choose', backup }
  await repo.restoreBackup(backup, 'replace')
  await repo.updateCloud(email, { lastBackupAt: latest.modifiedTime, signature: await repo.dataSignature() })
  return { kind: 'restored', expenses: backup.expenses.length }
}

/**
 * Deletes every backup this app has in the linked Google account, from all devices, and unlinks the account.
 * Unlinking matters: otherwise the next automatic backup would put the data straight back.
 */
export async function deleteDriveBackups(repo: Repo, drive: Drive): Promise<number> {
  const { cloud } = await repo.getSettings()
  if (!cloud) throw new UserError('Connect Google first.')
  // The person may have picked another account in Google's window. Never delete from that one.
  const email = await drive.email()
  if (email.toLowerCase() !== cloud.email.toLowerCase()) {
    throw new UserError(`You signed in as ${email}, but the backups belong to ${cloud.email}. Nothing was deleted.`)
  }
  let deleted = 0
  try {
    // Google lists a limited number at a time, so repeat until none are left.
    for (let batch = await drive.list(); batch.length > 0; batch = await drive.list()) {
      for (const file of batch) {
        await drive.remove(file.id)
        deleted += 1
      }
    }
  } catch (e) {
    if (deleted === 0) throw e
    throw new UserError('Only some Google backups were deleted. Nothing on this device was changed. Try again.')
  }
  await repo.updateSettings({ cloud: undefined })
  return deleted
}

export const readDriveBackup = async (drive: Drive, item: DriveBackup): Promise<Backup> =>
  parseBackup(await drive.read(item.id))
