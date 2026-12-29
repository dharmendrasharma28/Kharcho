import { createBackup, type Backup } from '../lib/backup'
import type { DateRange } from '../lib/dates'
import { uuid } from '../lib/id'
import { sortExpenses } from '../lib/reports'
import { DEFAULT_PAYMENT_MODES, DEFAULT_SETTINGS, UserError, type CloudLink, type Expense, type Settings, type Topic } from '../lib/types'
import { cleanName, expenseRecordSchema, LIMITS, nameKey, topicNameSchema } from '../lib/validation'
import { db as appDb, type ExpenseDatabase, type TopicRow } from './db'

export interface ExpenseInput {
  amount: number
  topicId: string
  expenseDate: string
  description?: string
  paymentMode?: string
}
export interface TopicInput {
  name: string
  icon?: string
  color?: string
}
export type RestoreMode = 'merge' | 'replace'
export interface RestoreResult {
  topicsAdded: number
  expensesAdded: number
  expensesUpdated: number
  expensesUnchanged: number
}

const toRow = (t: Topic): TopicRow => ({ ...t, nameKey: nameKey(t.name) })
const toTopic = (row: TopicRow): Topic => {
  const { nameKey: _key, ...topic } = row
  return topic
}
const now = () => new Date().toISOString()

function checkName(name: string): string {
  const parsed = topicNameSchema.safeParse(name)
  if (!parsed.success) throw new UserError(parsed.error.issues[0]?.message ?? 'Enter a topic name.')
  return parsed.data
}

