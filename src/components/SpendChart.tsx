import { lazy, Suspense } from 'react'
import { useAppData } from '../hooks/data'
import type { Bucket } from '../lib/reports'
import { Loading } from './ui'

const BarChartView = lazy(() => import('./BarChartView'))

/** Bars of spending over time, with the same figures available as a table. */
export function SpendChart(props: { buckets: Bucket[]; label: string; highlight?: string }) {
  const { settings, money } = useAppData()
  const rows = props.buckets.filter((b) => b.count > 0)
  return (
    <figure>
      <div role="img" aria-label={`${props.label}. The same figures are in the table below.`}>
        <Suspense fallback={<Loading className="h-50" />}>
          <BarChartView buckets={props.buckets} currency={settings.currency} highlight={props.highlight} />
        </Suspense>
      </div>
      <details className="mt-2 text-sm">
        <summary className="inline-flex min-h-11 items-center font-semibold text-accent">Show figures</summary>
        <table className="w-full">
          <caption className="sr-only">{props.label}</caption>
          <thead className="sr-only">
            <tr>
              <th>Period</th>
              <th>Expenses</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.from} className="border-t border-line">
                <td className="py-2">{b.title}</td>
                <td className="py-2 text-right text-muted">{b.count}</td>
                <td className="money py-2 pl-3 text-right font-semibold">{money(b.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
