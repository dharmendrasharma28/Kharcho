import { afterEach, describe, expect, it } from 'vitest'
import {
  addDays, addMonths, daysInRange, formatRange, isValidISODate, periodRange, shiftPeriod, startOfWeek, todayISO,
} from '../src/lib/dates'

const originalTZ = process.env.TZ
afterEach(() => {
  if (originalTZ === undefined) delete process.env.TZ
  else process.env.TZ = originalTZ
})

describe('todayISO uses the local timezone', () => {
  // 20:00 UTC on 31 Dec is already 1 Jan in India and still 31 Dec in New York.
  const instant = new Date('2025-12-31T20:00:00Z')
  it.each([
    ['Asia/Kolkata', '2026-01-01'],
    ['America/New_York', '2025-12-31'],
    ['Pacific/Kiritimati', '2026-01-01'],
  ])('%s', (tz, expected) => {
    process.env.TZ = tz
    expect(todayISO(instant)).toBe(expected)
  })
})

describe('periodRange', () => {
  it('runs weeks Monday to Sunday by default', () => {
    // 1 Mar 2026 is a Sunday, so it belongs to the week that began in February.
    expect(periodRange('week', '2026-03-01', 1)).toEqual({ from: '2026-02-23', to: '2026-03-01' })
    expect(periodRange('week', '2026-03-02', 1)).toEqual({ from: '2026-03-02', to: '2026-03-08' })
  })
  it('supports Sunday and Saturday starts', () => {
    expect(startOfWeek('2026-03-01', 0)).toBe('2026-03-01')
    expect(startOfWeek('2026-03-01', 6)).toBe('2026-02-28')
  })
  it('crosses year boundaries', () => {
    expect(periodRange('week', '2026-01-01', 1)).toEqual({ from: '2025-12-29', to: '2026-01-04' })
  })
  it('finds month ends, including leap years', () => {
    expect(periodRange('month', '2024-02-10', 1).to).toBe('2024-02-29')
    expect(periodRange('month', '2026-02-10', 1).to).toBe('2026-02-28')
    expect(periodRange('month', '2026-12-31', 1)).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(periodRange('year', '2026-06-15', 1)).toEqual({ from: '2026-01-01', to: '2026-12-31' })
  })
})

describe('arithmetic', () => {
  it('clamps month moves to the last day', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15')
    expect(shiftPeriod('year', '2024-02-29', 1)).toBe('2025-02-28')
  })
  it('is unaffected by daylight saving', () => {
    process.env.TZ = 'America/New_York'
    expect(addDays('2026-03-07', 1)).toBe('2026-03-08')
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09')
    expect(addDays('2026-11-01', 1)).toBe('2026-11-02')
    expect(daysInRange({ from: '2026-01-01', to: '2026-12-31' })).toBe(365)
  })
})

it('validates real calendar days', () => {
  expect(isValidISODate('2024-02-29')).toBe(true)
  for (const bad of ['2026-02-29', '2026-13-01', '2026-00-10', '26-01-01', '', '2026-1-1', '0026-01-01']) {
    expect(isValidISODate(bad)).toBe(false)
  }
})

it('labels the same day in every timezone', () => {
  for (const tz of ['America/Los_Angeles', 'Asia/Kolkata']) {
    process.env.TZ = tz
    expect(formatRange({ from: '2026-03-02', to: '2026-03-08' })).toBe('2 Mar – 8 Mar 2026')
  }
})
