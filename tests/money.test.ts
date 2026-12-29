import { describe, expect, it } from 'vitest'
import { axisTicks, formatCompact, formatMinor, isValidAmount, parseAmount, toMinor } from '../src/lib/money'

describe('parseAmount', () => {
  it.each([
    ['120', 120], ['120.5', 120.5], ['0.01', 0.01], ['.75', 0.75], [' 1,25,000.50 ', 125000.5],
    ['125,000', 125000], ['₹ 99', 99], ['5.', 5],
  ])('reads %s', (text, value) => expect(parseAmount(text)).toBe(value))

  it.each(['', '0', '0.00', '-5', 'abc', '1.234', '12,50', '1e5', 'Infinity', '1.2.3', '99999999999'])(
    'rejects "%s"', (text) => expect(parseAmount(text)).toBeNull(),
  )
})

it('keeps paise exact', () => {
  expect(toMinor(1.15)).toBe(115)
  expect(toMinor(0.1) + toMinor(0.2)).toBe(30)
  expect(toMinor(9_999_999_999.99)).toBe(999_999_999_999)
  expect(isValidAmount(1.005)).toBe(false)
  expect(isValidAmount(NaN)).toBe(false)
})

it('formats rupees with Indian digit grouping', () => {
  expect(formatMinor(12_500_000, 'INR')).toBe('₹1,25,000.00')
  expect(formatMinor(5, 'INR')).toBe('₹0.05')
  expect(formatMinor(12_500_000, 'USD')).toBe('$125,000.00')
})

it('shortens axis values', () => {
  expect(formatCompact(150_000, 'INR')).toBe('1.5K')
  expect(formatCompact(25_000_000, 'INR')).toBe('2.5L')
  expect(formatCompact(200_000_000, 'USD')).toBe('2M')
  expect(formatCompact(50_000, 'INR')).toBe('500')
})

it('uses round axis steps that reach the largest value', () => {
  expect(axisTicks(125_075)).toEqual([0, 50_000, 100_000, 150_000])
  expect(axisTicks(400)).toEqual([0, 100, 200, 300, 400])
  for (const max of [1, 99, 100, 12_345, 999_999, 7_777_777_777]) {
    const t = axisTicks(max)
    expect(t.at(-1)).toBeGreaterThanOrEqual(max)
    expect(t.length).toBeLessThanOrEqual(6)
  }
})
