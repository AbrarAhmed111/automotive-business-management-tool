import { endOfMonth, endOfYear, format, startOfMonth, startOfYear, subDays, subMonths } from 'date-fns'

export const RANGE_PRESETS = [
  { value: 'all', label: 'All time' },
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: 'year', label: 'This year' },
  { value: 'custom', label: 'Custom range' },
] as const

export type RangeParams = { range?: string; from?: string; to?: string }

const iso = (d: Date) => format(d, 'yyyy-MM-dd')
const valid = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)

export function resolveRange(p: RangeParams, now = new Date()) {
  const preset = p.range ?? 'all'
  switch (preset) {
    case 'today':
      return { preset, from: iso(now), to: iso(now), label: 'Today' }
    case '7d':
      return { preset, from: iso(subDays(now, 6)), to: iso(now), label: 'Last 7 days' }
    case '30d':
      return { preset, from: iso(subDays(now, 29)), to: iso(now), label: 'Last 30 days' }
    case 'month':
      return { preset, from: iso(startOfMonth(now)), to: iso(endOfMonth(now)), label: format(now, 'MMMM yyyy') }
    case 'last-month': {
      const d = subMonths(now, 1)
      return { preset, from: iso(startOfMonth(d)), to: iso(endOfMonth(d)), label: format(d, 'MMMM yyyy') }
    }
    case 'year':
      return { preset, from: iso(startOfYear(now)), to: iso(endOfYear(now)), label: format(now, 'yyyy') }
    case 'custom': {
      const from = valid(p.from)
      const to = valid(p.to)
      return { preset, from, to, label: `${from ?? '…'} → ${to ?? '…'}` }
    }
    default:
      return { preset: 'all', from: null, to: null, label: 'All time' }
  }
}
