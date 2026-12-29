import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Bucket } from '../lib/reports'
import { axisTicks, formatCompact, formatMinor } from '../lib/money'

interface Props {
  buckets: Bucket[]
  currency: string
  /** Start date of the bucket to emphasise. The others are dimmed. */
  highlight?: string
}

export default function BarChartView({ buckets, currency, highlight }: Props) {
  const ticks = axisTicks(Math.max(...buckets.map((b) => b.total)))
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={buckets} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} barCategoryGap={2}>
        <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
        <XAxis
          dataKey="from"
          tickFormatter={(from: string) => buckets.find((b) => b.from === from)?.label ?? ''}
          tickLine={false}
          axisLine={{ stroke: 'var(--line)' }}
          tick={{ fill: 'var(--muted)', fontSize: 13 }}
          interval="preserveStartEnd"
          minTickGap={14}
        />
        <YAxis
          width={44}
          tickLine={false}
          axisLine={false}
          tick={{ fill: 'var(--muted)', fontSize: 13 }}
          tickFormatter={(v: number) => formatCompact(v, currency)}
          ticks={ticks}
          domain={[0, ticks.at(-1)!]}
        />
        <Tooltip
          cursor={{ fill: 'var(--sunken)' }}
          isAnimationActive={false}
          content={({ active, payload }) => {
            const b = payload?.[0]?.payload as Bucket | undefined
            if (!active || !b) return null
            return (
              <div className="rounded-lg bg-ink px-3 py-2 text-sm text-bg shadow-lg">
                <div className="money text-base font-bold">{formatMinor(b.total, currency)}</div>
                <div>{b.title}</div>
              </div>
            )
          }}
        />
        <Bar dataKey="total" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false}>
          {buckets.map((b) => (
            <Cell key={b.from} fill="var(--accent)" fillOpacity={!highlight || b.from === highlight ? 1 : 0.4} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
