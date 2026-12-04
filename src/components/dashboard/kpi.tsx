import Link from 'next/link'
import { ArrowUpRight, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { InfoTip } from '@/components/common'

export function KpiCard({
  label,
  value,
  sub,
  info,
  icon: Icon,
  tone,
  href,
  emphasis,
  className,
}: {
  label: string
  value: React.ReactNode
  sub?: React.ReactNode
  info?: React.ReactNode
  icon?: LucideIcon
  tone?: 'pos' | 'neg' | 'warn' | 'brand'
  href?: string
  emphasis?: boolean
  className?: string
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="line-clamp-2 text-xs font-medium text-muted-foreground" title={label}>
            {label}
          </span>
          {info && <InfoTip>{info}</InfoTip>}
        </div>
        {Icon && (
          <span
            className={cn(
              'grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground',
              tone === 'brand' && 'bg-brand-soft text-brand-foreground dark:text-brand',
              tone === 'pos' && 'bg-positive-soft text-positive',
              tone === 'neg' && 'bg-negative-soft text-negative',
              tone === 'warn' && 'bg-warning-soft text-warning',
            )}
          >
            <Icon className="size-3.5" />
          </span>
        )}
        {href && !Icon && <ArrowUpRight className="size-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />}
      </div>
      <div
        className={cn(
          'num mt-1.5 truncate text-[1.35rem] leading-tight font-semibold tracking-tight',
          emphasis && 'text-2xl',
          tone === 'pos' && 'text-positive',
          tone === 'neg' && 'text-negative',
        )}
      >
        {value}
      </div>
      {sub && <div className="num mt-1 line-clamp-2 text-xs text-muted-foreground">{sub}</div>}
    </>
  )
  const cls = cn(
    'group relative block min-w-0 rounded-xl border bg-card p-4 shadow-xs transition-all',
    href &&
      'outline-none hover:-translate-y-px hover:border-foreground/15 hover:shadow-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
    className,
  )
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

export function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-sm font-semibold tracking-tight">{children}</h2>
      {aside}
    </div>
  )
}

export function Panel({
  title,
  description,
  aside,
  children,
  className,
  bodyClassName,
}: {
  title?: React.ReactNode
  description?: React.ReactNode
  aside?: React.ReactNode
  children: React.ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={cn('min-w-0 rounded-xl border bg-card shadow-xs', className)}>
      {(title || aside) && (
        <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
          <div className="min-w-0">
            {title && <h3 className="text-sm font-semibold tracking-tight">{title}</h3>}
            {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
          </div>
          {aside}
        </div>
      )}
      <div className={cn('p-4', bodyClassName)}>{children}</div>
    </section>
  )
}
