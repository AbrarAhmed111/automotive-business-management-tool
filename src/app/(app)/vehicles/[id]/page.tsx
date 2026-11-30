import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft, Receipt, ShoppingCart, Wallet, BadgeDollarSign, Clock } from 'lucide-react'
import { getFormOptions, getVehicle } from '@/lib/data'
import { PageHeader, Money, MoneyPair, PaymentBadge, StatusBadge, SaleStatusBadge, DirectionBadge, Pill } from '@/components/common'
import { KpiCard, Panel } from '@/components/dashboard/kpi'
import { DetailList, SimpleTable, SummaryLine, Timeline } from '@/components/details/parts'
import { AuditDiff } from '@/components/details/audit-diff'
import { DocumentsPanel } from '@/components/details/documents-panel'
import { ArchiveButton, VehicleStatusSelect } from '@/components/details/actions'
import { OpenFormButton } from '@/components/open-form-button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatDate, formatDateTime, formatMoney, formatPct, sumDecimal, timeAgo, toDecimal } from '@/lib/format'
import { paymentTypeLabel } from '@/lib/constants'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const d = /^[0-9a-f-]{36}$/i.test(id) ? await getVehicle(id) : null
  return { title: d ? `${d.vehicle.code} ${d.vehicle.make} ${d.vehicle.model}` : 'Vehicle' }
}

