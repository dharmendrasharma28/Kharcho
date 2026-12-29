export const TOPIC_COLORS = ['blue', 'orange', 'aqua', 'yellow', 'magenta', 'green', 'violet', 'red'] as const
export type TopicColor = (typeof TOPIC_COLORS)[number]

export interface Topic {
  id: string
  name: string
  icon?: string
  color?: string
  isArchived: boolean
  createdAt: string
  updatedAt: string
}

export interface Expense {
  id: string
  /** Positive amount in the main currency unit, with at most two decimals. */
  amount: number
  topicId: string
  /** Local calendar day the money was spent, as YYYY-MM-DD. Has no timezone, so it never shifts. */
  expenseDate: string
  description?: string
  paymentMode?: string
  createdAt: string
  updatedAt: string
}

export type ThemeMode = 'system' | 'light' | 'dark'
/** 0 = Sunday, 1 = Monday, 6 = Saturday */
export type WeekStart = 0 | 1 | 6

export interface Settings {
  id: 'app'
  currency: string
  weekStartsOn: WeekStart
  theme: ThemeMode
  /** Payment modes the user added on top of the built-in ones. */
  customPaymentModes: string[]
  /** When this device last produced a backup file. Not part of the backup itself. */
  lastBackupAt?: string
  /** Set once the welcome screen is done. Not part of the backup. */
  welcomed?: boolean
  /** The linked Google account. Not part of the backup. */
  cloud?: CloudLink
}

export interface CloudLink {
  email: string
  lastBackupAt?: string
  /** What the data looked like at the last backup. See repo.dataSignature. */
  signature?: string
  /** Today's file in Drive and the day it belongs to. */
  fileId?: string
  fileDay?: string
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  currency: 'INR',
  weekStartsOn: 1,
  theme: 'system',
  customPaymentModes: [],
}

export const DEFAULT_PAYMENT_MODES = ['Cash', 'UPI', 'Debit Card', 'Credit Card', 'Net Banking', 'Other'] as const

/** An error whose message is written for the user and safe to show as is. */
export class UserError extends Error {}