/** All reads and writes go through here. Takes a database so tests can use their own. */
export function createRepo(db: ExpenseDatabase) {
  async function assertNameFree(name: string, exceptId?: string) {
    const clash = await db.topics.get({ nameKey: nameKey(name) })
    if (!clash || clash.id === exceptId) return
    throw new UserError(
      clash.isArchived
        ? `“${clash.name}” is in your archived topics. Restore it there or use another name.`
        : `You already have a topic called “${clash.name}”.`,
    )
  }

  async function checkExpense(input: ExpenseInput, base: Pick<Expense, 'id' | 'createdAt' | 'updatedAt'>) {
    const parsed = expenseRecordSchema.safeParse({
      ...base,
      amount: input.amount,
      topicId: input.topicId,
      expenseDate: input.expenseDate,
      ...(input.description?.trim() ? { description: input.description.trim() } : {}),
      ...(input.paymentMode ? { paymentMode: input.paymentMode } : {}),
    })
    if (!parsed.success) throw new UserError('Check the amount, topic and date, then save again.')
    if (!(await db.topics.get(input.topicId))) throw new UserError('That topic no longer exists. Choose another one.')
    return parsed.data
  }

  const repo = {
    // Settings
    async getSettings(): Promise<Settings> {
      return { ...DEFAULT_SETTINGS, ...(await db.settings.get('app')) }
    },
    async updateSettings(patch: Partial<Omit<Settings, 'id'>>): Promise<void> {
      await db.transaction('rw', db.settings, async () => {
        await db.settings.put({ ...(await repo.getSettings()), ...patch, id: 'app' })
      })
    },
    /** Records a finished backup, unless the account was changed or disconnected in the meantime. */
    async updateCloud(email: string, patch: Partial<CloudLink>): Promise<void> {
      await db.transaction('rw', db.settings, async () => {
        const { cloud } = await repo.getSettings()
        if (cloud?.email === email) await repo.updateSettings({ cloud: { ...cloud, ...patch } })
      })
    },
    async isEmpty(): Promise<boolean> {
      return (await db.expenses.count()) === 0 && (await db.topics.count()) === 0
    },
    /** A short text that changes whenever something worth backing up changes. */
    async dataSignature(): Promise<string> {
      return db.transaction('r', db.settings, db.topics, db.expenses, async () => {
        const [expenses, topics, lastExpense, lastTopic, s] = await Promise.all([
          db.expenses.count(),
          db.topics.count(),
          db.expenses.orderBy('updatedAt').last(),
          db.topics.orderBy('updatedAt').last(),
          repo.getSettings(),
        ])
        return JSON.stringify([
          expenses, lastExpense?.updatedAt, topics, lastTopic?.updatedAt, s.currency, s.weekStartsOn, s.customPaymentModes,
        ])
      })
    },
    async addPaymentMode(name: string): Promise<string> {
      const clean = cleanName(name)
      if (!clean) throw new UserError('Enter a payment mode name.')
      if (clean.length > LIMITS.paymentMode) throw new UserError(`Keep the name under ${LIMITS.paymentMode} characters.`)
      return db.transaction('rw', db.settings, async () => {
        const { customPaymentModes } = await repo.getSettings()
        if ([...DEFAULT_PAYMENT_MODES, ...customPaymentModes].some((m) => nameKey(m) === nameKey(clean))) {
          throw new UserError(`You already have “${clean}”.`)
        }
        await repo.updateSettings({ customPaymentModes: [...customPaymentModes, clean] })
        return clean
      })
    },
    /** Removes the option from the form. Expenses that used it keep it. */
    async removePaymentMode(name: string): Promise<void> {
      await db.transaction('rw', db.settings, async () => {
        const { customPaymentModes } = await repo.getSettings()
        await repo.updateSettings({ customPaymentModes: customPaymentModes.filter((m) => m !== name) })
      })
    },

    // Topics
    async listTopics(): Promise<Topic[]> {
      return (await db.topics.orderBy('nameKey').toArray()).map(toTopic)
    },
    async createTopic(input: TopicInput): Promise<Topic> {
      const name = checkName(input.name)
      return db.transaction('rw', db.topics, async () => {
        await assertNameFree(name)
        const at = now()
        const topic: Topic = { ...input, name, id: uuid(), isArchived: false, createdAt: at, updatedAt: at }
        await db.topics.add(toRow(topic))
        return topic
      })
    },
    async updateTopic(id: string, input: TopicInput): Promise<void> {
      const name = checkName(input.name)
      await db.transaction('rw', db.topics, async () => {
        const current = await db.topics.get(id)
        if (!current) throw new UserError('That topic no longer exists.')
        await assertNameFree(name, id)
        await db.topics.put(toRow({ ...toTopic(current), ...input, name, updatedAt: now() }))
      })
    },
    async setTopicArchived(id: string, isArchived: boolean): Promise<void> {
      await db.topics.update(id, { isArchived, updatedAt: now() })
    },
    async countTopicExpenses(id: string): Promise<number> {
      return db.expenses.where('topicId').equals(id).count()
    },
    /** Deletes a topic. If it has expenses they must move to another topic, in the same transaction. */
    async deleteTopic(id: string, moveToId?: string): Promise<void> {
      await db.transaction('rw', db.topics, db.expenses, async () => {
        const used = await db.expenses.where('topicId').equals(id).count()
        if (used > 0) {
          if (!moveToId || moveToId === id || !(await db.topics.get(moveToId))) {
            throw new UserError('Choose a topic to move these expenses to, or archive the topic instead.')
          }
          await db.expenses.where('topicId').equals(id).modify({ topicId: moveToId, updatedAt: now() })
        }
        await db.topics.delete(id)
      })
    },

    // Expenses
    async addExpense(input: ExpenseInput): Promise<Expense> {
      return db.transaction('rw', db.topics, db.expenses, async () => {
        const at = now()
        const expense = await checkExpense(input, { id: uuid(), createdAt: at, updatedAt: at })
        await db.expenses.add(expense)
        return expense
      })
    },
    async updateExpense(id: string, input: ExpenseInput): Promise<void> {
      await db.transaction('rw', db.topics, db.expenses, async () => {
        const current = await db.expenses.get(id)
        if (!current) throw new UserError('That expense no longer exists.')
        await db.expenses.put(await checkExpense(input, { id, createdAt: current.createdAt, updatedAt: now() }))
      })
    },
    async deleteExpense(id: string): Promise<void> {
      await db.expenses.delete(id)
    },
    async getExpense(id: string): Promise<Expense | null> {
      return (await db.expenses.get(id)) ?? null
    },
    async listExpenses(range?: DateRange): Promise<Expense[]> {
      return range
        ? db.expenses.where('expenseDate').between(range.from, range.to, true, true).toArray()
        : db.expenses.toArray()
    },
    /** The latest expenses by date, then by time added. */
    async recentExpenses(limit: number): Promise<Expense[]> {
      const last = (await db.expenses.orderBy('expenseDate').reverse().limit(limit).toArray()).at(-1)
      if (!last) return []
      // Load that whole day too, so ties on the date are broken by time added.
      const rows = await db.expenses.where('expenseDate').aboveOrEqual(last.expenseDate).toArray()
      return sortExpenses(rows).slice(0, limit)
    },

    // Backup
    async exportBackup(): Promise<Backup> {
      return db.transaction('r', db.settings, db.topics, db.expenses, async () =>
        createBackup({
          settings: await repo.getSettings(),
          topics: await repo.listTopics(),
          expenses: await repo.listExpenses(),
        }),
      )
    },
    /**
     * merge: keeps everything on this device and adds what is missing. When both sides have the same
     * record, the one edited most recently wins. Settings on this device are kept.
     * replace: erases this device's data and loads the backup, settings included.
     * Either way it is one transaction, so a failure changes nothing.
     */
    async restoreBackup(backup: Backup, mode: RestoreMode): Promise<RestoreResult> {
      return db.transaction('rw', db.settings, db.topics, db.expenses, async () => {
        const current = await repo.getSettings()
        if (mode === 'replace') {
          await Promise.all([db.topics.clear(), db.expenses.clear()])
          await db.topics.bulkAdd(backup.topics.map(toRow))
          await db.expenses.bulkAdd(backup.expenses)
          const { lastBackupAt, cloud } = current
          await db.settings.put({ ...backup.settings, id: 'app', welcomed: true, lastBackupAt, cloud })
          return {
            topicsAdded: backup.topics.length,
            expensesAdded: backup.expenses.length,
            expensesUpdated: 0,
            expensesUnchanged: 0,
          }
        }

        const result: RestoreResult = { topicsAdded: 0, expensesAdded: 0, expensesUpdated: 0, expensesUnchanged: 0 }
        const isNewer = (a: string, b: string) => Date.parse(a) > Date.parse(b)
        const topicIdMap = new Map<string, string>()
        for (const topic of backup.topics) {
          const row = toRow(topic)
          const sameId = await db.topics.get(topic.id)
          const sameName = await db.topics.get({ nameKey: row.nameKey })
          if (sameId) {
            topicIdMap.set(topic.id, topic.id)
            const nameIsFree = !sameName || sameName.id === topic.id
            if (nameIsFree && isNewer(topic.updatedAt, sameId.updatedAt)) await db.topics.put(row)
          } else if (sameName) {
            // Same topic created separately on another device: use the one already here.
            topicIdMap.set(topic.id, sameName.id)
          } else {
            topicIdMap.set(topic.id, topic.id)
            await db.topics.add(row)
            result.topicsAdded += 1
          }
        }

        const existing = await db.expenses.bulkGet(backup.expenses.map((e) => e.id))
        const toWrite: Expense[] = []
        backup.expenses.forEach((expense, i) => {
          const mine = existing[i]
          if (mine && !isNewer(expense.updatedAt, mine.updatedAt)) {
            result.expensesUnchanged += 1
            return
          }
          toWrite.push({ ...expense, topicId: topicIdMap.get(expense.topicId)! })
          if (mine) result.expensesUpdated += 1
          else result.expensesAdded += 1
        })
        await db.expenses.bulkPut(toWrite)

        const known = new Set([...DEFAULT_PAYMENT_MODES, ...current.customPaymentModes].map(nameKey))
        const extra = backup.settings.customPaymentModes.filter((m) => !known.has(nameKey(m)))
        if (extra.length) {
          await repo.updateSettings({ customPaymentModes: [...current.customPaymentModes, ...extra] })
        }
        return result
      })
    },
    /** Erases topics, expenses and settings on this device. */
    async eraseAll(): Promise<void> {
      await db.transaction('rw', db.settings, db.topics, db.expenses, async () => {
        await Promise.all([db.settings.clear(), db.topics.clear(), db.expenses.clear()])
      })
    },
  }
  return repo
}

export const repo = createRepo(appDb)
