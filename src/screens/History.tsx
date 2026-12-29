import { Download, Plus, Search, SlidersHorizontal } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ExpenseRow } from '../components/ExpenseRow'
import { useToast } from '../components/toast'
import { EmptyState, ErrorNote, errorText, Loading, PageHeader, plural } from '../components/ui'
import { useToday } from '../hooks/browser'
import { useAppData, useExpenses } from '../hooks/data'
import { exportCsv } from '../lib/exports'
import { formatDate, formatRelativeDay } from '../lib/dates'
import { filterExpenses, sortExpenses, sumMinor, type SortOrder } from '../lib/reports'
import { DEFAULT_PAYMENT_MODES } from '../lib/types'

const PAGE = 100
const NONE = '-'
const SORTS: [SortOrder, string][] = [
  ['date-desc', 'Newest first'],
  ['date-asc', 'Oldest first'],
  ['amount-desc', 'Highest amount'],
  ['amount-asc', 'Lowest amount'],
]

export function HistoryScreen() {
  const today = useToday()
  const toast = useToast()
  const { settings, topics, topicsById, money } = useAppData()
  const all = useExpenses()

  // Filters live in the address, so they survive opening an expense and coming back.
  const [params, setParams] = useSearchParams()
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const topicId = params.get('topic') ?? ''
  const mode = params.get('mode') ?? ''
  const sort = SORTS.find(([s]) => s === params.get('sort'))?.[0] ?? 'date-desc'
  const query = params.get('q') ?? ''
  const [text, setText] = useState(query)
  const activeFilters = [from, to, topicId, mode].filter(Boolean).length
  const [open, setOpen] = useState(activeFilters > 0)
  const [limit, setLimit] = useState(PAGE)

  const setParam = (key: string, value: string) => {
    setLimit(PAGE)
    setParams(
      (p) => {
        if (value) p.set(key, value)
        else p.delete(key)
        return p
      },
      { replace: true },
    )
  }
  useEffect(() => {
    if (text === query) return
    // Safari limits how often the address may change, so wait for a pause in typing.
    const timer = setTimeout(
      () =>
        setParams(
          (p) => {
            if (text) p.set('q', text)
            else p.delete('q')
            return p
          },
          { replace: true },
        ),
      400,
    )
    return () => clearTimeout(timer)
  }, [text, query, setParams])

  const rows = useMemo(
    () =>
      all &&
      sortExpenses(
        filterExpenses(all, topicsById, {
          text,
          from: from || undefined,
          to: to || undefined,
          topicId: topicId || undefined,
          paymentMode: mode ? (mode === NONE ? '' : mode) : undefined,
        }),
        sort,
      ),
    [all, topicsById, text, from, to, topicId, mode, sort],
  )
  const modes = useMemo(
    () => [
      ...new Set([
        ...DEFAULT_PAYMENT_MODES,
        ...settings.customPaymentModes,
        ...(all ?? []).flatMap((e) => e.paymentMode ?? []),
      ]),
    ],
    [all, settings.customPaymentModes],
  )

  const clearAll = () => {
    setText('')
    setLimit(PAGE)
    setParams({}, { replace: true })
  }

  if (!all || !rows) return <Loading className="h-96" />
  if (all.length === 0) {
    return (
      <>
        <PageHeader title="History" />
        <EmptyState
          title="No expenses yet"
          action={
            <Link to="/add" className="btn-gold">
              <Plus size={20} aria-hidden /> Add expense
            </Link>
          }
        >
          Every expense you save is listed here, where you can search, filter and edit it.
        </EmptyState>
      </>
    )
  }

  const shown = rows.slice(0, limit)
  const byDate = sort.startsWith('date')
  const days = new Map<string, typeof shown>()
  for (const e of shown) days.set(e.expenseDate, [...(days.get(e.expenseDate) ?? []), e])

  return (
    <>
      <PageHeader
        title="History"
        action={
          <button
            type="button"
            className="icon-btn"
            aria-label="Export these expenses as CSV"
            disabled={rows.length === 0}
            onClick={async () => {
              try {
                if (await exportCsv(rows, topicsById, settings.currency)) {
                  toast({ text: `CSV file with ${plural(rows.length, 'expense')} created` })
                }
              } catch (e) {
                toast({ text: errorText(e, 'The CSV file was not created. Try again.') })
              }
            }}
          >
            <Download size={22} />
          </button>
        }
      />
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search size={19} className="absolute top-3.5 left-3.5 text-muted" aria-hidden />
          <input
            type="search"
            className="field pl-11"
            placeholder="Search notes or topics"
            aria-label="Search notes or topics"
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setLimit(PAGE)
            }}
          />
        </div>
        <button
          type="button"
          className="btn border border-line bg-surface px-3.5"
          aria-expanded={open}
          aria-controls="filters"
          onClick={() => setOpen(!open)}
        >
          <SlidersHorizontal size={19} aria-hidden />
          Filters{activeFilters > 0 && ` (${activeFilters})`}
        </button>
      </div>

      {open && (
        <div id="filters" className="card mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <label className="min-w-0">
            <span className="label">From</span>
            <input type="date" className="field px-2.5" value={from} max={to || undefined} onChange={(e) => setParam('from', e.target.value)} />
          </label>
          <label className="min-w-0">
            <span className="label">To</span>
            <input type="date" className="field px-2.5" value={to} min={from || undefined} onChange={(e) => setParam('to', e.target.value)} />
          </label>
          <label className="min-w-0">
            <span className="label">Topic</span>
            <select className="field" value={topicId} onChange={(e) => setParam('topic', e.target.value)}>
              <option value="">All topics</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.isArchived ? ' (archived)' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0">
            <span className="label">Payment mode</span>
            <select className="field" value={mode} onChange={(e) => setParam('mode', e.target.value)}>
              <option value="">All modes</option>
              {modes.map((m) => (
                <option key={m}>{m}</option>
              ))}
              <option value={NONE}>Not set</option>
            </select>
          </label>
          {from && to && from > to && (
            <div className="col-span-full">
              <ErrorNote>The “From” date is after the “To” date, so nothing can match.</ErrorNote>
            </div>
          )}
        </div>
      )}

      <div className="mt-3 mb-3 flex items-center justify-between gap-3">
        <p data-testid="history-summary" className="min-w-0 text-[15px] text-muted">
          {plural(rows.length, 'expense')} · <span className="money font-semibold text-ink">{money(sumMinor(rows))}</span>
        </p>
        <select
          aria-label="Sort by"
          className="field min-h-11 w-auto shrink-0 py-1"
          value={sort}
          onChange={(e) => setParam('sort', e.target.value === 'date-desc' ? '' : e.target.value)}
        >
          {SORTS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="No matching expenses"
          action={
            <button type="button" className="btn-primary" onClick={clearAll}>
              Clear search and filters
            </button>
          }
        >
          Try a different word, a wider date range or fewer filters.
        </EmptyState>
      ) : byDate ? (
        <div className="space-y-3">
          {[...days].map(([date, items]) => (
            <section key={date} className="card py-3">
              <h2 className="flex justify-between gap-3 pb-1 text-sm font-semibold text-muted">
                {formatRelativeDay(date, today)}
                <span className="money">{money(sumMinor(items))}</span>
              </h2>
              <ul>
                {items.map((e) => (
                  <ExpenseRow key={e.id} expense={e} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <ul className="card py-3">
          {shown.map((e) => (
            <ExpenseRow key={e.id} expense={e} date={formatDate(e.expenseDate)} />
          ))}
        </ul>
      )}
      {rows.length > limit && (
        <button type="button" className="btn-quiet mt-4 w-full" onClick={() => setLimit(limit + PAGE)}>
          Show more ({(rows.length - limit).toLocaleString('en-IN')} left)
        </button>
      )}
    </>
  )
}
