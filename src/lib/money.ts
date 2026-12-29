/**
 * Totals are added up in whole paise (hundredths) so that decimals such as 0.1 + 0.2 never drift.
 * Only currencies with two decimal places are offered.
 */
export const CURRENCIES = [
  { code: 'INR', name: 'Indian Rupee', locale: 'en-IN' },
  { code: 'USD', name: 'US Dollar', locale: 'en-US' },
  { code: 'EUR', name: 'Euro', locale: 'en-IE' },
  { code: 'GBP', name: 'British Pound', locale: 'en-GB' },
  { code: 'AED', name: 'UAE Dirham', locale: 'en-AE' },
  { code: 'SGD', name: 'Singapore Dollar', locale: 'en-SG' },
  { code: 'AUD', name: 'Australian Dollar', locale: 'en-AU' },
  { code: 'CAD', name: 'Canadian Dollar', locale: 'en-CA' },
  { code: 'NPR', name: 'Nepalese Rupee', locale: 'en-IN' },
  { code: 'BDT', name: 'Bangladeshi Taka', locale: 'en-IN' },
  { code: 'LKR', name: 'Sri Lankan Rupee', locale: 'en-IN' },
] as const

export const CURRENCY_CODES: readonly string[] = CURRENCIES.map((c) => c.code)
export const MAX_AMOUNT = 9_999_999_999.99

export const toMinor = (amount: number): number => Math.round(amount * 100)

/** True for a positive amount with no more than two decimals. */
export function isValidAmount(n: number): boolean {
  return Number.isFinite(n) && n > 0 && n <= MAX_AMOUNT && Math.abs(n * 100 - Math.round(n * 100)) < 1e-3
}

const PLAIN = /^(\d+(\.\d{0,2})?|\.\d{1,2})$/
// 1,25,000.50 and 125,000.50 both pass. "12,50" does not, so a decimal comma is never read as 1250.
const GROUPED = /^\d{1,3}(,\d{2,3})*,\d{3}(\.\d{0,2})?$/

/** Reads what the user typed. Returns null when it is not a valid positive amount. */
export function parseAmount(text: string): number | null {
  const t = text.trim().replace(/^₹\s*/, '')
  if (!PLAIN.test(t) && !GROUPED.test(t)) return null
  const n = Number(t.replaceAll(',', ''))
  return isValidAmount(n) ? n : null
}

const localeOf = (currency: string) => CURRENCIES.find((c) => c.code === currency)?.locale ?? 'en-IN'

const formatters = new Map<string, Intl.NumberFormat>()
function formatter(currency: string): Intl.NumberFormat {
  let f = formatters.get(currency)
  if (!f) {
    f = new Intl.NumberFormat(localeOf(currency), {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
    formatters.set(currency, f)
  }
  return f
}

/** 12500000 -> ₹1,25,000.00 */
export const formatMinor = (minor: number, currency: string): string => formatter(currency).format(minor / 100)

export const formatAmount = (amount: number, currency: string): string => formatter(currency).format(amount)

export const currencySymbol = (currency: string): string =>
  formatter(currency).formatToParts(0).find((p) => p.type === 'currency')?.value ?? currency

/** Short form for chart axes: 1.5K, 2L, 3Cr (or 2M outside the lakh system). */
export function formatCompact(minor: number, currency: string): string {
  const n = minor / 100
  const units: [number, string][] =
    localeOf(currency) === 'en-IN'
      ? [[1e7, 'Cr'], [1e5, 'L'], [1e3, 'K']]
      : [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']]
  for (const [size, suffix] of units) {
    if (n >= size) return `${Number((n / size).toFixed(1))}${suffix}`
  }
  return String(Number(n.toFixed(0)))
}

/** Round axis values from zero to just above `max`, in steps of 1, 2 or 5 times a power of ten. */
export function axisTicks(max: number): number[] {
  const rough = Math.max(max, 100) / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  // Never smaller than one whole currency unit, because axis labels show no decimals.
  const step = Math.max(100, [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough)!)
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step)
}
