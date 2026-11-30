'use client'

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from 'recharts'
import { format, parseISO } from 'date-fns'
import { formatCompact, formatMoney } from '@/lib/format'
import { EmptyState } from '@/components/common'
import { BarChart3 } from 'lucide-react'

const C = (i: number) => `var(--chart-${(i % 7) + 1})`
const axis = { fontSize: 11, fill: 'var(--muted-foreground)' }
const grid = 'var(--border)'

function TooltipBox({
  active,
  payload,
  label,
  currency = 'TZS',
  labelFormat,
}: {
  active?: boolean
  payload?: { name?: string; value?: number; color?: string; payload?: Record<string, unknown> }[]
  label?: string
  currency?: string
  labelFormat?: (l: string) => string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      {label !== undefined && <div className="mb-1 font-medium">{labelFormat ? labelFormat(label) : label}</div>}
      <div className="space-y-0.5">
        {payload.map((p, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="size-2 rounded-sm" style={{ background: p.color }} />
            <span className="text-muted-foreground">{p.name}</span>
            <span className="num ml-auto pl-3 font-medium">{formatMoney(p.value, currency)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

const noData = <EmptyState icon={BarChart3} title="No data yet" description="This chart fills in as you record transactions." className="py-10" />

export function CostBreakdownChart({ data }: { data: { name: string; amount: string }[] }) {
  const rows = data.map(d => ({ name: d.name, amount: Number(d.amount) })).filter(d => d.amount > 0)
  if (!rows.length) return noData
  const total = rows.reduce((a, b) => a + b.amount, 0)
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[180px_1fr]">
      <div className="relative mx-auto h-[180px] w-[180px]">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={rows} dataKey="amount" nameKey="name" innerRadius={58} outerRadius={86} paddingAngle={1.5} stroke="none" isAnimationActive={false}>
              {rows.map((_, i) => (
                <Cell key={i} fill={C(i)} />
              ))}
            </Pie>
            <Tooltip content={<TooltipBox />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="text-[10px] text-muted-foreground">Landed cost</div>
            <div className="num text-sm font-semibold">{formatCompact(total, 'TZS')}</div>
          </div>
        </div>
      </div>
      <ul className="space-y-1.5 text-xs">
        {rows
          .map((r, i) => ({ ...r, i }))
          .sort((a, b) => b.amount - a.amount)
          .map(r => (
            <li key={r.name} className="flex items-center gap-2">
              <span className="size-2.5 shrink-0 rounded-sm" style={{ background: C(r.i) }} />
              <span className="truncate">{r.name}</span>
              <span className="num ml-auto text-muted-foreground">{((r.amount / total) * 100).toFixed(1)}%</span>
              <span className="num w-24 text-right font-medium">{formatCompact(r.amount, 'TZS')}</span>
            </li>
          ))}
      </ul>
    </div>
  )
}

export function MonthlyChart({
  data,
}: {
  data: { month: string; sales: string; cost_sold: string; profit: string; vehicle_costs: string; general: string }[]
}) {
  const rows = data.map(d => ({
    month: d.month,
    Sales: Number(d.sales),
    'Vehicle costs': Number(d.vehicle_costs),
    'General expenses': Number(d.general),
    Profit: Number(d.profit),
  }))
  if (!rows.some(r => r.Sales || r['Vehicle costs'] || r['General expenses'])) return noData
  const lf = (m: string) => format(parseISO(`${m}-01`), 'MMM yyyy')
  return (
    <div className="h-[280px]">
      <ResponsiveContainer>
        <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={grid} strokeDasharray="3 3" />
          <XAxis dataKey="month" tickFormatter={m => format(parseISO(`${m}-01`), 'MMM')} tick={axis} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={v => formatCompact(v)} tick={axis} axisLine={false} tickLine={false} width={48} />
          <Tooltip content={<TooltipBox labelFormat={lf} />} cursor={{ fill: 'var(--muted)', opacity: 0.5 }} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
          <Bar dataKey="Sales" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          <Bar dataKey="Vehicle costs" fill="var(--chart-3)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          <Bar dataKey="General expenses" fill="var(--chart-7)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          <Line dataKey="Profit" stroke="var(--positive)" strokeWidth={2} dot={{ r: 2.5 }} type="monotone" isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

export function SalesVsCostChart({ landedSold, sales, profit, stock }: { landedSold: number; sales: number; profit: number; stock: number }) {
  const rows = [
    { name: 'Landed cost of sold', value: landedSold, color: 'var(--chart-3)' },
    { name: 'Total sales', value: sales, color: 'var(--chart-1)' },
    { name: 'Profit / loss', value: profit, color: profit < 0 ? 'var(--negative)' : 'var(--positive)' },
    { name: 'Unsold stock at cost', value: stock, color: 'var(--chart-7)' },
  ]
  if (!rows.some(r => r.value)) return noData
  return (
    <div className="h-[220px]">
      <ResponsiveContainer>
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid horizontal={false} stroke={grid} strokeDasharray="3 3" />
          <XAxis type="number" tickFormatter={v => formatCompact(v)} tick={axis} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="name" tick={axis} axisLine={false} tickLine={false} width={124} />
          <Tooltip content={<TooltipBox />} cursor={{ fill: 'var(--muted)', opacity: 0.5 }} />
          <Bar dataKey="value" name="Amount" radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive={false}>
            {rows.map(r => (
              <Cell key={r.name} fill={r.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function JpyFundingChart({ received, charges, spent, remaining }: { received: number; charges: number; spent: number; remaining: number }) {
  const rows = [
    { name: 'JPY received', value: received, color: 'var(--chart-2)' },
    { name: 'Conversion charges', value: charges, color: 'var(--chart-4)' },
    { name: 'JPY spent', value: spent, color: 'var(--chart-3)' },
    { name: 'Remaining', value: remaining, color: remaining < 0 ? 'var(--negative)' : 'var(--positive)' },
  ]
  if (!rows.some(r => r.value)) return noData
  return (
    <div className="h-[220px]">
      <ResponsiveContainer>
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={grid} strokeDasharray="3 3" />
          <XAxis dataKey="name" tick={axis} axisLine={false} tickLine={false} interval={0} />
          <YAxis tickFormatter={v => formatCompact(v)} tick={axis} axisLine={false} tickLine={false} width={48} />
          <Tooltip content={<TooltipBox currency="JPY" />} cursor={{ fill: 'var(--muted)', opacity: 0.5 }} />
          <Bar dataKey="value" name="JPY" radius={[4, 4, 0, 0]} maxBarSize={44} isAnimationActive={false}>
            {rows.map(r => (
              <Cell key={r.name} fill={r.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

const STATUS_FILL: Record<string, string> = {
  slate: '#64748b',
  sky: '#0ea5e9',
  indigo: '#6366f1',
  violet: '#8b5cf6',
  emerald: '#10b981',
  amber: '#f59e0b',
  rose: '#f43f5e',
  zinc: '#71717a',
  stone: '#a8a29e',
  teal: '#14b8a6',
  orange: '#f97316',
}

export function StatusChart({ data }: { data: { name: string; color: string; count: number }[] }) {
  const rows = data.filter(d => d.name !== 'Archived')
  const total = rows.reduce((a, b) => a + b.count, 0)
  if (!total) return noData
  return (
    <div className="space-y-2.5">
      <div className="flex h-2.5 overflow-hidden rounded-full bg-muted">
        {rows
          .filter(r => r.count)
          .map(r => (
            <div
              key={r.name}
              title={`${r.name}: ${r.count}`}
              style={{ width: `${(r.count / total) * 100}%`, background: STATUS_FILL[r.color] ?? '#64748b' }}
            />
          ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
        {rows.map(r => (
          <li key={r.name} className="flex items-center gap-2">
            <span className="size-2 rounded-full" style={{ background: STATUS_FILL[r.color] ?? '#64748b' }} />
            <span className="truncate text-muted-foreground">{r.name}</span>
            <span className="num ml-auto font-medium">{r.count}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function SimpleBars({ data, currency = 'TZS' }: { data: { name: string; amount: string | number }[]; currency?: string }) {
  const rows = data.map(d => ({ name: d.name, amount: Number(d.amount) })).filter(d => d.amount)
  if (!rows.length) return noData
  const max = Math.max(...rows.map(r => Math.abs(r.amount)))
  return (
    <ul className="space-y-2.5">
      {rows.map((r, i) => (
        <li key={r.name} className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="truncate">{r.name}</span>
            <span className="num font-medium">{formatMoney(r.amount, currency)}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full" style={{ width: `${(Math.abs(r.amount) / max) * 100}%`, background: C(i) }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
