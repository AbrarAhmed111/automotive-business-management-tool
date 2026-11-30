import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft, Wallet, CarFront } from 'lucide-react'
import { getSale, getSettings } from '@/lib/data'
import { PageHeader, Money, MoneyPair, SaleStatusBadge, DirectionBadge } from '@/components/common'
import { KpiCard, Panel } from '@/components/dashboard/kpi'
import { DetailList, SimpleTable, SummaryLine } from '@/components/details/parts'
import { DocumentsPanel } from '@/components/details/documents-panel'
import { ArchiveButton, PrintButton, SaleStatusButtons } from '@/components/details/actions'
import { OpenFormButton } from '@/components/open-form-button'
import { formatDate, formatMoney, formatPct, formatRate } from '@/lib/format'

export const metadata = { title: 'Sale' }

export default async function SalePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const [d, settings] = await Promise.all([getSale(id), getSettings()])
  if (!d) notFound()
  const s = d.sale
  const v = d.vehicle
  const balance = Number(s.balance_tzs)
  return (
    <div className="page-in">
      <Link href="/sales" className="no-print mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-3.5" /> Sales
      </Link>
      <PageHeader
        eyebrow={
          <span className="flex items-center gap-2">
            <span className="num font-medium text-foreground">{s.code}</span>
            <SaleStatusBadge status={s.status} />
            <span>{formatDate(s.sale_date)}</span>
          </span>
        }
        title={
          <>
            {s.vehicle_name} <span className="text-muted-foreground">{s.vehicle_year}</span>
          </>
        }
        actions={
          <>
            <SaleStatusButtons id={s.id} status={s.status} />
            <OpenFormButton kind="sale" record={s} label="Edit" variant="outline" />
            <PrintButton label="Receipt" />
            {s.status !== 'cancelled' && (
              <OpenFormButton
                kind="payment"
                label="Record payment"
                icon={<Wallet />}
                defaults={{ payment_type: 'customer_sale', direction: 'in', related_id: s.id, amount: balance > 0 ? String(Math.round(balance * 100) / 100) : '' }}
              />
            )}
          </>
        }
      />

      <div className="no-print mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard label="Net sale price" value={formatMoney(s.net_price_tzs)} sub={Number(s.discount_tzs) ? `Discount ${formatMoney(s.discount_tzs)}` : undefined} tone="brand" />
        <KpiCard label="Received" value={formatMoney(s.received_tzs)} tone="pos" sub={`${s.payment_count} payment${s.payment_count === 1 ? '' : 's'}`} />
        <KpiCard
          label="Balance due"
          value={formatMoney(s.balance_tzs)}
          tone={balance > 0.5 ? 'neg' : undefined}
          sub={s.status === 'completed' ? (balance > 0.5 ? 'Outstanding' : 'Fully paid') : 'Counted once completed'}
        />
        <KpiCard
          label={s.status === 'completed' ? 'Profit / loss' : 'Profit if completed'}
          value={v?.profit_tzs !== null && v?.profit_tzs !== undefined ? formatMoney(v.profit_tzs, 'TZS', { signed: true }) : formatMoney(Number(s.net_price_tzs ?? 0) - Number(s.selling_expenses_tzs) - Number(v?.landed_cost_tzs ?? 0), 'TZS', { signed: true })}
          sub={v?.margin_pct ? `Margin ${formatPct(v.margin_pct)}` : `Landed cost ${formatMoney(v?.landed_cost_tzs)}`}
          tone={Number(v?.profit_tzs ?? 0) < 0 ? 'neg' : 'pos'}
        />
      </div>

      {/* Printable receipt */}
      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Panel
          title={<span className="flex items-center gap-2">Sale receipt</span>}
          description={settings.business_name}
          className="print:border-0 print:shadow-none"
        >
          <div className="mb-5 hidden print:block">
            <h1 className="text-2xl font-semibold">{settings.business_name}</h1>
            <p className="text-sm">{[settings.address, settings.phone, settings.email].filter(Boolean).join(' · ')}</p>
            <h2 className="mt-4 text-lg font-semibold">Sale receipt {s.code}</h2>
          </div>
          <DetailList
            cols={2}
            items={[
              { label: 'Buyer', value: d.buyer ? <Link href={`/buyers/${d.buyer.id}`} className="hover:underline">{d.buyer.full_name}</Link> : null },
              { label: 'Phone', value: d.buyer?.phone, mono: true },
              { label: 'Vehicle', value: v ? <Link href={`/vehicles/${v.id}`} className="hover:underline">{v.code} · {v.make} {v.model} {v.year}</Link> : s.vehicle_code },
              { label: 'Chassis number', value: v?.chassis_number, mono: true },
              { label: 'Sale date', value: formatDate(s.sale_date) },
              { label: 'Status', value: <SaleStatusBadge status={s.status} /> },
            ]}
          />
          <div className="mt-5 rounded-lg border px-4 py-2">
            <SummaryLine
              label="Selling price"
              value={s.currency === 'TZS' ? formatMoney(s.price) : `${formatMoney(s.price, s.currency)} × ${formatRate(s.rate)} = ${formatMoney(s.price_tzs)}`}
            />
            {Number(s.discount_tzs) > 0 && <SummaryLine label="Discount" value={`− ${formatMoney(s.discount_tzs)}`} />}
            <SummaryLine label="Net sale amount" value={formatMoney(s.net_price_tzs)} strong />
            <SummaryLine label="Paid to date" value={formatMoney(s.received_tzs)} tone="pos" />
            <SummaryLine label="Balance due" value={formatMoney(s.balance_tzs)} strong tone={balance > 0.5 ? 'neg' : undefined} />
          </div>
          <div className="mt-5">
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Payments</h4>
            <SimpleTable
              rows={d.payments}
              empty="No payments yet."
              cols={[
                { header: 'Date', cell: p => formatDate(p.payment_date) },
                { header: 'Ref', cell: p => <span className="num">{p.code}</span> },
                { header: 'Type', cell: p => <DirectionBadge direction={p.direction} /> },
                { header: 'Method', cell: p => p.method ?? '—' },
                { header: 'Reference', cell: p => p.reference ?? '—' },
                { header: 'Amount', align: 'right', cell: p => <MoneyPair amount={p.amount} currency={p.currency} tzs={p.amount_tzs} /> },
              ]}
            />
          </div>
          {s.notes && <p className="mt-4 text-sm whitespace-pre-line text-muted-foreground">{s.notes}</p>}
        </Panel>
        <div className="no-print space-y-4">
          <Panel title="Cost & profit">
            <SummaryLine label="Landed cost" value={formatMoney(v?.landed_cost_tzs)} />
            <SummaryLine label="Selling expenses" value={formatMoney(s.selling_expenses_tzs)} />
            <SummaryLine label="Counted sale value" value={formatMoney(s.counted_value_tzs)} sub={s.status !== 'completed' ? 'Only completed sales are counted' : undefined} />
            <SummaryLine
              label="Profit / loss"
              value={v?.profit_tzs !== null && v?.profit_tzs !== undefined ? <Money value={v.profit_tzs} tone="auto" /> : '—'}
              strong
            />
            {v && (
              <Link href={`/vehicles/${v.id}`} className="mt-3 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                <CarFront className="size-3.5" /> View vehicle costs
              </Link>
            )}
          </Panel>
          <Panel title="Documents" description="Sale agreement, ID copies, transfer forms…">
            <DocumentsPanel entityType="sale" entityId={s.id} docs={d.documents as never} />
          </Panel>
        </div>
      </div>
      <div className="no-print mt-8 flex justify-end border-t pt-4">
        <ArchiveButton kind="sale" id={s.id} label={s.code} redirectTo="/sales" />
      </div>
    </div>
  )
}
