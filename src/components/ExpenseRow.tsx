import { Link } from 'react-router-dom'
import { useAppData } from '../hooks/data'
import type { Expense } from '../lib/types'
import { TopicIcon } from './icons'

/** One transaction. Opens the edit screen. */
export function ExpenseRow({ expense, date }: { expense: Expense; date?: string }) {
  const { topicsById, amount } = useAppData()
  const topic = topicsById.get(expense.topicId)
  const details = [date, expense.paymentMode, expense.description].filter(Boolean).join(' · ')
  return (
    <li>
      <Link
        to={`/expense/${expense.id}`}
        className="-mx-2 flex min-h-16 items-center gap-3 rounded-xl px-2 py-2 hover:bg-sunken"
      >
        <TopicIcon topic={topic} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{topic?.name ?? 'Unknown topic'}</span>
          {details && <span className="block truncate text-sm text-muted">{details}</span>}
        </span>
        <span className="money shrink-0 font-semibold">{amount(expense.amount)}</span>
      </Link>
    </li>
  )
}
