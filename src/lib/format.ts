import Decimal from 'decimal.js'
import { format, formatDistanceToNowStrict, parseISO, isValid } from 'date-fns'
import { CURRENCY_INFO } from './constants'

type Num = string | number | null | undefined

export function toDecimal(v: Num): Decimal | null {
  if (v === null || v === undefined || v === '') return null
  try {
    const d = new Decimal(v)
    return d.isFinite() ? d : null
  } catch {
    return null
  }
}

const nfCache = new Map<string, Intl.NumberFormat>()
function nf(min: number, max: number) {
  const k = `${min}-${max}`
  let f = nfCache.get(k)
  if (!f) {
    f = new Intl.NumberFormat('en-US', { minimumFractionDigits: min, maximumFractionDigits: max })
    nfCache.set(k, f)
  }
  return f
}

/** 1,234,567 — rounding half-up to `decimals` via Decimal, then grouped. */
export function formatNumber(v: Num, decimals = 0): string {
  const d = toDecimal(v)
  if (!d) return '—'
  const fixed = d.toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toNumber()
  return nf(decimals, decimals).format(fixed)
}

/** "TZS 1,234,567" / "¥508,480" */
export function formatMoney(
  v: Num,
  currency = 'TZS',
  opts: { decimals?: number; code?: boolean; signed?: boolean } = {},
): string {
  const d = toDecimal(v)
  if (!d) return '—'
  const info = CURRENCY_INFO[currency] ?? { symbol: currency, decimals: 2 }
  const decimals = opts.decimals ?? info.decimals
  const abs = formatNumber(d.abs().toString(), decimals)
  const sign = d.isNegative() && !d.isZero() ? '−' : opts.signed && d.gt(0) ? '+' : ''
  const useCode = opts.code ?? (currency === 'TZS' || currency === 'PKR')
  return useCode ? `${sign}${currency} ${abs}` : `${sign}${info.symbol}${abs}`
}

/** Compact for KPI cards: TZS 12.4M */
export function formatCompact(v: Num, currency?: string): string {
  const d = toDecimal(v)
  if (!d) return '—'
  const n = d.toNumber()
  const abs = Math.abs(n)
  const sign = n < 0 ? '−' : ''
  let s: string
  if (abs >= 1e9) s = `${(abs / 1e9).toFixed(abs >= 1e10 ? 1 : 2)}B`
  else if (abs >= 1e6) s = `${(abs / 1e6).toFixed(abs >= 1e7 ? 1 : 2)}M`
  else if (abs >= 1e4) s = `${(abs / 1e3).toFixed(1)}K`
  else s = nf(0, currency === 'USD' ? 2 : 0).format(abs)
  return currency ? `${sign}${currency === 'JPY' ? '¥' : currency + ' '}${s}` : `${sign}${s}`
}

export function formatPct(v: Num, decimals = 1): string {
  const d = toDecimal(v)
  if (!d) return 'N/A'
  return `${formatNumber(d.toString(), decimals)}%`
}

export function formatRate(v: Num): string {
  const d = toDecimal(v)
  if (!d) return '—'
  return d.toDecimalPlaces(8).toString()
}

function toDate(v: string | Date | null | undefined): Date | null {
  if (!v) return null
  const d = typeof v === 'string' ? parseISO(v) : v
  return isValid(d) ? d : null
}

export function formatDate(v: string | Date | null | undefined, pattern = 'd MMM yyyy'): string {
  const d = toDate(v)
  return d ? format(d, pattern) : '—'
}

export function formatDateTime(v: string | Date | null | undefined): string {
  return formatDate(v, 'd MMM yyyy, HH:mm')
}

export function timeAgo(v: string | Date | null | undefined): string {
  const d = toDate(v)
  return d ? `${formatDistanceToNowStrict(d)} ago` : '—'
}

export function todayISO(): string {
  return format(new Date(), 'yyyy-MM-dd')
}

/** amount × rate (or amount for TZS) using exact decimal math — for live previews. */
export function convertToTzs(amount: Num, currency: string, rate: Num): Decimal | null {
  const a = toDecimal(amount)
  if (!a) return null
  if (currency === 'TZS') return a
  const r = toDecimal(rate)
  if (!r || r.lte(0)) return null
  return a.mul(r)
}

export function sumDecimal(values: Num[]): string {
  return values.reduce<Decimal>((acc, v) => acc.add(toDecimal(v) ?? 0), new Decimal(0)).toString()
}
