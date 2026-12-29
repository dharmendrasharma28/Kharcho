import { z } from 'zod'
import { UserError, type Expense, type Settings, type Topic } from './types'
import { expenseRecordSchema, nameKey, settingsRecordSchema, topicRecordSchema } from './validation'

export const BACKUP_FORMAT = 'expense-tracker-backup'
export const BACKUP_VERSION = 1

const backupSchema = z
  .object({
    format: z.literal(BACKUP_FORMAT),
    version: z.literal(BACKUP_VERSION),
    exportedAt: z.iso.datetime({ offset: true }),
    settings: settingsRecordSchema,
    topics: z.array(topicRecordSchema),
    expenses: z.array(expenseRecordSchema),
  })
  .superRefine((b, ctx) => {
    const fail = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message })
    const topicIds = new Set<string>()
    const names = new Set<string>()
    b.topics.forEach((t, i) => {
      if (topicIds.has(t.id)) fail(['topics', i, 'id'], 'This topic ID appears twice.')
      if (names.has(nameKey(t.name))) fail(['topics', i, 'name'], 'This topic name appears twice.')
      topicIds.add(t.id)
      names.add(nameKey(t.name))
    })
    const expenseIds = new Set<string>()
    b.expenses.forEach((e, i) => {
      if (expenseIds.has(e.id)) fail(['expenses', i, 'id'], 'This expense ID appears twice.')
      if (!topicIds.has(e.topicId)) fail(['expenses', i, 'topicId'], 'This expense points to a missing topic.')
      expenseIds.add(e.id)
    })
  })

export type Backup = z.output<typeof backupSchema>

export function createBackup(data: {
  settings: Settings
  topics: Topic[]
  expenses: Expense[]
  now?: Date
}): Backup {
  const { currency, weekStartsOn, theme, customPaymentModes } = data.settings
  // Parsing on the way out guarantees that every file this app writes can be read back.
  return backupSchema.parse({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: (data.now ?? new Date()).toISOString(),
    settings: { currency, weekStartsOn, theme, customPaymentModes },
    topics: data.topics,
    expenses: data.expenses,
  })
}

/** Checks a backup file completely before anything is written. Throws a UserError that explains the problem. */
export function parseBackup(text: string): Backup {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new UserError('This file is not a backup. Choose the .json file you exported from this app.')
  }
  const head = z.object({ format: z.literal(BACKUP_FORMAT), version: z.number() }).safeParse(raw)
  if (!head.success) {
    throw new UserError('This file is not a backup. Choose the .json file you exported from this app.')
  }
  if (head.data.version > BACKUP_VERSION) {
    throw new UserError('This backup was made by a newer version of the app. Update the app, then try again.')
  }
  const result = backupSchema.safeParse(raw)
  if (!result.success) {
    const issue = result.error.issues[0]
    const [section, index, field] = issue?.path ?? []
    const where =
      typeof index === 'number'
        ? `${section === 'topics' ? 'topic' : 'expense'} ${index + 1}${field ? ` (${String(field)})` : ''}`
        : String(section ?? 'file')
    throw new UserError(`This backup is damaged at ${where}: ${issue?.message ?? 'unknown problem'} Nothing was changed.`)
  }
  return result.data
}
