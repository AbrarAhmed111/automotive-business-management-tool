import { Skeleton } from '@/components/ui/skeleton'

/*
 * Loading placeholders shaped like the real pages, so nothing jumps when the data arrives.
 * Shown instantly by each route's loading.tsx while the server fetches.
 */

function Busy({ children, label = 'Loading' }: { children: React.ReactNode; label?: string }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite" aria-label={label}>
      <span className="sr-only">{label}…</span>
      {children}
    </div>
  )
}

export function HeaderSkeleton({ back = false, action = true }: { back?: boolean; action?: boolean }) {
  return (
    <div className="space-y-3">
      {back && <Skeleton className="h-3.5 w-20" />}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-7 w-56 max-w-[70vw]" />
          <Skeleton className="h-4 w-96 max-w-[85vw]" />
        </div>
        {action && <Skeleton className="h-9 w-32" />}
      </div>
    </div>
  )
}

export function StatCardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="space-y-3 rounded-xl border bg-card p-4">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-6 w-32 max-w-full" />
          <Skeleton className="h-3 w-20" />
        </div>
      ))}
    </div>
  )
}

export function TableSkeleton({ rows = 8, filters = true }: { rows?: number; filters?: boolean }) {
  return (
    <div className="space-y-3">
      {filters && (
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-9 w-full sm:w-72" />
          <Skeleton className="h-9 w-24" />
          <Skeleton className="h-9 w-24" />
        </div>
      )}
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="flex gap-4 border-b bg-muted/40 px-3 py-2.5">
          <Skeleton className="h-3.5 w-16" />
          <Skeleton className="h-3.5 flex-1" />
          <Skeleton className="hidden h-3.5 w-20 sm:block" />
          <Skeleton className="hidden h-3.5 w-24 md:block" />
          <Skeleton className="h-3.5 w-20" />
        </div>
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 border-b px-3 py-3 last:border-b-0">
            <Skeleton className="h-4 w-16" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-3 w-2/5" />
            </div>
            <Skeleton className="hidden h-5 w-20 rounded-full sm:block" />
            <Skeleton className="hidden h-4 w-24 md:block" />
            <Skeleton className="h-4 w-20" />
          </div>
        ))}
      </div>
    </div>
  )
}

function CardSkeleton({ lines = 5, className = '' }: { lines?: number; className?: string }) {
  return (
    <div className={`space-y-4 rounded-xl border bg-card p-5 ${className}`}>
      <Skeleton className="h-5 w-40" />
      <div className="space-y-3">
        {Array.from({ length: lines }).map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-4">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-3.5 w-24" />
          </div>
        ))}
      </div>
    </div>
  )
}

/** List pages: header, filters, table. */
export function ListPageSkeleton({ label = 'Loading list' }: { label?: string }) {
  return (
    <Busy label={label}>
      <HeaderSkeleton />
      <TableSkeleton />
    </Busy>
  )
}

/** Detail pages: back link, title, stat cards, tabs, two columns of cards. */
export function DetailPageSkeleton({ label = 'Loading details' }: { label?: string }) {
  return (
    <Busy label={label}>
      <HeaderSkeleton back />
      <StatCardsSkeleton />
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-24 shrink-0" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <CardSkeleton lines={8} />
        <CardSkeleton lines={6} />
      </div>
    </Busy>
  )
}

/** Dashboard: header + date range, KPI cards, chart panels, lists. */
export function DashboardSkeleton() {
  return (
    <Busy label="Loading dashboard">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-4 w-80 max-w-[85vw]" />
        </div>
        <Skeleton className="h-9 w-36" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-3 rounded-xl border bg-card p-4">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-7 w-40 max-w-full" />
            <Skeleton className="h-3 w-24" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 rounded-xl border bg-card p-5 xl:col-span-2">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-56 w-full rounded-lg" />
        </div>
        <CardSkeleton lines={6} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <CardSkeleton lines={5} />
        <CardSkeleton lines={5} />
      </div>
    </Busy>
  )
}

/** Settings, reports and import: header, then stacked cards. */
export function FormPageSkeleton({ label = 'Loading', cards = 3 }: { label?: string; cards?: number }) {
  return (
    <Busy label={label}>
      <HeaderSkeleton action={false} />
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: cards }).map((_, i) => (
          <CardSkeleton key={i} lines={4} className={i === 0 ? 'lg:col-span-2' : ''} />
        ))}
      </div>
    </Busy>
  )
}