export default async function VehiclePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const [d, options] = await Promise.all([getVehicle(id), getFormOptions()])
  if (!d) notFound()
  const v = d.vehicle
  const sold = Number(v.sale_value_tzs) > 0
  const activeSale = d.sales.find(s => s.status !== 'cancelled')
  const expByCat = Object.entries(
    d.expenses.reduce<Record<string, string[]>>((acc, e) => {
      ;(acc[e.category_name] ??= []).push(e.amount_tzs)
      return acc
    }, {}),
  ).map(([name, vals]) => ({ name, amount: sumDecimal(vals) }))
  const paidPurch = sumDecimal(d.purchases.map(p => p.paid_tzs))
  const paidExp = sumDecimal(d.expenses.map(e => e.paid_tzs))
  const pendingCosts = sumDecimal([...d.purchases.map(p => p.balance_tzs), ...d.expenses.map(e => e.balance_tzs)])

  return (
    <div className="page-in">
      <Link href="/vehicles" className="no-print mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-3.5" /> Vehicles
      </Link>
      <PageHeader
        eyebrow={
          <span className="flex flex-wrap items-center gap-2">
            <span className="num font-medium text-foreground">{v.code}</span>
            <StatusBadge status={v.status} color={v.status_color} />
            <span>{v.source}</span>
            {v.chassis_number && <span className="num">· {v.chassis_number}</span>}
          </span>
        }
        title={
          <>
            {v.make} {v.model} {v.variant && <span className="text-muted-foreground">{v.variant}</span>}{' '}
            <span className="text-muted-foreground">{v.year}</span>
          </>
        }
        actions={
          <>
            <VehicleStatusSelect key={v.status} id={v.id} status={v.status} statuses={options.statuses} hasSale={!!activeSale} />
            <OpenFormButton kind="vehicle" record={v} label="Edit" variant="outline" />
            <OpenFormButton kind="expense" label="Expense" variant="outline" icon={<Receipt />} defaults={{ vehicle_id: v.id, scope: 'vehicle' }} />
            {activeSale ? (
              <OpenFormButton
                kind="payment"
                label="Customer payment"
                icon={<Wallet />}
                defaults={{ payment_type: 'customer_sale', direction: 'in', related_id: activeSale.id }}
              />
            ) : (
              <OpenFormButton
                kind="sale"
                label="Record sale"
                icon={<BadgeDollarSign />}
                defaults={{ vehicle_id: v.id, price: v.expected_price_tzs ? toDecimal(v.expected_price_tzs)!.toString() : '' }}
              />
            )}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Total landed cost" value={formatMoney(v.landed_cost_tzs)} sub="Purchase + freight + expenses" tone="brand" />
        {sold ? (
          <KpiCard label="Sale value" value={formatMoney(v.sale_value_tzs)} sub={v.buyer_name ? `Sold to ${v.buyer_name}` : 'Completed sale'} />
        ) : (
          <KpiCard
            label="Expected selling price"
            value={v.expected_price_tzs ? formatMoney(v.expected_price_tzs) : '—'}
            sub={v.sale_status === 'reserved' ? 'Reserved' : 'Not sold yet'}
          />
        )}
        {sold ? (
          <KpiCard
            label="Profit / loss"
            value={formatMoney(v.profit_tzs, 'TZS', { signed: true })}
            tone={Number(v.profit_tzs) < 0 ? 'neg' : 'pos'}
            sub={`Margin ${formatPct(v.margin_pct)}`}
          />
        ) : (
          <KpiCard
            label="Expected profit (estimate)"
            value={v.expected_profit_tzs !== null ? formatMoney(v.expected_profit_tzs, 'TZS', { signed: true }) : '—'}
            sub="Expected price − landed cost to date"
            info="An estimate only — never counted as realised profit."
          />
        )}
        {sold ? (
          <KpiCard
            label="Customer balance due"
            value={formatMoney(v.balance_tzs)}
            tone={Number(v.balance_tzs) > 0.5 ? 'neg' : undefined}
            sub={`Received ${formatMoney(v.received_tzs)}`}
          />
        ) : (
          <KpiCard label="Days in stock" value={v.days_held} icon={Clock} sub={v.purchase_date ? `Since ${formatDate(v.purchase_date)}` : 'Since created'} />
        )}
      </div>

      <Tabs defaultValue="overview">
        <TabsList className="no-print mb-4 flex w-full justify-start overflow-x-auto [scrollbar-width:none] sm:w-fit">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="costs">
            Costs <span className="num ml-1 text-muted-foreground">{d.purchases.length + d.expenses.length}</span>
          </TabsTrigger>
          <TabsTrigger value="sale">Sale & payments</TabsTrigger>
          <TabsTrigger value="docs">
            Documents <span className="num ml-1 text-muted-foreground">{d.documents.length}</span>
          </TabsTrigger>
          <TabsTrigger value="timeline">Timeline</TabsTrigger>
          <TabsTrigger value="audit">Audit</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Panel title="Specifications">
            <DetailList
              cols={3}
              items={[
                { label: 'Make', value: v.make },
                { label: 'Model', value: v.model },
                { label: 'Year', value: v.year, mono: true },
                { label: 'Variant', value: v.variant },
                { label: 'Color', value: v.color },
                { label: 'Engine', value: v.engine },
                { label: 'Chassis number', value: v.chassis_number, mono: true },
                { label: 'Registration', value: v.registration_number, mono: true },
                { label: 'Mileage', value: v.mileage ? `${Number(v.mileage).toLocaleString()} km` : null, mono: true },
                { label: 'Transmission', value: v.transmission },
                { label: 'Fuel', value: v.fuel_type },
                { label: 'Location', value: v.location },
                { label: 'Purchase date', value: formatDate(v.purchase_date) },
                {
                  label: 'Container',
                  value: d.container ? (
                    <Link href={`/containers/${d.container.id}`} className="num hover:underline">
                      {d.container.code}
                      {d.container.bl_number ? ` · BL ${d.container.bl_number}` : ''}
                    </Link>
                  ) : null,
                },
                { label: 'Freight share', value: v.freight_share_pct ? `${toDecimal(v.freight_share_pct)}%` : v.container_id ? 'Equal split' : null },
                { label: 'Notes', value: v.notes ? <span className="whitespace-pre-line">{v.notes}</span> : null, full: true },
              ]}
            />
          </Panel>
          <Panel title="Financial summary" description="All amounts in TZS at the rates recorded on each entry">
            <SummaryLine label="Purchase cost" value={formatMoney(v.purchase_tzs)} sub={v.purchase_count > 1 ? `${v.purchase_count} purchase records` : undefined} />
            <SummaryLine label="Allocated container freight" value={formatMoney(v.freight_tzs)} />
            <SummaryLine label="Individual expenses" value={formatMoney(v.expenses_tzs)} />
            {expByCat.map(c => (
              <SummaryLine key={c.name} label={c.name} value={formatMoney(c.amount)} indent tone="muted" />
            ))}
            <SummaryLine label="Total landed cost" value={formatMoney(v.landed_cost_tzs)} strong />
            <div className="my-3 rounded-lg bg-muted/50 px-3 py-1">
              <SummaryLine label="Paid to suppliers" value={formatMoney(sumDecimal([paidPurch, paidExp]))} tone="muted" />
              <SummaryLine label="Still owed on purchase & expenses" value={formatMoney(pendingCosts)} tone={Number(pendingCosts) > 0.5 ? 'neg' : 'muted'} />
            </div>
            {sold ? (
              <>
                <SummaryLine label="Counted sale value" value={formatMoney(v.sale_value_tzs)} />
                <SummaryLine label="Selling expenses" value={formatMoney(v.selling_expenses_tzs)} />
                <SummaryLine
                  label="Realised profit / loss"
                  value={formatMoney(v.profit_tzs, 'TZS', { signed: true })}
                  strong
                  tone={Number(v.profit_tzs) < 0 ? 'neg' : 'pos'}
                  sub={`Margin ${formatPct(v.margin_pct)}`}
                />
              </>
            ) : v.expected_price_tzs ? (
              <>
                <SummaryLine label="Expected selling price" value={formatMoney(v.expected_price_tzs)} />
                <SummaryLine label="Expected profit (estimate)" value={formatMoney(v.expected_profit_tzs, 'TZS', { signed: true })} strong tone="muted" />
              </>
            ) : (
              <p className="pt-2 text-xs text-muted-foreground">Set an expected selling price to see an estimated profit.</p>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="costs" className="space-y-4">
          <Panel
            title="Purchases"
            bodyClassName="p-0"
            aside={<OpenFormButton kind="purchase" label="Add" variant="outline" size="xs" icon={<ShoppingCart />} defaults={{ vehicle_id: v.id }} />}
          >
            <SimpleTable
              rows={d.purchases}
              empty="No purchase recorded yet."
              cols={[
                { header: 'ID', cell: p => <span className="num font-medium">{p.code}</span> },
                { header: 'Date', cell: p => formatDate(p.purchase_date) },
                { header: 'Seller', cell: p => p.supplier_name ?? p.seller_text ?? '—' },
                { header: 'Price', align: 'right', cell: p => <MoneyPair amount={p.amount} currency={p.currency} tzs={p.amount_tzs} rate={p.rate} /> },
                { header: 'Paid', cell: p => <PaymentBadge status={p.payment_status} /> },
                { header: 'Balance', align: 'right', cell: p => <Money value={p.balance_tzs} /> },
                { header: '', cell: p => <OpenFormButton kind="purchase" record={p} variant="ghost" size="icon-sm" /> },
              ]}
            />
          </Panel>
          <Panel
            title="Expenses"
            bodyClassName="p-0"
            aside={<OpenFormButton kind="expense" label="Add" variant="outline" size="xs" icon={<Receipt />} defaults={{ vehicle_id: v.id, scope: 'vehicle' }} />}
          >
            <SimpleTable
              rows={d.expenses}
              empty="No expenses recorded for this vehicle."
              cols={[
                { header: 'ID', cell: e => <span className="num font-medium">{e.code}</span> },
                { header: 'Date', cell: e => formatDate(e.expense_date) },
                { header: 'Category', cell: e => e.category_name },
                { header: 'Description', cell: e => <span className="block max-w-xs truncate">{e.description ?? '—'}</span> },
                { header: 'Amount', align: 'right', cell: e => <MoneyPair amount={e.amount} currency={e.currency} tzs={e.amount_tzs} rate={e.rate} /> },
                { header: 'Paid', cell: e => <PaymentBadge status={e.payment_status} /> },
                { header: '', cell: e => <OpenFormButton kind="expense" record={e} variant="ghost" size="icon-sm" /> },
              ]}
              footer={
                d.expenses.length ? (
                  <tr>
                    <td className="px-3 py-2 text-xs text-muted-foreground" colSpan={4}>
                      Total
                    </td>
                    <td className="num px-3 py-2 text-right">{formatMoney(v.expenses_tzs)}</td>
                    <td colSpan={2} />
                  </tr>
                ) : null
              }
            />
          </Panel>
        </TabsContent>

        <TabsContent value="sale" className="space-y-4">
          <Panel title="Sales" bodyClassName="p-0">
            <SimpleTable
              rows={d.sales}
              empty="Not sold yet."
              cols={[
                { header: 'Sale', cell: s => <Link href={`/sales/${s.id}`} className="num font-medium hover:underline">{s.code}</Link> },
                { header: 'Date', cell: s => formatDate(s.sale_date) },
                { header: 'Buyer', cell: s => s.buyer_name ?? '—' },
                { header: 'Status', cell: s => <SaleStatusBadge status={s.status} /> },
                { header: 'Net price', align: 'right', cell: s => <Money value={s.net_price_tzs} /> },
                { header: 'Received', align: 'right', cell: s => <Money value={s.received_tzs} tone="pos" /> },
                { header: 'Balance', align: 'right', cell: s => <Money value={s.balance_tzs} /> },
              ]}
            />
          </Panel>
          <Panel title="All payments for this vehicle" bodyClassName="p-0">
            <SimpleTable
              rows={d.payments}
              empty="No payments linked to this vehicle."
              cols={[
                { header: 'Ref', cell: p => <span className="num font-medium">{p.code}</span> },
                { header: 'Date', cell: p => formatDate(p.payment_date) },
                { header: 'In / out', cell: p => <DirectionBadge direction={p.direction} /> },
                { header: 'Type', cell: p => paymentTypeLabel(p.payment_type) },
                { header: 'Paid to / from', cell: p => p.counterparty ?? '—' },
                { header: 'Amount', align: 'right', cell: p => <MoneyPair amount={p.amount} currency={p.currency} tzs={p.amount_tzs} /> },
                { header: '', cell: p => <OpenFormButton kind="payment" record={p} variant="ghost" size="icon-sm" /> },
              ]}
            />
          </Panel>
        </TabsContent>

        <TabsContent value="docs">
          <Panel title="Photos & documents" description="Auction sheet, inspection, export, BL, insurance, customs, repairs…">
            <DocumentsPanel entityType="vehicle" entityId={v.id} docs={d.documents as never} />
          </Panel>
        </TabsContent>

        <TabsContent value="timeline">
          <Panel title="Status timeline">
            <Timeline
              items={d.history.map(h => ({
                title: h.old_status ? (
                  <>
                    {h.old_status} → <span className="font-medium">{h.new_status}</span>
                  </>
                ) : (
                  <>
                    Created as <span className="font-medium">{h.new_status}</span>
                  </>
                ),
                meta: `${formatDateTime(h.created_at)} · ${timeAgo(h.created_at)}${h.full_name || h.email ? ` · ${h.full_name ?? h.email}` : ''}`,
                body: h.notes,
              }))}
            />
          </Panel>
        </TabsContent>

        <TabsContent value="audit">
          <Panel title="Change history" description="Every create, edit and archive of this vehicle and its money records" bodyClassName="p-0">
            <SimpleTable
              rows={d.audit}
              empty="No changes recorded."
              cols={[
                { header: 'When', cell: a => <span className="num text-muted-foreground">{formatDateTime(a.created_at)}</span> },
                { header: 'Action', cell: a => <Pill color={a.action === 'create' ? 'emerald' : a.action === 'archive' ? 'rose' : 'sky'}>{a.action}</Pill> },
                { header: 'Record', cell: a => <span className="num">{a.entity_code ?? a.entity_type}</span> },
                { header: 'Changed', cell: a => <AuditDiff before={a.before_data} after={a.after_data} /> },
                { header: 'By', cell: a => a.actor_email ?? 'System' },
              ]}
            />
          </Panel>
        </TabsContent>
      </Tabs>

      <div className="no-print mt-8 flex justify-end border-t pt-4">
        <ArchiveButton
          kind="vehicle"
          id={v.id}
          label={`${v.code}`}
          description="The vehicle and its purchases, expenses and sales are hidden from lists and totals. The audit log keeps a full record."
          redirectTo="/vehicles"
        />
      </div>
    </div>
  )
}
