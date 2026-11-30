import Link from 'next/link'
import { CircleCheck, CircleAlert, TriangleAlert, Info, ChevronRight } from 'lucide-react'
import { needsAttention, getDashboard } from '@/lib/data'
import { PageHeader, EmptyState, Pill } from '@/components/common'
import { Panel } from '@/components/dashboard/kpi'
import { formatMoney } from '@/lib/format'
import { cn } from '@/lib/utils'

export const metadata = { title: 'Needs checking' }

const HREF: Record<string, (id: string, code: string) => string> = {
  vehicle: id => `/vehicles/${id}`,
  container: id => `/containers/${id}`,
  sale: id => `/sales/${id}`,
  purchase: (_, code) => `/purchases?q=${encodeURIComponent(code)}`,
  expense: (_, code) => `/expenses?q=${encodeURIComponent(code)}`,
  investment: (_, code) => `/investments?q=${encodeURIComponent(code)}`,
  payment: (_, code) => `/payments?q=${encodeURIComponent(code)}`,
}
const LABEL: Record<string, string> = {
  vehicle: 'Cars',
  container: 'Containers',
  purchase: 'Purchases',
  expense: 'Expenses',
  investment: 'Money sent',
  sale: 'Sales',
  payment: 'Payments',
}
const SEV = {
  error: { icon: CircleAlert, cls: 'text-negative', pill: 'rose', label: 'Fix' },
  warning: { icon: TriangleAlert, cls: 'text-warning', pill: 'amber', label: 'Check' },
  info: { icon: Info, cls: 'text-info', pill: 'sky', label: 'Tip' },
} as const

export default async function NeedsAttentionPage() {
  const [rows, dash] = await Promise.all([needsAttention(), getDashboard(null, null)])
  const unlinked = dash.kpis.checks.unlinkedCosts
  const groups = Object.entries(
    rows.reduce<Record<string, typeof rows>>((acc, r) => {
      ;(acc[r.entity_type] ??= []).push(r)
      return acc
    }, {}),
  )
  const errors = rows.filter(r => r.severity === 'error').length
  const warnings = rows.filter(r => r.severity === 'warning').length
  const infos = rows.filter(r => r.severity === 'info').length

  return (
    <div className="page-in">
      <PageHeader
        title="Needs checking"
        description="The app checks your entries for mistakes. Items under “Must fix” make totals wrong, so fix those first."
      />
      <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="rounded-xl border bg-card p-4">
          <div className="text-xs text-muted-foreground">Must fix</div>
          <div className={cn('num mt-1 text-2xl font-semibold', errors && 'text-negative')}>{errors}</div>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <div className="text-xs text-muted-foreground">Please check</div>
          <div className={cn('num mt-1 text-2xl font-semibold', warnings && 'text-warning')}>{warnings}</div>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <div className="text-xs text-muted-foreground">Tips</div>
          <div className="num mt-1 text-2xl font-semibold">{infos}</div>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <div className="text-xs text-muted-foreground">Costs not linked to any car</div>
          <div className={cn('num mt-1 text-2xl font-semibold', Math.abs(unlinked) >= 1 ? 'text-negative' : 'text-positive')}>
            {formatMoney(unlinked)}
          </div>
          <div className="text-[11px] text-muted-foreground">Should be 0. Example: shipping on a container with no cars in it</div>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border bg-card">
          <EmptyState icon={CircleCheck} title="Everything checks out" description="No missing exchange rates, unshared shipping costs, repeated IDs or loose entries." />
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map(([type, items]) => (
            <Panel key={type} title={`${LABEL[type] ?? type}`} aside={<span className="num text-xs text-muted-foreground">{items.length}</span>} bodyClassName="p-0">
              <ul className="divide-y">
                {items.map((r, i) => {
                  const sev = SEV[r.severity as keyof typeof SEV] ?? SEV.info
                  const href = HREF[r.entity_type]?.(r.entity_id, r.code) ?? '#'
                  return (
                    <li key={i}>
                      <Link href={href} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40">
                        <sev.icon className={cn('size-4 shrink-0', sev.cls)} />
                        <span className="num w-24 shrink-0 text-sm font-medium">{r.code}</span>
                        <span className="min-w-0 flex-1 text-sm">{r.message}</span>
                        <Pill color={sev.pill}>{sev.label}</Pill>
                        <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </Panel>
          ))}
        </div>
      )}
    </div>
  )
}
