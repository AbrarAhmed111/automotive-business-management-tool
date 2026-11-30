import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft, Wallet } from 'lucide-react'
import { getContainer } from '@/lib/data'
import { PageHeader, Money, MoneyPair, PaymentBadge, StatusBadge } from '@/components/common'
import { KpiCard, Panel } from '@/components/dashboard/kpi'
import { DetailList, SimpleTable } from '@/components/details/parts'
import { DocumentsPanel } from '@/components/details/documents-panel'
import { ArchiveButton, FreightSharesEditor } from '@/components/details/actions'
import { OpenFormButton } from '@/components/open-form-button'
import { formatDate, formatMoney, formatRate } from '@/lib/format'

export const metadata = { title: 'Container' }

export default async function ContainerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const d = await getContainer(id)
  if (!d) notFound()
  const c = d.container
  const unallocated = Number(c.unallocated_tzs ?? 0)
  return (
    <div className="page-in">
      <Link href="/containers" className="no-print mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-3.5" /> Containers
      </Link>
      <PageHeader
        eyebrow={
          <span className="flex items-center gap-2">
            <span>Shipped {formatDate(c.shipment_date)}</span>
            <PaymentBadge status={c.payment_status} />
          </span>
        }
        title={
          <>
            <span className="num">{c.code}</span>{' '}
            <span className="text-muted-foreground">{c.supplier_name ?? c.shipping_company ?? ''}</span>
          </>
        }
        actions={
          <>
            <OpenFormButton kind="container" record={c} label="Edit" variant="outline" />
            <OpenFormButton
              kind="payment"
              label="Pay shipping"
              icon={<Wallet />}
              defaults={{ payment_type: 'container_freight', direction: 'out', related_id: c.id, currency: c.freight_currency ?? 'TZS' }}
            />
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard
          label="Total shipping cost"
          value={formatMoney(c.freight_tzs)}
          sub={c.freight_currency && c.freight_currency !== 'TZS' ? `${formatMoney(c.freight_amount, c.freight_currency)} @ ${formatRate(c.rate)}` : undefined}
          tone="brand"
        />
        <KpiCard label="Cars" value={c.vehicle_count} sub={c.vehicle_count ? `≈ ${formatMoney(Number(c.freight_tzs ?? 0) / c.vehicle_count)} each if equal` : 'None linked'} />
        <KpiCard
          label="Shipping not shared yet"
          value={formatMoney(c.unallocated_tzs)}
          tone={Math.abs(unallocated) >= 1 && c.vehicle_count ? 'neg' : 'pos'}
          sub={Math.abs(unallocated) >= 1 && c.vehicle_count ? 'Check freight shares' : 'Fully allocated'}
        />
        <KpiCard label="Shipping still to pay" value={formatMoney(c.balance_tzs)} sub={`Paid ${formatMoney(c.paid_tzs)}`} tone={Number(c.balance_tzs) > 0.5 ? 'warn' : undefined} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <Panel title="How shipping is shared" description="Shipping is shared equally. Enter a % to give a car a bigger or smaller share.">
            <FreightSharesEditor containerId={c.id} freightTzs={c.freight_tzs} vehicles={d.vehicles as never} />
          </Panel>
          <Panel title="Cars" bodyClassName="p-0">
            <SimpleTable
              rows={d.vehicles}
              empty="No cars in this container. Edit the container to add cars."
              cols={[
                { header: 'Car', cell: v => <Link href={`/vehicles/${v.id}`} className="hover:underline"><span className="num font-medium">{v.code}</span> {v.make} {v.model} {v.year}</Link> },
                { header: 'Status', cell: v => <StatusBadge status={v.status} /> },
                { header: 'Shipping', align: 'right', cell: v => <Money value={v.freight_tzs} /> },
                { header: 'Total cost', align: 'right', cell: v => <Money value={v.landed_cost_tzs} className="font-medium" /> },
              ]}
            />
          </Panel>
        </div>
        <div className="space-y-4">
          <Panel title="Shipping details">
            <DetailList
              items={[
                { label: 'Container ID', value: c.code, mono: true },
                { label: 'Shipment date', value: formatDate(c.shipment_date) },
                { label: 'Shipping supplier', value: c.supplier_name },
                { label: 'Shipping company / agent', value: c.shipping_company },
                { label: 'Container ref. no.', value: c.container_ref, mono: true },
                { label: 'Bill of lading', value: c.bl_number, mono: true },
                { label: 'Shipping cost (original currency)', value: c.freight_amount ? formatMoney(c.freight_amount, c.freight_currency ?? 'TZS') : null, mono: true },
                { label: 'Exchange rate (TZS)', value: c.freight_currency === 'TZS' ? '—' : formatRate(c.rate), mono: true },
                { label: 'Notes', value: c.notes, full: true },
              ]}
            />
          </Panel>
          <Panel title="Shipping payments" bodyClassName="p-0">
            <SimpleTable
              rows={d.payments}
              empty="No payments linked yet."
              cols={[
                { header: 'Ref', cell: p => <span className="num">{p.code}</span> },
                { header: 'Date', cell: p => formatDate(p.payment_date) },
                { header: 'Amount', align: 'right', cell: p => <MoneyPair amount={p.amount} currency={p.currency} tzs={p.amount_tzs} /> },
                { header: '', cell: p => <OpenFormButton kind="payment" record={p} variant="ghost" size="icon-sm" /> },
              ]}
            />
          </Panel>
          <Panel title="Documents" description="Bill of lading, shipping invoice, insurance…">
            <DocumentsPanel entityType="container" entityId={c.id} docs={d.documents as never} />
          </Panel>
        </div>
      </div>
      <div className="no-print mt-8 flex justify-end border-t pt-4">
        <ArchiveButton kind="container" id={c.id} label={c.code} description="The cars are taken out of this container and this shipping cost is removed from their total cost." redirectTo="/containers" />
      </div>
    </div>
  )
}
