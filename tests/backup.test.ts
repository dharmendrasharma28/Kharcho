import { beforeEach, describe, expect, it } from 'vitest'
import { parseBackup, type Backup } from '../src/lib/backup'
import { expensesToCsv } from '../src/lib/csv'
import { freshRepo, makeExpense, makeTopic } from './helpers'

type Env = ReturnType<typeof freshRepo>
let source: Env
let file: string

beforeEach(async () => {
  source = freshRepo()
  const food = await source.repo.createTopic({ name: 'Food', icon: 'food', color: 'orange' })
  const gym = await source.repo.createTopic({ name: 'Gym' })
  await source.repo.setTopicArchived(gym.id, true)
  await source.repo.addExpense({ amount: 120.55, topicId: food.id, expenseDate: '2026-01-05', paymentMode: 'UPI' })
  await source.repo.addExpense({ amount: 800, topicId: gym.id, expenseDate: '2025-12-31', description: 'Fee ₹' })
  await source.repo.updateSettings({ currency: 'USD', theme: 'dark', customPaymentModes: ['Wallet'], lastBackupAt: 'x' })
  file = JSON.stringify(await source.repo.exportBackup())
})

const sorted = <T extends { id: string }>(rows: T[]) => [...rows].sort((a, b) => a.id.localeCompare(b.id))

describe('restore', () => {
  it('replace reproduces the original data exactly', async () => {
    const target = freshRepo()
    const old = await target.repo.createTopic({ name: 'Old' })
    await target.repo.addExpense({ amount: 1, topicId: old.id, expenseDate: '2026-01-01' })
    await target.repo.restoreBackup(parseBackup(file), 'replace')
    expect(sorted(await target.repo.listExpenses())).toEqual(sorted(await source.repo.listExpenses()))
    expect(await target.repo.listTopics()).toEqual(await source.repo.listTopics())
    expect(await target.repo.getSettings()).toMatchObject({ currency: 'USD', theme: 'dark' })
    // The file now counts as this device's latest backup, and the welcome screen is done.
    expect(await target.repo.getSettings()).toMatchObject({ lastBackupAt: JSON.parse(file).exportedAt, welcomed: true })
    expect(await target.repo.isEmpty()).toBe(false)
    // Restored topics still block duplicates.
    await expect(target.repo.createTopic({ name: 'FOOD' })).rejects.toThrow()
  })

  it('merge keeps local data, reuses topics with the same name and is safe to repeat', async () => {
    const target = freshRepo()
    const food = await target.repo.createTopic({ name: 'food' })
    await target.repo.addExpense({ amount: 10, topicId: food.id, expenseDate: '2026-01-02' })
    const first = await target.repo.restoreBackup(parseBackup(file), 'merge')
    expect(first).toEqual({ topicsAdded: 1, expensesAdded: 2, expensesUpdated: 0, expensesUnchanged: 0 })
    expect(await target.repo.countTopicExpenses(food.id)).toBe(2)
    const second = await target.repo.restoreBackup(parseBackup(file), 'merge')
    expect(second).toEqual({ topicsAdded: 0, expensesAdded: 0, expensesUpdated: 0, expensesUnchanged: 2 })
    expect(await target.repo.listExpenses()).toHaveLength(3)
    expect(await target.repo.getSettings()).toMatchObject({ currency: 'INR', customPaymentModes: ['Wallet'] })
  })

  it('merge keeps whichever copy was edited last', async () => {
    const backup = parseBackup(file)
    const target = freshRepo()
    await target.repo.restoreBackup(backup, 'replace')
    const [a, b] = backup.expenses as [Backup['expenses'][0], Backup['expenses'][0]]
    await target.db.expenses.update(a.id, { amount: 1, updatedAt: '2099-01-01T00:00:00.000Z' })
    await target.db.expenses.update(b.id, { amount: 2, updatedAt: '2000-01-01T00:00:00.000Z' })
    await target.repo.restoreBackup(backup, 'merge')
    expect((await target.repo.getExpense(a.id))!.amount).toBe(1)
    expect((await target.repo.getExpense(b.id))!.amount).toBe(b.amount)
  })

  it('a failed restore leaves existing data in place', async () => {
    const target = freshRepo()
    const t = await target.repo.createTopic({ name: 'Keep me' })
    await target.repo.addExpense({ amount: 5, topicId: t.id, expenseDate: '2026-01-01' })
    const broken = parseBackup(file)
    broken.expenses.push(broken.expenses[0]!)
    await expect(target.repo.restoreBackup(broken, 'replace')).rejects.toThrow()
    expect((await target.repo.listTopics()).map((x) => x.name)).toEqual(['Keep me'])
    expect(await target.repo.listExpenses()).toHaveLength(1)
  })
})

it('a fresh start removes everything, and a backup file can still bring it back', async () => {
  const { repo } = source
  await repo.eraseAll()
  expect(await repo.isEmpty()).toBe(true)
  expect(await repo.getSettings()).toMatchObject({ currency: 'INR', customPaymentModes: [] })
  expect((await repo.getSettings()).welcomed).toBeUndefined()
  await repo.restoreBackup(parseBackup(file), 'replace')
  expect(await repo.listExpenses()).toHaveLength(2)
})

describe('parseBackup rejects', () => {
  const change = (edit: (b: Backup) => void) => {
    const b = JSON.parse(file) as Backup
    edit(b)
    return () => parseBackup(JSON.stringify(b))
  }
  it('files that are not backups', () => {
    for (const text of ['', 'hello', '[]', 'null', '{"expenses":[]}']) {
      expect(() => parseBackup(text)).toThrow('not a backup')
    }
  })
  it('newer versions', () => {
    expect(change((b) => Object.assign(b, { version: 99 }))).toThrow('newer version')
  })
  it.each<[string, (b: Backup) => void]>([
    ['negative amounts', (b) => (b.expenses[0]!.amount = -5)],
    ['text amounts', (b) => Object.assign(b.expenses[0]!, { amount: '12' })],
    ['too many decimals', (b) => (b.expenses[0]!.amount = 1.2345)],
    ['impossible dates', (b) => (b.expenses[0]!.expenseDate = '2026-02-30')],
    ['bad IDs', (b) => (b.expenses[0]!.id = '1')],
    ['repeated IDs', (b) => (b.expenses[1]!.id = b.expenses[0]!.id)],
    ['unknown topics', (b) => b.topics.splice(0, 1)],
    ['duplicate topic names', (b) => (b.topics[1]!.name = b.topics[0]!.name.toUpperCase())],
    ['unknown currency', (b) => (b.settings.currency = 'ZZZ')],
  ])('%s', (_, edit) => expect(change(edit)).toThrow('damaged'))
})

it('CSV has clear headers, exact amounts and safe text', () => {
  const t = makeTopic('Food, drinks')
  const csv = expensesToCsv(
    [
      makeExpense(1250.5, '2026-01-05', t.id, { description: 'Said "hi"', paymentMode: 'UPI' }),
      makeExpense(3, '2026-01-06', t.id, { description: '=HYPERLINK("x")' }),
    ],
    new Map([[t.id, t]]),
    'INR',
  )
  expect(csv).toBe(
    '\uFEFFDate,Topic,Description,Payment mode,Amount,Currency\r\n' +
      '2026-01-05,"Food, drinks","Said ""hi""",UPI,1250.50,INR\r\n' +
      '2026-01-06,"Food, drinks","\'=HYPERLINK(""x"")",,3.00,INR\r\n',
  )
})
