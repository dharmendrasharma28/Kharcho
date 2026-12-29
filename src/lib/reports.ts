import {
  daysInRange,
  formatDate,
  formatDayMonth,
  formatMonth,
  formatMonthShort,
  formatRange,
  formatWeekday,
  inRange,
  periodRange,
  shiftPeriod,
  type DateRange,
  type ISODate,
  type PeriodKind,
} from './dates'
import { toMinor } from './money'
import type { Expense, Topic, WeekStart } from './types'

/** All totals below are whole paise (hundredths). */
export interface Summary {
  total: number
  count: number
  average: number
}

export const sumMinor = (expenses: readonly Expense[]): number =>
  expenses.reduce((sum, e) => sum + toMinor(e.amount), 0)

export function summarize(expenses: readonly Expense[]): Summary {
  const total = sumMinor(expenses)
  return { total, count: expenses.length, average: expenses.length ? Math.round(total / expenses.length) : 0 }
}

export const within = (expenses: readonly Expense[], range: DateRange): Expense[] =>
  expenses.filter((e) => inRange(e.expenseDate, range))

export interface Group {
  key: string
  total: number
  count: number
  /** Fraction of the grand total, 0 to 1. */
  share: number
}

function groupBy(expenses: readonly Expense[], keyOf: (e: Expense) => string): Group[] {
  const groups = new Map<string, Group>()
  for (const e of expenses) {
    const key = keyOf(e)
    const g = groups.get(key) ?? { key, total: 0, count: 0, share: 0 }
    g.total += toMinor(e.amount)
    g.count += 1
    groups.set(key, g)
  }
  const total = sumMinor(expenses)
  return [...groups.values()]
    .map((g) => ({ ...g, share: total ? g.total / total : 0 }))
    .sort((a, b) => b.total - a.total || a.key.localeCompare(b.key))
}

export const byTopic = (expenses: readonly Expense[]) => groupBy(expenses, (e) => e.topicId)
/** Expenses saved without a payment mode are grouped under an empty key. */
export const byPaymentMode = (expenses: readonly Expense[]) => groupBy(expenses, (e) => e.paymentMode ?? '')

export interface Bucket extends DateRange {
  /** Short axis label. */
  label: string
  /** Full label for tooltips and tables. */
  title: string
  total: number
  count: number
}

function labelBucket(kind: PeriodKind, r: DateRange, span: number): { label: string; title: string } {
  switch (kind) {
    case 'day':
      return {
        label: span <= 7 ? formatWeekday(r.from) : formatDayMonth(r.from),
        title: `${formatWeekday(r.from)}, ${formatDate(r.from)}`,
      }
    case 'week':
      return { label: formatDayMonth(r.from), title: formatRange(r) }
    case 'month':
      return { label: formatMonthShort(r.from), title: formatMonth(r.from) }
    case 'year':
      return { label: r.from.slice(0, 4), title: r.from.slice(0, 4) }
  }
}

/** Splits a range into days, weeks, months or years. Buckets are clipped to the range and include empty ones. */
export function bucketize(
  expenses: readonly Expense[],
  range: DateRange,
  kind: PeriodKind,
  weekStartsOn: WeekStart,
): Bucket[] {
  const buckets: Bucket[] = []
  const span = daysInRange(range)
  let start: ISODate = range.from
  while (start <= range.to) {
    const full = periodRange(kind, start, weekStartsOn)
    const r = { from: start, to: full.to < range.to ? full.to : range.to }
    buckets.push({ ...r, ...labelBucket(kind, r, span), total: 0, count: 0 })
    start = shiftPeriod('day', full.to, 1)
  }
  for (const e of expenses) {
    if (!inRange(e.expenseDate, range)) continue
    const b = buckets.find((x) => e.expenseDate <= x.to)
    if (b) {
      b.total += toMinor(e.amount)
      b.count += 1
    }
  }
  return buckets
}

/** Picks a bucket size that keeps a chart readable for the given range. */
export function granularityFor(range: DateRange): PeriodKind {
  const days = daysInRange(range)
  if (days <= 31) return 'day'
  if (days <= 184) return 'week'
  if (days <= 366 * 3) return 'month'
  return 'year'
}

export const COMPARE_COUNT: Record<PeriodKind, number> = { day: 14, week: 8, month: 6, year: 5 }

/** The range covered by the comparison chart: the anchor's period and the ones before it. */
export function comparisonRange(kind: PeriodKind, anchor: ISODate, weekStartsOn: WeekStart): DateRange {
  const first = periodRange(kind, anchor, weekStartsOn).from
  return {
    from: periodRange(kind, shiftPeriod(kind, first, -(COMPARE_COUNT[kind] - 1)), weekStartsOn).from,
    to: periodRange(kind, anchor, weekStartsOn).to,
  }
}

export interface ExpenseFilter {
  text?: string
  from?: ISODate
  to?: ISODate
  topicId?: string
  /** An empty string matches expenses with no payment mode. */
  paymentMode?: string
}
export type SortOrder = 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc'

const newestFirst = (a: Expense, b: Expense) =>
  b.expenseDate.localeCompare(a.expenseDate) || b.createdAt.localeCompare(a.createdAt)

export function sortExpenses(expenses: readonly Expense[], order: SortOrder = 'date-desc'): Expense[] {
  const compare: Record<SortOrder, (a: Expense, b: Expense) => number> = {
    'date-desc': newestFirst,
    'date-asc': (a, b) => newestFirst(b, a),
    'amount-desc': (a, b) => b.amount - a.amount || newestFirst(a, b),
    'amount-asc': (a, b) => a.amount - b.amount || newestFirst(a, b),
  }
  return [...expenses].sort(compare[order])
}

/** Applies every given filter together. Returns a new array and leaves the input untouched. */
export function filterExpenses(
  expenses: readonly Expense[],
  topics: ReadonlyMap<string, Topic>,
  f: ExpenseFilter,
): Expense[] {
  const words = (f.text ?? '').toLowerCase().split(/\s+/).filter(Boolean)
  return expenses.filter((e) => {
    if (f.from && e.expenseDate < f.from) return false
    if (f.to && e.expenseDate > f.to) return false
    if (f.topicId && e.topicId !== f.topicId) return false
    if (f.paymentMode !== undefined && (e.paymentMode ?? '') !== f.paymentMode) return false
    if (words.length) {
      const haystack = `${e.description ?? ''} ${topics.get(e.topicId)?.name ?? ''}`.toLowerCase()
      return words.every((w) => haystack.includes(w))
    }
    return true
  })
}
