import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { expect, it } from 'vitest'
import { ExpenseDatabase } from '../src/db/db'
import { createRepo } from '../src/db/repo'
import { nameKey } from '../src/lib/validation'
import { makeExpense, makeTopic } from './helpers'

/** The database exactly as the first released version created it. Do not change it. */
function openVersion1(name: string) {
  const db = new Dexie(name)
  db.version(1).stores({
    expenses: 'id, expenseDate, topicId, paymentMode, amount',
    topics: 'id, &nameKey',
    settings: 'id',
  })
  return db
}

it('keeps every record when the app updates from the first version', async () => {
  const old = openVersion1('upgrade')
  const topics = ['Food', 'Rent'].map((n) => makeTopic(n))
  const expenses = Array.from({ length: 500 }, (_, i) =>
    makeExpense(i + 0.55, '2026-03-05', topics[i % 2]!.id, { description: `Note ${i}`, paymentMode: 'UPI' }),
  ).slice(1)
  await old.table('topics').bulkAdd(topics.map((t) => ({ ...t, nameKey: nameKey(t.name) })))
  await old.table('expenses').bulkAdd(expenses)
  await old.table('settings').add({
    id: 'app', currency: 'USD', weekStartsOn: 0, theme: 'dark', customPaymentModes: ['Wallet'], lastBackupAt: 'before',
  })
  old.close()

  const repo = createRepo(new ExpenseDatabase('upgrade'))
  const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id)
  expect((await repo.listExpenses()).sort(byId)).toEqual([...expenses].sort(byId))
  expect(await repo.listTopics()).toEqual(topics)
  expect(await repo.getSettings()).toMatchObject({
    currency: 'USD', weekStartsOn: 0, theme: 'dark', customPaymentModes: ['Wallet'], lastBackupAt: 'before',
  })
  // The upgraded database still accepts changes.
  await repo.addExpense({ amount: 1, topicId: topics[0]!.id, expenseDate: '2026-03-06' })
  expect(await repo.listExpenses()).toHaveLength(500)
})
