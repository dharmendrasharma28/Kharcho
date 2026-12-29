import Dexie, { type EntityTable } from 'dexie'
import type { Expense, Settings, Topic } from '../lib/types'

/** A stored topic carries its normalised name so the database itself refuses duplicates. */
export interface TopicRow extends Topic {
  nameKey: string
}

export class ExpenseDatabase extends Dexie {
  expenses!: EntityTable<Expense, 'id'>
  topics!: EntityTable<TopicRow, 'id'>
  settings!: EntityTable<Settings, 'id'>

  constructor(name = 'expense-tracker') {
    super(name)
    /*
     * Schema history. Never edit a version that has shipped: add the next one below it with an
     * .upgrade() step that converts existing rows. Dexie runs the upgrade in one transaction, so a
     * failure leaves the old data untouched.
     */
    this.version(1).stores({
      expenses: 'id, expenseDate, topicId, paymentMode, amount',
      topics: 'id, &nameKey',
      settings: 'id',
    })
    // Adds an index on the edit time, used to notice changes that need backing up. Rows are unchanged.
    this.version(2).stores({
      expenses: 'id, expenseDate, topicId, paymentMode, amount, updatedAt',
      topics: 'id, &nameKey, updatedAt',
    })
  }
}

export const db = new ExpenseDatabase()
