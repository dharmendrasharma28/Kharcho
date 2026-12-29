import { ChevronLeft, ChevronRight, Download } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Breakdown } from '../components/Breakdown'
import { TopicIcon, topicColor } from '../components/icons'
import { SpendChart } from '../components/SpendChart'
import { useToast } from '../components/toast'
import { EmptyState, ErrorNote, errorText, Loading, PageHeader, plural, Segmented } from '../components/ui'
import { useToday } from '../hooks/browser'
import { useAppData, useExpenses } from '../hooks/data'
import { formatPeriod, isValidISODate, periodRange, shiftPeriod, type DateRange, type PeriodKind } from '../lib/dates'
import { exportCsv } from '../lib/exports'
import {
  bucketize, byPaymentMode, byTopic, COMPARE_COUNT, comparisonRange, granularityFor, sortExpenses, summarize, within,
} from '../lib/reports'

type Tab = PeriodKind | 'custom'
const TABS = [
  ['day', 'Day'],
  ['week', 'Week'],
  ['month', 'Month'],
  ['year', 'Year'],
  ['custom', 'Custom'],
] as const
const NOUN: Record<PeriodKind, string> = { day: 'day', week: 'week', month: 'month', year: 'year' }

export function ReportsScreen() {
  const today = useToday()
  const navigate = useNavigate()
  const toast = useToast()
  const { settings, topicsById, money } = useAppData()
  const ws = settings.weekStartsOn

  const [params, setParams] = useSearchParams()
  const tab: Tab = TABS.find(([t]) => t === params.get('view'))?.[0] ?? 'month'
  const dateParam = (key: string, fallback: string) => {
    const v = params.get(key) ?? ''
    return isValidISODate(v) ? v : fallback
  }
  const anchor = dateParam('on', today)
  const customFrom = dateParam('from', periodRange('month', today, ws).from)
  const customTo = dateParam('to', today)
  const update = (patch: Record<string, string>) =>
    setParams(
      (p) => {
        for (const [k, v] of Object.entries(patch)) p.set(k, v)
        return p
      },
      { replace: true },
    )

  const kind = tab === 'custom' ? null : tab
  const range: DateRange = kind ? periodRange(kind, anchor, ws) : { from: customFrom, to: customTo }
  const invalid = range.from > range.to
  const compareRange = kind ? comparisonRange(kind, anchor, ws) : null
  const loaded = useExpenses(compareRange ?? (invalid ? { from: range.to, to: range.to } : range))

  const rows = loaded && !invalid ? within(loaded, range) : []
  const summary = summarize(rows)
  const isCurrent = !!kind && today >= range.from && today <= range.to
  const label = kind ? formatPeriod(kind, range) : formatPeriod('week', range)

  const compare = loaded && kind && compareRange ? bucketize(loaded, compareRange, kind, ws) : []
  const previous = compare.at(-2)
  const hasComparison = compare.filter((b) => b.count > 0).length >= 2

  const openHistory = (extra: Record<string, string>) =>
    navigate(`/history?${new URLSearchParams({ from: range.from, to: range.to, ...extra })}`)

  return (
    <>
      <PageHeader
        title="Reports"
        action={
          <button
            type="button"
            className="icon-btn"
            aria-label="Export this report as CSV"
            disabled={rows.length === 0}
            onClick={async () => {
              try {
                const name = range.from === range.to ? range.from : `${range.from}-to-${range.to}`
                if (await exportCsv(sortExpenses(rows, 'date-asc'), topicsById, settings.currency, name)) {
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
      <Segmented label="Report period" value={tab} options={TABS} onChange={(view) => update({ view })} />

      {kind ? (
        <div className="my-3 flex items-center justify-between">
          <button type="button" className="icon-btn" aria-label={`Previous ${NOUN[kind]}`} onClick={() => update({ on: shiftPeriod(kind, anchor, -1) })}>
            <ChevronLeft size={24} />
          </button>
          <div className="text-center">
            <h2 aria-live="polite" className="text-lg font-bold">
              {label}
            </h2>
            {!isCurrent && (
              <button type="button" className="min-h-8 px-2 text-sm font-semibold text-accent" onClick={() => update({ on: today })}>
                Go to {kind === 'day' ? 'today' : `this ${NOUN[kind]}`}
              </button>
            )}
          </div>
          <button type="button" className="icon-btn" aria-label={`Next ${NOUN[kind]}`} onClick={() => update({ on: shiftPeriod(kind, anchor, 1) })}>
            <ChevronRight size={24} />
          </button>
        </div>
      ) : (
        <div className="my-4 grid max-w-md grid-cols-2 gap-3">
          <label className="min-w-0">
            <span className="label">From</span>
            <input type="date" className="field px-2.5" value={customFrom} onChange={(e) => update({ from: e.target.value })} />
          </label>
          <label className="min-w-0">
            <span className="label">To</span>
            <input type="date" className="field px-2.5" value={customTo} onChange={(e) => update({ to: e.target.value })} />
          </label>
          {invalid && (
            <div className="col-span-2">
              <ErrorNote>Choose a “From” date that is on or before the “To” date.</ErrorNote>
            </div>
          )}
        </div>
      )}

      {!loaded ? (
        <Loading className="h-96" />
      ) : (
        !invalid && (
          <div className="space-y-4">
            <section aria-label="Summary" className="card">
              <p className="text-muted">Total spent</p>
              <p data-testid="report-total" className="money text-3xl leading-tight font-bold break-all sm:text-4xl">
                {money(summary.total)}
              </p>
              {kind && previous && previous.total > 0 && (
                <p className="mt-1 text-[15px] text-muted">
                  {summary.total === previous.total
                    ? `Same as the previous ${NOUN[kind]}`
                    : `${money(Math.abs(summary.total - previous.total))} ${summary.total > previous.total ? 'more' : 'less'} than the previous ${NOUN[kind]}`}
                </p>
              )}
              <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-line pt-3">
                <div>
                  <dt className="text-sm text-muted">Expenses</dt>
                  <dd data-testid="report-count" className="money text-lg font-semibold">
                    {summary.count.toLocaleString('en-IN')}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-muted">Average expense</dt>
                  <dd data-testid="report-average" className="money text-lg font-semibold break-all">
                    {money(summary.average)}
                  </dd>
                </div>
              </dl>
            </section>

            {rows.length === 0 ? (
              <EmptyState title="No expenses in this period">
                Choose another period, or add an expense dated within it.
              </EmptyState>
            ) : (
              <div className="grid items-start gap-4 lg:grid-cols-2">
                {range.from !== range.to && (
                  <section className="card min-w-0 lg:col-span-2">
                    <h2 className="mb-3 text-lg font-bold">Spending over time</h2>
                    <SpendChart
                      buckets={bucketize(rows, range, granularityFor(range), ws)}
                      label={`Spending over time, ${label}`}
                    />
                  </section>
                )}
                <section className="card min-w-0">
                  <h2 className="mb-2 text-lg font-bold">By topic</h2>
                  <Breakdown
                    groups={byTopic(rows)}
                    onSelect={(topic) => openHistory({ topic })}
                    describe={(id) => {
                      const t = topicsById.get(id)
                      return {
                        name: t ? `${t.name}${t.isArchived ? ' (archived)' : ''}` : 'Unknown topic',
                        color: topicColor(t?.color),
                        icon: <TopicIcon topic={t} />,
                      }
                    }}
                  />
                </section>
                <section className="card min-w-0">
                  <h2 className="mb-2 text-lg font-bold">By payment mode</h2>
                  <Breakdown
                    groups={byPaymentMode(rows)}
                    onSelect={(mode) => openHistory({ mode: mode || '-' })}
                    describe={(mode) => ({ name: mode || 'Not set', color: 'var(--accent)' })}
                  />
                </section>
              </div>
            )}

            {kind && (
              <section className="card min-w-0">
                <h2 className="mb-3 text-lg font-bold">
                  Last {COMPARE_COUNT[kind]} {NOUN[kind]}s
                </h2>
                {hasComparison ? (
                  <SpendChart
                    buckets={compare}
                    highlight={range.from}
                    label={`Spending in the last ${COMPARE_COUNT[kind]} ${NOUN[kind]}s`}
                  />
                ) : (
                  <p className="text-muted">
                    A comparison appears here once you have expenses in at least two {NOUN[kind]}s.
                  </p>
                )}
              </section>
            )}
          </div>
        )
      )}
    </>
  )
}
