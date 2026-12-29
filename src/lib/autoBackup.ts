import { daysBetween, todayISO } from './dates'

export type AutoBackup = 'daily' | 'weekly' | 'off'

/** Whether a new backup file should be made now. Never true when nothing has changed since the last one. */
export function isBackupDue(o: { every: AutoBackup; unsaved: number; lastBackupAt?: string; today: string }): boolean {
  if (o.every === 'off' || o.unsaved === 0) return false
  if (!o.lastBackupAt) return true
  const days = daysBetween(todayISO(new Date(o.lastBackupAt)), o.today)
  // A negative number means the phone's clock was moved back. Making one file too many is the safe choice.
  return days < 0 || days >= (o.every === 'daily' ? 1 : 7)
}
