import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { getBuyer } from '@/lib/data'
import { Blank, PageHeader, Money, MoneyPair, SaleStatusBadge, DirectionBadge } from '@/components/common'
import { KpiCard, Panel } from '@/components/dashboard/kpi'
import { DetailList, SimpleTable } from '@/components/details/parts'
import { ArchiveButton } from '@/components/details/actions'
import { OpenFormButton } from '@/components/open-form-button'
import { formatDate, formatMoney, sumDecimal } from '@/lib/format'

export const metadata = { title: 'Customer' }

export default async function BuyerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const d = await getBuyer(id)
  if (!d) notFound()
  const b = d.buyer
  const active = d.sales.filter(s => s.status !== 'cancelled')
  const balance = sumDecimal(active.map(s => s.balance_tzs))
  return (
    <div className="page-in">
      <Link href="/buyers" className="no-print mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-3.5" /> Buyers
      </Link>
      <PageHeader
        eyebrow={<span className="num">{b.code}</span>}
        title={b.full_name}
        description={[b.phone, b.email, b.location].filter(Boolean).join(' · ')}
        actions={
          <>
            <OpenFormButton kind="buyer" record={b} label="Edit" variant="outline" />
            <OpenFormButton kind="sale" label="New sale" defaults={{ buyer_id: b.id }} />
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard label="Cars bought" value={active.filter(s => s.status === 'completed').length} />
        <KpiCard label="Total purchase value" value={formatMoney(sumDecimal(active.map(s => s.counted_value_tzs)))} />
        <KpiCard label="Paid" value={formatMoney(sumDecimal(active.map(s => s.received_tzs)))} tone="pos" />
        <KpiCard label="Owes" value={formatMoney(balance)} tone={Number(balance) > 0.5 ? 'neg' : undefined} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          <Panel title="Sales" bodyClassName="p-0">
            <SimpleTable
              rows={d.sales}
              empty="No sales yet."
              cols={[
                { header: 'Sale', cell: s => <Link href={`/sales/${s.id}`} className="num font-medium hover:underline">{s.code}</Link> },
                { header: 'Date', cell: s => formatDate(s.sale_date) },
                { header: 'Car', cell: s => `${s.vehicle_code} · ${s.vehicle_name}` },
                { header: 'Status', cell: s => <SaleStatusBadge status={s.status} /> },
                { header: 'Price', align: 'right', cell: s => <Money value={s.net_price_tzs} /> },
                { header: 'Balance', align: 'right', cell: s => <Money value={s.balance_tzs} /> },
              ]}
            />
          </Panel>
          <Panel title="Payments" bodyClassName="p-0">
            <SimpleTable
              rows={d.payments}
              empty="No payments yet."
              cols={[
                { header: 'Date', cell: p => formatDate(p.payment_date) },
                { header: 'Ref', cell: p => <span className="num">{p.code}</span> },
                { header: 'Car', cell: p => p.vehicle_code || <Blank /> },
                { header: 'Money in / out', cell: p => <DirectionBadge direction={p.direction} /> },
                { header: 'Amount', align: 'right', cell: p => <MoneyPair amount={p.amount} currency={p.currency} tzs={p.amount_tzs} /> },
              ]}
            />
          </Panel>
        </div>
        <Panel title="Contact">
          <DetailList
            cols={2}
            items={[
              { label: 'Phone', value: b.phone ? <a href={`tel:${b.phone}`} className="hover:underline">{b.phone}</a> : null, mono: true },
              { label: 'Email', value: b.email ? <a href={`mailto:${b.email}`} className="hover:underline">{b.email}</a> : null },
              { label: 'Location', value: b.location },
              { label: 'Customer since', value: formatDate(b.created_at) },
              { label: 'Private notes', value: b.notes ? <span className="whitespace-pre-line">{b.notes}</span> : null, full: true },
            ]}
          />
        </Panel>
      </div>
      <div className="no-print mt-8 flex justify-end border-t pt-4">
        <ArchiveButton kind="buyer" id={b.id} label={b.full_name} redirectTo="/buyers" />
      </div>
    </div>
  )
}
