import { describe, expect, it } from 'vitest'
import { isBackupDue } from '../src/lib/autoBackup'
import { parseBackup } from '../src/lib/backup'
import { freshRepo } from './helpers'

describe('isBackupDue', () => {
  // Midday, so the local day is the same in every timezone the tests run in.
  const last = new Date(2026, 6, 10, 12).toISOString()
  const due = (o: Partial<Parameters<typeof isBackupDue>[0]>) =>
    isBackupDue({ every: 'daily', unsaved: 1, lastBackupAt: last, today: '2026-07-11', ...o })

  it('makes the first file as soon as there is an expense', () => {
    expect(due({ lastBackupAt: undefined })).toBe(true)
    expect(due({ lastBackupAt: undefined, unsaved: 0 })).toBe(false)
  })
  it('makes one file a day at most, and none when nothing changed', () => {
    expect(due({ today: '2026-07-10' })).toBe(false)
    expect(due({})).toBe(true)
    expect(due({ unsaved: 0 })).toBe(false)
  })
  it('waits seven days when weekly', () => {
    expect(due({ every: 'weekly', today: '2026-07-16' })).toBe(false)
    expect(due({ every: 'weekly', today: '2026-07-17' })).toBe(true)
  })
  it('stays quiet when switched off', () => expect(due({ every: 'off', lastBackupAt: undefined })).toBe(false))
  it('still backs up after the clock was moved back', () => expect(due({ today: '2026-07-01' })).toBe(true))
})

it('counts what is not in a file yet, and a restore keeps the automatic backup setting', async () => {
  const { repo } = freshRepo()
  const topic = await repo.createTopic({ name: 'Food' })
  const add = (amount: number) => repo.addExpense({ amount, topicId: topic.id, expenseDate: '2026-07-10' })
  expect(await repo.countUnsaved()).toBe(0)
  const first = await add(10)
  expect(await repo.countUnsaved()).toBe(1)

  await new Promise((r) => setTimeout(r, 5))
  const backup = await repo.exportBackup()
  await repo.updateSettings({ lastBackupAt: backup.exportedAt, autoBackup: 'weekly' })
  expect(await repo.countUnsaved(backup.exportedAt)).toBe(0)

  await new Promise((r) => setTimeout(r, 5))
  await add(20)
  await repo.updateExpense(first.id, { amount: 11, topicId: topic.id, expenseDate: '2026-07-10' })
  expect(await repo.countUnsaved(backup.exportedAt)).toBe(2)

  await repo.restoreBackup(parseBackup(JSON.stringify(backup)), 'replace')
  expect(await repo.getSettings()).toMatchObject({ autoBackup: 'weekly', lastBackupAt: backup.exportedAt })
  expect(await repo.countUnsaved(backup.exportedAt)).toBe(0)
})
