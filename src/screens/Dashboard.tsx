import { useLiveQuery } from 'dexie-react-hooks'
import { ChartColumn, Download, Plus, ShieldCheck, Tags } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ExpenseRow } from '../components/ExpenseRow'
import { SpendChart } from '../components/SpendChart'
import { useToast } from '../components/toast'
import { EmptyState, errorText, Loading, plural, Segmented } from '../components/ui'
import { repo } from '../db/repo'
import { useBackupStatus } from '../hooks/backup'
import { isIOS, useToday } from '../hooks/browser'
import { useAppData, useExpenses } from '../hooks/data'
import { formatMonth, formatPeriod, formatRelativeDay, formatWhen, periodRange } from '../lib/dates'
import { exportBackupFile } from '../lib/exports'
import { bucketize, byTopic, sumMinor, summarize, within } from '../lib/reports'

type DashboardPeriod = 'week' | 'month' | 'year'
const PERIODS = [
  ['week', 'This week'],
  ['month', 'This month'],
  ['year', 'This year'],
] as const

export function Dashboard() {
  const today = useToday()
  const { settings, topics, topicsById, money } = useAppData()
  const [period, setPeriod] = useState<DashboardPeriod>('month')
  const backup = useBackupStatus()
  const toast = useToast()
  const recent = useLiveQuery(() => repo.recentExpenses(5))

  const week = periodRange('week', today, settings.weekStartsOn)
  const month = periodRange('month', today, settings.weekStartsOn)
  const year = periodRange('year', today, settings.weekStartsOn)
  // One query covers all three, because a week can cross into another year.
  const loaded = useExpenses({
    from: week.from < year.from ? week.from : year.from,
    to: week.to > year.to ? week.to : year.to,
  })
  if (!loaded || !recent) return <Loading className="h-96" />
  if (!settings.welcomed && topics.length === 0) return <Navigate to="/welcome" replace />

  const range = { week, month, year }[period]
  const rows = within(loaded, range)
  const { total, count } = summarize(rows)
  const top = byTopic(rows)[0]
  const monthTotal = money(sumMinor(within(loaded, month)))

  const backUp = async () => {
    try {
      if (await exportBackupFile()) toast({ text: isIOS() ? 'Backup file created' : 'Backup file saved in Downloads' })
    } catch (e) {
      toast({ text: errorText(e, 'The backup was not created. Try again.') })
    }
  }

  return (
    <div className="space-y-4">
      {backup.due && isIOS() && (
        <div className="flex items-center gap-3 rounded-2xl bg-gold p-3 pl-4 text-on-gold">
          <p className="min-w-0 flex-1 text-[15px] font-semibold">
            Save a backup file with “Save to Files”, so your expenses survive if the app is removed.
          </p>
          <button type="button" className="btn shrink-0 bg-on-gold text-gold" onClick={backUp}>
            <Download size={20} aria-hidden /> Save
          </button>
        </div>
      )}
      <section aria-label="Spending totals" className="rounded-3xl bg-hero p-5 text-on-hero">
        <h1 className="font-medium text-hero-muted">Spent in {formatMonth(today)}</h1>
        <p
          data-testid="month-total"
          className={`money mt-1 leading-tight font-bold tracking-tight ${monthTotal.length > 13 ? 'text-3xl' : 'text-[2.75rem]'}`}
        >
          {monthTotal}
        </p>
        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-on-hero/20 pt-4">
          <div>
            <dt className="text-hero-muted">Today</dt>
            <dd data-testid="today-total" className="money text-lg font-semibold break-all">
              {money(sumMinor(within(loaded, { from: today, to: today })))}
            </dd>
          </div>
          <div>
            <dt className="text-hero-muted">This week</dt>
            <dd data-testid="week-total" className="money text-lg font-semibold break-all">
              {money(sumMinor(within(loaded, week)))}
            </dd>
          </div>
        </dl>
      </section>

      <div className="grid grid-cols-3 gap-2">
        {(
          [
            ['/add', 'Add expense', Plus],
            ['/reports', 'View reports', ChartColumn],
            ['/topics', 'Manage topics', Tags],
          ] as const
        ).map(([to, label, Icon]) => (
          <Link
            key={to}
            to={to}
            className="flex min-h-18 flex-col items-center justify-center gap-1 rounded-2xl bg-surface px-1 py-3 text-center text-[15px] font-semibold hover:bg-sunken"
          >
            <Icon size={21} className="text-accent" aria-hidden />
            {label}
          </Link>
        ))}
      </div>

      {recent.length === 0 ? (
        <EmptyState
          title="Add your first expense"
          action={
            <Link to="/add" className="btn-gold">
              <Plus size={20} aria-hidden /> Add expense
            </Link>
          }
        >
          Enter an amount, name a topic such as Food or Rent, and your totals and charts appear here.
        </EmptyState>
      ) : (
        <div className="space-y-4">
          <section className="card min-w-0" aria-label="Spending chart">
            <Segmented label="Dashboard period" value={period} options={PERIODS} onChange={setPeriod} />
            <div className="mt-4 mb-3 flex flex-wrap justify-between gap-x-6 gap-y-2">
              <div>
                <p className="text-sm text-muted">{formatPeriod(period, range)}</p>
                <p className="money text-xl font-bold">{money(total)}</p>
                <p className="text-sm text-muted">{plural(count, 'expense')}</p>
              </div>
              {top && (
                <div className="min-w-0">
                  <p className="text-sm text-muted">Most spent on</p>
                  <p className="truncate text-xl font-bold">{topicsById.get(top.key)?.name}</p>
                  <p className="money text-sm text-muted">{money(top.total)}</p>
                </div>
              )}
            </div>
            {count > 0 ? (
              <SpendChart
                buckets={bucketize(rows, range, period === 'year' ? 'month' : 'day', settings.weekStartsOn)}
                label={`Spending for ${formatPeriod(period, range)}`}
              />
            ) : (
              <p className="py-10 text-center text-muted">No expenses in this period.</p>
            )}
          </section>

          <section className="card min-w-0">
            <div className="mb-1 flex items-center justify-between">
              <h2 className="text-lg font-bold">Recent</h2>
              <Link to="/history" className="-mr-2 flex min-h-11 items-center px-2 font-semibold text-accent">
                See all
              </Link>
            </div>
            <ul>
              {recent.map((e) => (
                <ExpenseRow key={e.id} expense={e} date={formatRelativeDay(e.expenseDate, today)} />
              ))}
            </ul>
          </section>
        </div>
      )}

      <p className="flex items-start gap-2 text-sm text-muted">
        <ShieldCheck size={17} className="mt-px shrink-0" aria-hidden />
        <span>
          {backup.unsaved > 0 ? (
            <>
              {plural(backup.unsaved, 'expense')} added or edited since the last backup file.{' '}
              <button type="button" className="font-semibold text-accent underline underline-offset-2" onClick={backUp}>
                Back up now
              </button>
            </>
          ) : backup.last ? (
            `All expenses are in your backup file from ${formatWhen(backup.last)}.`
          ) : (
            'Your expenses are saved on this device.'
          )}
        </span>
      </p>
    </div>
  )
}
