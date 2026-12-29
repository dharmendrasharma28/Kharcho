import { z } from 'zod'
import { isValidISODate } from './dates'
import { CURRENCY_CODES, isValidAmount, parseAmount } from './money'
import { DEFAULT_SETTINGS } from './types'

// Zod's compiled mode needs eval, which the app's content security policy blocks.
z.config({ jitless: true })

export const LIMITS = { topicName: 40, description: 300, paymentMode: 30 } as const

/** Collapses extra spaces so " Food  court " is stored as "Food court". */
export const cleanName = (s: string) => s.normalize('NFC').trim().replace(/\s+/g, ' ')
/** The form used to compare names, ignoring case and spacing. */
export const nameKey = (s: string) => cleanName(s).toLowerCase()

const isoDate = z.string().refine(isValidISODate, 'Enter a valid date.')

/** What the expense form submits. The amount arrives as typed text. */
export const expenseFormSchema = z.object({
  amount: z.string().transform((text, ctx) => {
    const n = parseAmount(text)
    if (n !== null) return n
    ctx.addIssue({
      code: 'custom',
      message: text.trim() ? 'Enter an amount above zero, such as 120 or 120.50.' : 'Enter an amount.',
    })
    return z.NEVER
  }),
  topicId: z.string().min(1, 'Choose a topic.'),
  expenseDate: isoDate,
  description: z.string().trim().max(LIMITS.description, `Keep the note under ${LIMITS.description} characters.`),
  paymentMode: z.string().max(LIMITS.paymentMode),
})
export type ExpenseFormErrors = Partial<Record<keyof z.input<typeof expenseFormSchema>, string>>

export const topicNameSchema = z
  .string()
  .transform(cleanName)
  .pipe(z.string().min(1, 'Enter a topic name.').max(LIMITS.topicName, `Keep the name under ${LIMITS.topicName} characters.`))

const id = z.uuid()
const timestamp = z.iso.datetime({ offset: true })

export const topicRecordSchema = z.object({
  id,
  name: topicNameSchema,
  icon: z.string().max(40).optional(),
  color: z.string().max(40).optional(),
  isArchived: z.boolean(),
  createdAt: timestamp,
  updatedAt: timestamp,
})

export const expenseRecordSchema = z.object({
  id,
  amount: z.number().refine(isValidAmount, 'Amount must be above zero with at most two decimals.'),
  topicId: id,
  expenseDate: isoDate,
  description: z.string().max(LIMITS.description).optional(),
  paymentMode: z.string().max(LIMITS.paymentMode).optional(),
  createdAt: timestamp,
  updatedAt: timestamp,
})

export const settingsRecordSchema = z.object({
  currency: z.string().refine((c) => CURRENCY_CODES.includes(c), 'Unknown currency.'),
  weekStartsOn: z.union([z.literal(0), z.literal(1), z.literal(6)]),
  theme: z.enum(['system', 'light', 'dark']),
  customPaymentModes: z
    .array(z.string().trim().min(1).max(LIMITS.paymentMode))
    .max(50)
    .default(DEFAULT_SETTINGS.customPaymentModes),
})
