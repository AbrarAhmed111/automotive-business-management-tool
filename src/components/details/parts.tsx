import { cn } from '@/lib/utils'

/** Label/value grid for record details. */
export function DetailList({
  items,
  cols = 2,
}: {
  items: { label: string; value: React.ReactNode; mono?: boolean; full?: boolean }[]
  cols?: 2 | 3 | 4
}) {
  return (
    <dl
      className={cn(
        'grid gap-x-6 gap-y-4',
        cols === 2 && 'sm:grid-cols-2',
        cols === 3 && 'grid-cols-2 sm:grid-cols-3',
        cols === 4 && 'grid-cols-2 lg:grid-cols-4',
      )}
    >
      {items.map(i => (
        <div key={i.label} className={cn('min-w-0', i.full && 'col-span-full')}>
          <dt className="text-xs text-muted-foreground">{i.label}</dt>
          <dd className={cn('mt-0.5 text-sm break-words', i.mono && 'num')}>
            {i.value === null || i.value === undefined || i.value === '' ? <span className="text-muted-foreground">—</span> : i.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export type SimpleCol<T> = {
  header: string
  cell: (row: T) => React.ReactNode
  align?: 'right'
  className?: string
}

/** Lightweight static table for detail pages (no search/sort needed). */
export function SimpleTable<T>({
  rows,
  cols,
  empty,
  footer,
}: {
  rows: T[]
  cols: SimpleCol<T>[]
  empty?: React.ReactNode
  footer?: React.ReactNode
}) {
  if (!rows.length) return <div className="px-4 py-8 text-center text-sm text-muted-foreground">{empty ?? 'Nothing here yet.'}</div>
  return (
    <div className="scrollbar-thin overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b bg-muted/40">
            {cols.map(c => (
              <th
                key={c.header}
                className={cn('h-8 px-3 text-left text-xs font-medium whitespace-nowrap text-muted-foreground', c.align === 'right' && 'text-right')}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b transition-colors last:border-0 hover:bg-muted/30">
              {cols.map(c => (
                <td key={c.header} className={cn('px-3 py-2 whitespace-nowrap', c.align === 'right' && 'num text-right', c.className)}>
                  {c.cell(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {footer && <tfoot className="border-t bg-muted/40 font-medium">{footer}</tfoot>}
      </table>
    </div>
  )
}

/** A line in a cost / money summary. */
export function SummaryLine({
  label,
  value,
  strong,
  sub,
  tone,
  indent,
}: {
  label: React.ReactNode
  value: React.ReactNode
  strong?: boolean
  sub?: React.ReactNode
  tone?: 'pos' | 'neg' | 'muted'
  indent?: boolean
}) {
  return (
    <div className={cn('flex items-baseline justify-between gap-4 py-1.5', strong && 'border-t pt-2.5 font-semibold', indent && 'pl-3')}>
      <span className={cn('min-w-0 text-sm', !strong && 'text-muted-foreground')}>
        {label}
        {sub && <span className="block text-[11px] font-normal text-muted-foreground">{sub}</span>}
      </span>
      <span
        className={cn(
          'num shrink-0 text-right text-sm whitespace-nowrap',
          tone === 'pos' && 'text-positive',
          tone === 'neg' && 'text-negative',
          tone === 'muted' && 'text-muted-foreground',
        )}
      >
        {value}
      </span>
    </div>
  )
}

export function Timeline({ items }: { items: { title: React.ReactNode; meta?: React.ReactNode; body?: React.ReactNode; tone?: string }[] }) {
  if (!items.length) return <p className="py-6 text-center text-sm text-muted-foreground">No history yet.</p>
  return (
    <ol className="relative space-y-5 pl-5 before:absolute before:top-1.5 before:bottom-1.5 before:left-[5px] before:w-px before:bg-border">
      {items.map((it, i) => (
        <li key={i} className="relative">
          <span className={cn('absolute top-1.5 -left-5 size-[11px] rounded-full border-2 border-background bg-muted-foreground/40', i === 0 && 'bg-brand')} />
          <div className="text-sm">{it.title}</div>
          {it.meta && <div className="text-xs text-muted-foreground">{it.meta}</div>}
          {it.body && <div className="mt-1 text-xs text-muted-foreground">{it.body}</div>}
        </li>
      ))}
    </ol>
  )
}
