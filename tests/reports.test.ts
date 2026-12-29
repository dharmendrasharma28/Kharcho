import { describe, expect, it } from 'vitest'
import { periodRange } from '../src/lib/dates'
import {
  bucketize, byPaymentMode, byTopic, comparisonRange, filterExpenses, granularityFor, sortExpenses, summarize, within,
} from '../src/lib/reports'
import { makeExpense, makeTopic } from './helpers'

const food = makeTopic('Food')
const travel = makeTopic('Travel')
const topics = new Map([food, travel].map((t) => [t.id, t]))
const expenses = [
  makeExpense(0.1, '2026-02-28', food.id, { description: 'Chai', paymentMode: 'UPI' }),
  makeExpense(0.2, '2026-03-01', food.id, { description: 'Chai and samosa', paymentMode: 'Cash' }),
  makeExpense(100, '2026-03-02', travel.id, { description: 'Metro card', paymentMode: 'UPI' }),
  makeExpense(50.55, '2026-03-31', travel.id),
  makeExpense(10, '2026-04-01', food.id, { paymentMode: 'UPI' }),
]

it('adds paise without floating point drift', () => {
  expect(summarize(expenses.slice(0, 2))).toEqual({ total: 30, count: 2, average: 15 })
  expect(summarize([])).toEqual({ total: 0, count: 0, average: 0 })
})

it('includes both ends of a period and nothing outside it', () => {
  expect(summarize(within(expenses, periodRange('month', '2026-03-15', 1)))).toEqual({
    total: 15075, count: 3, average: 5025,
  })
  // The week of 23 Feb to 1 Mar spans two months.
  expect(summarize(within(expenses, periodRange('week', '2026-03-01', 1))).total).toBe(30)
})

it('splits totals by topic and payment mode', () => {
  const t = byTopic(expenses)
  expect(t.map((g) => [g.key, g.total, g.count])).toEqual([[travel.id, 15055, 2], [food.id, 1030, 3]])
  expect(t.reduce((s, g) => s + g.share, 0)).toBeCloseTo(1)
  expect(byPaymentMode(expenses).map((g) => [g.key, g.total])).toEqual([['UPI', 11010], ['', 5055], ['Cash', 20]])
})

describe('bucketize', () => {
  const march = periodRange('month', '2026-03-15', 1)
  it('covers every day and matches the period total', () => {
    const b = bucketize(expenses, march, 'day', 1)
    expect(b).toHaveLength(31)
    expect(b.reduce((s, x) => s + x.total, 0)).toBe(15075)
    expect(b[30]!.total).toBe(5055)
  })
  it('clips weeks to the range without losing or repeating days', () => {
    const b = bucketize(expenses, march, 'week', 1)
    expect(b.map((x) => [x.from, x.to])).toEqual([
      ['2026-03-01', '2026-03-01'], ['2026-03-02', '2026-03-08'], ['2026-03-09', '2026-03-15'],
      ['2026-03-16', '2026-03-22'], ['2026-03-23', '2026-03-29'], ['2026-03-30', '2026-03-31'],
    ])
    expect(b.reduce((s, x) => s + x.total, 0)).toBe(15075)
  })
  it('builds comparison periods ending with the current one', () => {
    const r = comparisonRange('month', '2026-03-31', 1)
    expect(r).toEqual({ from: '2025-10-01', to: '2026-03-31' })
    expect(bucketize(expenses, r, 'month', 1).map((x) => x.label)).toEqual(['Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'])
    expect(bucketize(expenses, comparisonRange('week', '2026-01-01', 1), 'week', 1)).toHaveLength(8)
  })
  it('picks a readable size', () => {
    expect(granularityFor({ from: '2026-03-01', to: '2026-03-31' })).toBe('day')
    expect(granularityFor({ from: '2026-01-01', to: '2026-04-30' })).toBe('week')
    expect(granularityFor({ from: '2025-01-01', to: '2026-04-30' })).toBe('month')
    expect(granularityFor({ from: '2015-01-01', to: '2026-04-30' })).toBe('year')
  })
})

describe('search, filters and sorting', () => {
  it('combine without changing the source', () => {
    const before = structuredClone(expenses)
    const found = filterExpenses(expenses, topics, { text: 'CHAI food', from: '2026-03-01', paymentMode: 'Cash' })
    expect(sortExpenses(found, 'amount-asc').map((e) => e.amount)).toEqual([0.2])
    expect(expenses).toEqual(before)
  })
  it('search by topic name and by missing payment mode', () => {
    expect(filterExpenses(expenses, topics, { text: 'trav' })).toHaveLength(2)
    expect(filterExpenses(expenses, topics, { paymentMode: '' })).toHaveLength(1)
    expect(filterExpenses(expenses, topics, { text: 'nothing like this' })).toEqual([])
  })
  it('sort newest first by default, then by time added', () => {
    const later = makeExpense(1, '2026-04-01', food.id, { createdAt: '2026-04-01T10:00:00.000Z' })
    expect(sortExpenses([...expenses, later]).slice(0, 2).map((e) => e.amount)).toEqual([1, 10])
    expect(sortExpenses(expenses, 'amount-desc')[0]!.amount).toBe(100)
  })
})
