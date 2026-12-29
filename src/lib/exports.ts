import { repo } from '../db/repo'
import { FILE_PREFIX } from '../config/app'
import { whileBusy } from './busy'
import { expensesToCsv } from './csv'
import { fileStamp, todayISO } from './dates'
import { saveFile } from './files'
import type { Expense, Topic } from './types'

export const exportCsv = (
  expenses: readonly Expense[],
  topics: ReadonlyMap<string, Topic>,
  currency: string,
  suffix = todayISO(),
) => saveFile(`${FILE_PREFIX}-${suffix}.csv`, expensesToCsv(expenses, topics, currency), 'text/csv')

/** Creates a backup file and records when. Returns false if the user cancelled. */
export function exportBackupFile(): Promise<boolean> {
  // One tap can ask for a backup twice, by hand and automatically. Both get the same file.
  running ??= whileBusy(createBackupFile).finally(() => (running = null))
  return running
}
let running: Promise<boolean> | null = null

async function createBackupFile(): Promise<boolean> {
  const backup = await repo.exportBackup()
  const saved = await saveFile(
    `${FILE_PREFIX}-backup-${fileStamp()}.json`,
    JSON.stringify(backup, null, 2),
    'application/json',
  )
  if (saved) await repo.updateSettings({ lastBackupAt: backup.exportedAt })
  return saved
}
