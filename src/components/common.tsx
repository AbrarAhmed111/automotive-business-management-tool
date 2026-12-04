import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatMoney, toDecimal } from '@/lib/format'
import { PAYMENT_STATUS_LABEL } from '@/lib/constants'

// ---------------------------------------------------------------------------
export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
  className,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
  eyebrow?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3', className)}>
      <div className="min-w-[min(100%,24rem)] flex-1 basis-0 space-y-1">
        {eyebrow && <div className="text-xs text-muted-foreground">{eyebrow}</div>}
        <h1 className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">{title}</h1>
        {description && <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="no-print flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

// ---------------------------------------------------------------------------
const STATUS_TONES: Record<string, string> = {
  slate: 'bg-slate-500/10 text-slate-700 ring-slate-500/20 dark:text-slate-300',
  sky: 'bg-sky-500/10 text-sky-700 ring-sky-500/25 dark:text-sky-300',
  indigo: 'bg-indigo-500/10 text-indigo-700 ring-indigo-500/25 dark:text-indigo-300',
  violet: 'bg-violet-500/10 text-violet-700 ring-violet-500/25 dark:text-violet-300',
  emerald: 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300',
  amber: 'bg-amber-500/12 text-amber-800 ring-amber-500/30 dark:text-amber-300',
  rose: 'bg-rose-500/10 text-rose-700 ring-rose-500/25 dark:text-rose-300',
  zinc: 'bg-zinc-500/12 text-zinc-700 ring-zinc-500/25 dark:text-zinc-300',
  stone: 'bg-stone-500/10 text-stone-600 ring-stone-500/20 dark:text-stone-400',
  teal: 'bg-teal-500/10 text-teal-700 ring-teal-500/25 dark:text-teal-300',
  orange: 'bg-orange-500/10 text-orange-700 ring-orange-500/25 dark:text-orange-300',
}
const STATUS_DOTS: Record<string, string> = {
  slate: 'bg-slate-500',
  sky: 'bg-sky-500',
  indigo: 'bg-indigo-500',
  violet: 'bg-violet-500',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  zinc: 'bg-zinc-500',
  stone: 'bg-stone-400',
  teal: 'bg-teal-500',
  orange: 'bg-orange-500',
}

export function Pill({
  children,
  color = 'slate',
  dot,
  className,
}: {
  children: React.ReactNode
  color?: string
  dot?: boolean
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center gap-1.5 rounded-full px-2 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset',
        STATUS_TONES[color] ?? STATUS_TONES.slate,
        className,
      )}
    >
      {dot && <span className={cn('size-1.5 rounded-full', STATUS_DOTS[color] ?? STATUS_DOTS.slate)} />}
      {children}
    </span>
  )
}

export function StatusBadge({ status, color }: { status: string; color?: string | null }) {
  return (
    <Pill color={color ?? 'slate'} dot>
      {status}
    </Pill>
  )
}

export function PaymentBadge({ status }: { status: string }) {
  const color = status === 'paid' ? 'emerald' : status === 'partial' ? 'amber' : status === 'none' ? 'stone' : 'rose'
  return <Pill color={color}>{PAYMENT_STATUS_LABEL[status] ?? status}</Pill>
}

export function SaleStatusBadge({ status }: { status: string }) {
  const color = status === 'completed' ? 'emerald' : status === 'reserved' ? 'amber' : 'stone'
  return (
    <Pill color={color} dot>
      {status[0].toUpperCase() + status.slice(1)}
    </Pill>
  )
}

export function DirectionBadge({ direction }: { direction: string }) {
  return direction === 'in' ? <Pill color="emerald">Money in</Pill> : <Pill color="rose">Money out</Pill>
}

/** Muted placeholder for an empty value. */
export function Blank() {
  return (
    <span className="text-muted-foreground/60" aria-label="None">
      —
    </span>
  )
}

// ---------------------------------------------------------------------------
export function Money({
  value,
  currency = 'TZS',
  tone,
  className,
  muted,
}: {
  value: string | number | null | undefined
  currency?: string
  /** 'auto' colours negatives red and positives green. */
  tone?: 'auto' | 'pos' | 'neg'
  className?: string
  muted?: boolean
}) {
  const d = toDecimal(value)
  const auto = tone === 'auto' && d ? (d.isNegative() && !d.isZero() ? 'neg' : d.gt(0) ? 'pos' : undefined) : tone
  return (
    <span
      className={cn(
        'num whitespace-nowrap',
        auto === 'pos' && 'text-positive',
        auto === 'neg' && 'text-negative',
        muted && 'text-muted-foreground',
        className,
      )}
    >
      {formatMoney(value, currency)}
    </span>
  )
}

/** Original amount with TZS equivalent beneath. */
export function MoneyPair({
  amount,
  currency,
  tzs,
  rate,
}: {
  amount: string | null
  currency: string
  tzs: string | null
  rate?: string | null
}) {
  if (currency === 'TZS') return <Money value={amount} />
  return (
    <span className="inline-flex flex-col items-end leading-tight whitespace-nowrap">
      <span className="num">{formatMoney(amount, currency)}</span>
      <span className="num text-[11px] text-muted-foreground">
        {tzs ? formatMoney(tzs, 'TZS') : <span className="text-negative">rate missing</span>}
        {rate && tzs ? ` @ ${toDecimal(rate)?.toString()}` : ''}
      </span>
    </span>
  )
}

// ---------------------------------------------------------------------------
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon | React.ReactNode
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center gap-3 px-6 py-14 text-center', className)}>
      {Icon ? (
        <span className="grid size-11 place-items-center rounded-xl bg-muted text-muted-foreground ring-1 ring-border [&_svg]:size-5">
          {typeof Icon === 'function' || (typeof Icon === 'object' && Icon !== null && 'render' in Icon) ? (
            (() => {
              const C = Icon as LucideIcon
              return <C className="size-5" />
            })()
          ) : (
            (Icon as React.ReactNode)
          )}
        </span>
      ) : null}
      <div className="space-y-1">
        <p className="text-sm font-medium">{title}</p>
        {description && <p className="mx-auto max-w-sm text-xs text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  )
}

export {
  InfoTip,
  useAction,
  ConfirmDialog,
  RowActions,
  useConfirm,
  type RowAction,
} from './common-client'

export { formatMoney }
