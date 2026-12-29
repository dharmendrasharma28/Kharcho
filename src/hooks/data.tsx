import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { repo } from '../db/repo'
import type { DateRange } from '../lib/dates'
import { formatAmount, formatMinor } from '../lib/money'
import type { Expense, Settings, Topic } from '../lib/types'

interface AppData {
  settings: Settings
  topics: Topic[]
  topicsById: Map<string, Topic>
  /** Formats a total held in paise. */
  money: (minor: number) => string
  /** Formats an expense amount. */
  amount: (value: number) => string
}
const Context = createContext<AppData | null>(null)

export function DataProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const settings = useLiveQuery(() => repo.getSettings())
  const topics = useLiveQuery(() => repo.listTopics())
  const value = useMemo<AppData | null>(
    () =>
      settings && topics
        ? {
            settings,
            topics,
            topicsById: new Map(topics.map((t) => [t.id, t])),
            money: (minor) => formatMinor(minor, settings.currency),
            amount: (v) => formatAmount(v, settings.currency),
          }
        : null,
    [settings, topics],
  )
  return value ? <Context value={value}>{children}</Context> : fallback
}

export function useAppData(): AppData {
  const data = useContext(Context)
  if (!data) throw new Error('useAppData must be used inside DataProvider')
  return data
}

/** Live expenses for a range, or all of them. Undefined while loading, never rows from another range. */
export function useExpenses(range?: DateRange): Expense[] | undefined {
  const from = range?.from
  const to = range?.to
  const result = useLiveQuery(
    async () => ({ from, to, rows: await repo.listExpenses(from && to ? { from, to } : undefined) }),
    [from, to],
  )
  return result && result.from === from && result.to === to ? result.rows : undefined
}
