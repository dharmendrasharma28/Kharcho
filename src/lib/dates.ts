import type { WeekStart } from './types'

/**
 * Every date here is a calendar day written as YYYY-MM-DD. Day arithmetic runs in UTC, where each day
 * is exactly 24 hours, so daylight-saving changes cannot move an expense to a neighbouring day.
 * Only `todayISO` looks at the clock, and it uses the device's local timezone.
 */
export type ISODate = string
export type PeriodKind = 'day' | 'week' | 'month' | 'year'
export interface DateRange {
  from: ISODate
  /** Inclusive. */
  to: ISODate
}

const DAY_MS = 86_400_000
const pad = (n: number, width = 2) => String(n).padStart(width, '0')
const iso = (y: number, m: number, d: number): ISODate => `${pad(y, 4)}-${pad(m)}-${pad(d)}`
const fromUTC = (d: Date): ISODate => iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())

function parts(date: ISODate): [number, number, number] {
  return [Number(date.slice(0, 4)), Number(date.slice(5, 7)), Number(date.slice(8, 10))]
}
function toUTC(date: ISODate): Date {
  const [y, m, d] = parts(date)
  return new Date(Date.UTC(y, m - 1, d))
}

export const todayISO = (now: Date = new Date()): ISODate =>
  iso(now.getFullYear(), now.getMonth() + 1, now.getDate())

export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const y = Number(value.slice(0, 4))
  return y >= 1900 && y <= 2200 && fromUTC(toUTC(value)) === value
}

export const addDays = (date: ISODate, n: number): ISODate => fromUTC(new Date(toUTC(date).getTime() + n * DAY_MS))

/** Days from `a` to `b`. Negative when `b` is earlier. */
export const daysBetween = (a: ISODate, b: ISODate): number =>
  Math.round((toUTC(b).getTime() - toUTC(a).getTime()) / DAY_MS)

/** Number of days in the range, counting both ends. */
export const daysInRange = (r: DateRange): number => daysBetween(r.from, r.to) + 1

const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()

/** Moves by whole months and clamps the day, so 31 Jan + 1 month is 28 or 29 Feb. */
export function addMonths(date: ISODate, n: number): ISODate {
  const [y, m, d] = parts(date)
  const index = y * 12 + (m - 1) + n
  const ny = Math.floor(index / 12)
  const nm = (index % 12) + 1
  return iso(ny, nm, Math.min(d, daysInMonth(ny, nm)))
}

export function startOfWeek(date: ISODate, weekStartsOn: WeekStart): ISODate {
  const weekday = toUTC(date).getUTCDay()
  return addDays(date, -((weekday - weekStartsOn + 7) % 7))
}

/** The calendar day, week, month or year that contains `anchor`. */
export function periodRange(kind: PeriodKind, anchor: ISODate, weekStartsOn: WeekStart): DateRange {
  const [y, m] = parts(anchor)
  switch (kind) {
    case 'day':
      return { from: anchor, to: anchor }
    case 'week': {
      const from = startOfWeek(anchor, weekStartsOn)
      return { from, to: addDays(from, 6) }
    }
    case 'month':
      return { from: iso(y, m, 1), to: iso(y, m, daysInMonth(y, m)) }
    case 'year':
      return { from: iso(y, 1, 1), to: iso(y, 12, 31) }
  }
}

export function shiftPeriod(kind: PeriodKind, anchor: ISODate, n: number): ISODate {
  switch (kind) {
    case 'day':
      return addDays(anchor, n)
    case 'week':
      return addDays(anchor, n * 7)
    case 'month':
      return addMonths(anchor, n)
    case 'year':
      return addMonths(anchor, n * 12)
  }
}

export const inRange = (date: ISODate, r: DateRange): boolean => date >= r.from && date <= r.to

const cache = new Map<string, Intl.DateTimeFormat>()
function fmt(date: ISODate, options: Intl.DateTimeFormatOptions): string {
  const key = JSON.stringify(options)
  let f = cache.get(key)
  if (!f) {
    f = new Intl.DateTimeFormat('en-IN', { ...options, timeZone: 'UTC' })
    cache.set(key, f)
  }
  return f.format(toUTC(date))
}

/** 5 Mar 2026 */
export const formatDate = (d: ISODate) => fmt(d, { day: 'numeric', month: 'short', year: 'numeric' })
/** 5 Mar */
export const formatDayMonth = (d: ISODate) => fmt(d, { day: 'numeric', month: 'short' })
/** Mon */
export const formatWeekday = (d: ISODate) => fmt(d, { weekday: 'short' })
/** Mar */
export const formatMonthShort = (d: ISODate) => fmt(d, { month: 'short' })
/** March 2026 */
export const formatMonth = (d: ISODate) => fmt(d, { month: 'long', year: 'numeric' })

export function formatRelativeDay(d: ISODate, today: ISODate): string {
  if (d === today) return 'Today'
  if (d === addDays(today, -1)) return 'Yesterday'
  return `${formatWeekday(d)}, ${d.slice(0, 4) === today.slice(0, 4) ? formatDayMonth(d) : formatDate(d)}`
}

export function formatRange(r: DateRange): string {
  if (r.from === r.to) return formatDate(r.from)
  const sameYear = r.from.slice(0, 4) === r.to.slice(0, 4)
  return `${sameYear ? formatDayMonth(r.from) : formatDate(r.from)} – ${formatDate(r.to)}`
}

export function formatPeriod(kind: PeriodKind, r: DateRange): string {
  if (kind === 'month') return formatMonth(r.from)
  if (kind === 'year') return r.from.slice(0, 4)
  return formatRange(r)
}

/** A moment in local time, such as 29 Dec 2026, 10:12 pm. */
export const formatWhen = (timestamp: string): string =>
  new Date(timestamp).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

/** Local date and time for file names, such as 2026-07-04-1830. A unique name avoids "download again?" questions. */
export const fileStamp = (d = new Date()) =>
  `${todayISO(d)}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`
