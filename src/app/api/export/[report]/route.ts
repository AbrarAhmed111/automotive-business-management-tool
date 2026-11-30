import { NextResponse } from 'next/server'
import { getUser } from '@/lib/auth/session'
import { getReport } from '@/lib/reports'
import { fullWorkbook, reportToXlsx, toCsv } from '@/lib/export'
import { resolveRange } from '@/lib/range'

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export async function GET(req: Request, ctx: { params: Promise<{ report: string }> }) {
  const user = await getUser()
  if (!user) return new NextResponse('Not signed in', { status: 401 })
  const { report } = await ctx.params
  const url = new URL(req.url)
  const stamp = new Date().toISOString().slice(0, 10)

  if (report === 'workbook') {
    const buf = await fullWorkbook()
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        'Content-Type': XLSX,
        'Content-Disposition': `attachment; filename="auto-business-backup-${stamp}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    })
  }

  const def = getReport(report)
  if (!def) return new NextResponse('Unknown report', { status: 404 })
  const range = resolveRange({
    range: url.searchParams.get('range') ?? undefined,
    from: url.searchParams.get('from') ?? undefined,
    to: url.searchParams.get('to') ?? undefined,
  })
  const rows = await def.run(def.dated ? range.from : null, def.dated ? range.to : null)
  const format = url.searchParams.get('format') === 'xlsx' ? 'xlsx' : 'csv'
  const name = `${def.id}-${stamp}`
  if (format === 'xlsx') {
    const buf = await reportToXlsx(def.title, def.columns, rows, def.dated ? range.label : 'As of today')
    return new NextResponse(new Uint8Array(buf), {
      headers: { 'Content-Type': XLSX, 'Content-Disposition': `attachment; filename="${name}.xlsx"`, 'Cache-Control': 'no-store' },
    })
  }
  return new NextResponse(toCsv(def.columns, rows), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}.csv"`,
      'Cache-Control': 'no-store',
    },
  })
}
