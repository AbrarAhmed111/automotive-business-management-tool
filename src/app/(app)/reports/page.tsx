import Link from 'next/link'
import { Download, FileSpreadsheet, FileBarChart } from 'lucide-react'
import { REPORTS, getReport, type ReportCol } from '@/lib/reports'
import { getSettings } from '@/lib/data'
import { resolveRange } from '@/lib/range'
import { formatDate, formatMoney, formatNumber, formatPct, formatRate, sumDecimal } from '@/lib/format'
import { PageHeader, EmptyState } from '@/components/common'
import { DateRangeFilter } from '@/components/dashboard/date-range'
import { PrintButton } from '@/components/details/actions'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Row } from '@/lib/db'

export const metadata = { title: 'Reports' }

type SP = Promise<{ r?: string; range?: string; from?: string; to?: string }>

const currencyOf = (c: ReportCol, row: Row) => (c.currencyKey ? (row[c.currencyKey] ?? c.currencyKey) : 'TZS')

function render(c: ReportCol, row: Row) {
  const v = row[c.key]
  switch (c.type) {
    case 'money':
      return formatMoney(v, currencyOf(c, row))
    case 'number':
      return formatNumber(v)
    case 'date':
      return formatDate(v)
    case 'rate':
      return formatRate(v)
    case 'pct':
      return formatPct(v)
    default:
      return Array.isArray(v) ? v.join(', ') : (v ?? '—')
  }
}

export default async function ReportsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams
  const def = getReport(sp.r ?? '') ?? REPORTS[0]
  const range = resolveRange(sp)
  const [rows, settings] = await Promise.all([def.run(def.dated ? range.from : null, def.dated ? range.to : null), getSettings()])
  const qs = new URLSearchParams()
  if (sp.range) qs.set('range', sp.range)
  if (sp.from) qs.set('from', sp.from)
  if (sp.to) qs.set('to', sp.to)
  const groups = Array.from(new Set(REPORTS.map(r => r.group)))
  const linkFor = (id: string) => {
    const p = new URLSearchParams(qs)
    p.set('r', id)
    return `/reports?${p.toString()}`
  }

  return (
    <div className="page-in">
      <PageHeader
        title="Reports"
        description="Filter, print or download any report. Figures use exactly the same definitions as the dashboard."
        actions={def.dated ? <DateRangeFilter preset={range.preset} from={range.from} to={range.to} /> : null}
      />
      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <nav className="no-print space-y-4" aria-label="Reports">
          {groups.map(g => (
            <div key={g}>
              <div className="mb-1 px-2 text-[11px] font-medium tracking-wider text-muted-foreground uppercase">{g}</div>
              <ul className="space-y-0.5">
                {REPORTS.filter(r => r.group === g).map(r => (
                  <li key={r.id}>
                    <Link
                      href={linkFor(r.id)}
                      scroll={false}
                      className={cn(
                        'block rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-muted',
                        r.id === def.id ? 'bg-muted font-medium' : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {r.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <section className="min-w-0 rounded-xl border bg-card shadow-xs print:border-0 print:shadow-none">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b px-5 py-4">
            <div>
              <p className="hidden text-xs print:block">{settings.business_name}</p>
              <h2 className="text-base font-semibold">{def.title}</h2>
              <p className="text-xs text-muted-foreground">
                {def.description} · <span className="font-medium text-foreground">{def.dated ? range.label : 'As of today'}</span> ·{' '}
                {rows.length} row{rows.length === 1 ? '' : 's'}
              </p>
            </div>
            <div className="no-print flex flex-wrap gap-2">
              <PrintButton />
              <Button asChild size="sm" variant="outline">
                <a href={`/api/export/${def.id}?${qs.toString()}&format=csv`}>
                  <Download /> CSV
                </a>
              </Button>
              <Button asChild size="sm">
                <a href={`/api/export/${def.id}?${qs.toString()}&format=xlsx`}>
                  <FileSpreadsheet /> Excel
                </a>
              </Button>
            </div>
          </div>
          {rows.length === 0 ? (
            <EmptyState icon={FileBarChart} title="No rows for this report" description={def.dated ? 'Try a wider date range.' : 'Records appear here as you add them.'} />
          ) : (
            <div className="scrollbar-thin overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40">
                    {def.columns.map(c => (
                      <th
                        key={c.key}
                        className={cn(
                          'h-9 px-3 text-left text-xs font-medium whitespace-nowrap text-muted-foreground',
                          ['money', 'number', 'rate', 'pct'].includes(c.type ?? '') && 'text-right',
                        )}
                      >
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <tr key={i} className="border-b last:border-0 hover:bg-muted/30">
                      {def.columns.map(c => {
                        const num = ['money', 'number', 'rate', 'pct'].includes(c.type ?? '')
                        const neg = c.type === 'money' && Number(row[c.key]) < 0
                        return (
                          <td key={c.key} className={cn('px-3 py-2 whitespace-nowrap', num && 'num text-right', neg && 'text-negative')}>
                            {render(c, row)}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
                {def.columns.some(c => c.total) && (
                  <tfoot>
                    <tr className="border-t bg-muted/40 font-semibold">
                      {def.columns.map((c, i) => (
                        <td key={c.key} className={cn('px-3 py-2.5 whitespace-nowrap', c.total && 'num text-right')}>
                          {i === 0
                            ? 'Total'
                            : c.total
                              ? c.type === 'money'
                                ? formatMoney(sumDecimal(rows.map(r => r[c.key])), c.currencyKey && !rows[0]?.[c.currencyKey] ? c.currencyKey : 'TZS')
                                : formatNumber(sumDecimal(rows.map(r => r[c.key])))
                              : null}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
