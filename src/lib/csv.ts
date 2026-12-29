import type { Expense, Topic } from './types'

/** Quotes a cell and stops spreadsheets from running user text as a formula. */
function textCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

export function expensesToCsv(
  expenses: readonly Expense[],
  topics: ReadonlyMap<string, Topic>,
  currency: string,
): string {
  const rows = expenses.map((e) =>
    [
      e.expenseDate,
      textCell(topics.get(e.topicId)?.name ?? 'Unknown topic'),
      textCell(e.description ?? ''),
      textCell(e.paymentMode ?? ''),
      e.amount.toFixed(2),
      currency,
    ].join(','),
  )
  // The byte order mark makes Excel read the file as UTF-8.
  return '\uFEFF' + ['Date,Topic,Description,Payment mode,Amount,Currency', ...rows].join('\r\n') + '\r\n'
}
