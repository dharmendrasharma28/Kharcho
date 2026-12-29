import 'fake-indexeddb/auto'
import { ExpenseDatabase } from '../src/db/db'
import { createRepo } from '../src/db/repo'
import { uuid } from '../src/lib/id'
import type { Expense, Topic } from '../src/lib/types'

let n = 0
export function freshRepo() {
  const db = new ExpenseDatabase(`test-${++n}`)
  return { db, repo: createRepo(db) }
}

const AT = '2026-01-01T00:00:00.000Z'
export const makeTopic = (name: string, extra: Partial<Topic> = {}): Topic => ({
  id: uuid(), name, isArchived: false, createdAt: AT, updatedAt: AT, ...extra,
})
export const makeExpense = (
  amount: number, expenseDate: string, topicId: string, extra: Partial<Expense> = {},
): Expense => ({ id: uuid(), amount, expenseDate, topicId, createdAt: AT, updatedAt: AT, ...extra })
