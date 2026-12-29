import type { ReactNode } from 'react'
import { useAppData } from '../hooks/data'
import type { Group } from '../lib/reports'
import { plural } from './ui'

/** Totals per topic or payment mode, each with a bar for its share of the whole. */
export function Breakdown(props: {
  groups: Group[]
  describe: (key: string) => { name: string; color: string; icon?: ReactNode }
  onSelect: (key: string) => void
}) {
  const { money } = useAppData()
  return (
    <ul className="space-y-1">
      {props.groups.map((g) => {
        const { name, color, icon } = props.describe(g.key)
        const percent = g.share * 100
        return (
          <li key={g.key}>
            <button
              type="button"
              onClick={() => props.onSelect(g.key)}
              className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-sunken"
            >
              {icon}
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate font-semibold">{name}</span>
                  <span className="money shrink-0 font-semibold">{money(g.total)}</span>
                </span>
                <span className="mt-1.5 block h-2 rounded-full bg-sunken">
                  <span
                    className="block h-2 min-w-1 rounded-full"
                    style={{ width: `${percent}%`, background: color }}
                  />
                </span>
                <span className="mt-1 flex justify-between text-sm text-muted">
                  <span>{plural(g.count, 'expense')}</span>
                  <span className="money">{percent > 0 && percent < 0.1 ? '<0.1' : percent.toFixed(1)}%</span>
                </span>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
