import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { getSupplier } from '@/lib/data'
import { PageHeader, Money, MoneyPair, PaymentBadge, Pill, DirectionBadge } from '@/components/common'
import { KpiCard, Panel } from '@/components/dashboard/kpi'
import { DetailList, SimpleTable } from '@/components/details/parts'
import { DocumentsPanel } from '@/components/details/documents-panel'
import { ArchiveButton } from '@/components/details/actions'
import { OpenFormButton } from '@/components/open-form-button'
import { formatDate, formatMoney } from '@/lib/format'
import { paymentTypeLabel } from '@/lib/constants'

export const metadata = { title: 'Supplier' }

export default async function SupplierPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const d = await getSupplier(id)
  if (!d) notFound()
  const s = d.supplier
  const records = [
    ...d.purchases.map(p => ({ kind: 'Purchase', id: p.id, code: p.code, date: p.purchase_date, label: `${p.vehicle_code} · ${p.vehicle_name}`, amount: p.amount, currency: p.currency, tzs: p.amount_tzs, status: p.payment_status, balance: p.balance_tzs })),
    ...d.expenses.map(e => ({ kind: 'Expense', id: e.id, code: e.code, date: e.expense_date, label: [e.category_name, e.vehicle_code, e.description].filter(Boolean).join(' · '), amount: e.amount, currency: e.currency, tzs: e.amount_tzs, status: e.payment_status, balance: e.balance_tzs })),
    ...d.containers.map(c => ({ kind: 'Freight', id: c.id, code: c.code, date: c.shipment_date, label: c.bl_number ? `BL ${c.bl_number}` : `${c.vehicle_count} cars`, amount: c.freight_amount, currency: c.freight_currency ?? 'TZS', tzs: c.freight_tzs, status: c.payment_status, balance: c.balance_tzs })),
  ].sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')))
  return (
    <div className="page-in">
      <Link href="/suppliers" className="no-print mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-3.5" /> Suppliers
      </Link>
      <PageHeader
        eyebrow={
          <span className="flex items-center gap-2">
            <span className="num">{s.code}</span> <Pill>{s.supplier_type}</Pill> {!s.is_active && <Pill color="stone">Inactive</Pill>}
          </span>
        }
        title={s.name}
        description={[s.contact_person, s.phone, s.email, s.country].filter(Boolean).join(' · ')}
        actions={
          <>
            <OpenFormButton kind="supplier" record={s} label="Edit" variant="outline" />
            <OpenFormButton kind="payment" label="Record payment" defaults={{ supplier_id: s.id, counterparty: s.name, payment_type: 'other', direction: 'out' }} />
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard label="Total bill" value={formatMoney(s.billed_tzs)} sub={`${records.length} records`} />
        <KpiCard label="Paid" value={formatMoney(s.paid_tzs)} tone="pos" />
        <KpiCard
          label="Still owed"
          value={formatMoney(s.balance_tzs)}
          tone={Number(s.balance_tzs) > 0.5 ? 'neg' : 'pos'}
          sub={Number(s.balance_tzs) < -0.5 ? 'Paid in advance' : undefined}
        />
        <KpiCard label="Money transfers handled" value={d.investments.length} sub="As exchange company" />
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          <Panel title="Purchases, costs & shipping" bodyClassName="p-0">
            <SimpleTable
              rows={records}
              empty="Nothing billed by this supplier yet."
              cols={[
                { header: 'Type', cell: r => <Pill color={r.kind === 'Purchase' ? 'indigo' : r.kind === 'Freight' ? 'sky' : 'stone'}>{r.kind === 'Freight' ? 'Shipping' : r.kind === 'Expense' ? 'Cost' : r.kind}</Pill> },
                { header: 'ID', cell: r => (r.kind === 'Freight' ? <Link href={`/containers/${r.id}`} className="num font-medium hover:underline">{r.code}</Link> : <span className="num font-medium">{r.code}</span>) },
                { header: 'Date', cell: r => formatDate(r.date) },
                { header: 'For', cell: r => <span className="block max-w-64 truncate">{r.label}</span> },
                { header: 'Amount', align: 'right', cell: r => <MoneyPair amount={r.amount} currency={r.currency} tzs={r.tzs} /> },
                { header: 'Paid', cell: r => <PaymentBadge status={r.status} /> },
                { header: 'Balance', align: 'right', cell: r => <Money value={r.balance} /> },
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
                { header: 'Type', cell: p => paymentTypeLabel(p.payment_type) },
                { header: 'Money in / out', cell: p => <DirectionBadge direction={p.direction} /> },
                { header: 'Amount', align: 'right', cell: p => <MoneyPair amount={p.amount} currency={p.currency} tzs={p.amount_tzs} /> },
              ]}
            />
          </Panel>
        </div>
        <div className="space-y-4">
          <Panel title="Details">
            <DetailList
              items={[
                { label: 'Type', value: s.supplier_type },
                { label: 'Country', value: s.country },
                { label: 'Contact person', value: s.contact_person },
                { label: 'Phone', value: s.phone, mono: true },
                { label: 'Email', value: s.email },
                { label: 'Address', value: s.address, full: true },
                { label: 'Notes', value: s.notes ? <span className="whitespace-pre-line">{s.notes}</span> : null, full: true },
              ]}
            />
          </Panel>
          <Panel title="Documents" description="Contracts, invoices, statements">
            <DocumentsPanel entityType="supplier" entityId={s.id} docs={d.documents as never} />
          </Panel>
        </div>
      </div>
      <div className="no-print mt-8 flex justify-end border-t pt-4">
        <ArchiveButton kind="supplier" id={s.id} label={s.name} redirectTo="/suppliers" />
      </div>
    </div>
  )
}
