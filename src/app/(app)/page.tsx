import Link from 'next/link'
import {
  CarFront,
  PackageOpen,
  BadgeDollarSign,
  Ship,
  Coins,
  Wallet,
  TriangleAlert,
  TrendingUp,
  TrendingDown,
  ArrowDownLeft,
  ArrowUpRight,
  Landmark,
  Upload,
  CircleCheck,
  Clock,
  Receipt,
} from 'lucide-react'
import { getDashboard, hasAnyData } from '@/lib/data'
import { resolveRange } from '@/lib/range'
import { formatCompact, formatDate, formatMoney, timeAgo } from '@/lib/format'
import { paymentTypeLabel } from '@/lib/constants'
import { KpiCard, Panel, SectionTitle } from '@/components/dashboard/kpi'
import { CostBreakdownChart, JpyFundingChart, MonthlyChart, SalesVsCostChart, SimpleBars, StatusChart } from '@/components/dashboard/charts'
import { DateRangeFilter } from '@/components/dashboard/date-range'
import { PageHeader, StatusBadge, EmptyState } from '@/components/common'
import { OpenFormButton } from '@/components/open-form-button'
import { Button } from '@/components/ui/button'

export const metadata = { title: 'Dashboard' }

type SP = Promise<{ range?: string; from?: string; to?: string }>

function Onboarding() {
  const steps = [
    { kind: 'container' as const, label: 'Add a container', text: 'Enter its total freight once.' },
    { kind: 'vehicle' as const, label: 'Add vehicles', text: 'Link them to the container.' },
    { kind: 'purchase' as const, label: 'Record purchases', text: 'Buying price + actual rate.' },
    { kind: 'investment' as const, label: 'Record investment', text: 'PKR sent, JPY received.' },
  ]
  return (
    <div className="mb-8 overflow-hidden rounded-2xl border bg-card shadow-xs">
      <div className="grid gap-6 p-6 xl:grid-cols-[1fr_1.4fr] lg:p-8">
        <div className="space-y-3">
          <span className="inline-flex rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-brand-foreground dark:text-brand">
            Getting started
          </span>
          <h2 className="text-xl font-semibold tracking-tight">Move your business off the spreadsheet</h2>
          <p className="text-sm text-muted-foreground">
            Import the Excel tracker in one go, or start entering records. Every figure below fills in automatically.
          </p>
          <Button asChild>
            <Link href="/import">
              <Upload /> Import Excel workbook
            </Link>
          </Button>
        </div>
        <ol className="grid gap-2 md:grid-cols-2">
          {steps.map((s, i) => (
            <li key={s.kind} className="flex items-start gap-3 rounded-xl border bg-background p-3">
              <span className="num grid size-6 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">{s.label}</div>
                <div className="text-xs text-muted-foreground">{s.text}</div>
              </div>
              <OpenFormButton kind={s.kind} variant="outline" size="xs" label="Add" />
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}

export default async function DashboardPage({ searchParams }: { searchParams: SP }) {
  const range = resolveRange(await searchParams)
  const [d, any] = await Promise.all([getDashboard(range.from, range.to), hasAnyData()])
  const { kpis: k } = d
  const filtered = range.preset !== 'all'
  const periodNote = filtered ? ` (${range.label})` : ''

  return (
    <div className="page-in space-y-8">
      <PageHeader
        title="Dashboard"
        description={
          filtered
            ? `Showing money movements for ${range.label}. Stock figures are as of today.`
            : 'Live figures from every vehicle, container, purchase, expense, sale and payment.'
        }
        actions={<DateRangeFilter preset={range.preset} from={range.from} to={range.to} />}
      />

      {!any && <Onboarding />}

      {(k.checks.needsAttention > 0 || Math.abs(k.checks.unlinkedCosts) >= 1) && (
        <Link
          href="/needs-attention"
          className="flex items-center gap-3 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm transition-colors hover:border-warning/50"
        >
          <TriangleAlert className="size-4 shrink-0 text-warning" />
          <span className="min-w-0 flex-1">
            <span className="font-medium">
              {k.checks.needsAttention} data issue{k.checks.needsAttention === 1 ? ' needs' : 's need'} attention
            </span>
            {Math.abs(k.checks.unlinkedCosts) >= 1 && (
              <span className="text-muted-foreground"> · {formatMoney(k.checks.unlinkedCosts)} of costs not linked to a vehicle</span>
            )}
          </span>
          <span className="text-xs font-medium">Review →</span>
        </Link>
      )}

      {/* Headline */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          emphasis
          label={`Total sales${periodNote}`}
          value={formatMoney(k.sales.total)}
          sub={`${k.sales.soldCount} vehicle${k.sales.soldCount === 1 ? '' : 's'} sold`}
          icon={BadgeDollarSign}
          tone="brand"
          href="/sales"
          info="Selling price minus discount of completed sales. Reserved and cancelled sales are not counted."
        />
        <KpiCard
          emphasis
          label="Profit / loss on sold vehicles"
          value={formatMoney(k.sales.profit, 'TZS', { signed: true })}
          tone={k.sales.profit < 0 ? 'neg' : k.sales.profit > 0 ? 'pos' : undefined}
          icon={k.sales.profit < 0 ? TrendingDown : TrendingUp}
          sub={`Gains ${formatCompact(k.sales.gains)} · Losses ${formatCompact(k.sales.losses)}`}
          info="Counted sale value − selling expenses − landed cost, for vehicles with a completed sale in the period."
        />
        <KpiCard
          emphasis
          label="Profit after general expenses"
          value={formatMoney(k.sales.profitAfterGeneral, 'TZS', { signed: true })}
          tone={k.sales.profitAfterGeneral < 0 ? 'neg' : k.sales.profitAfterGeneral > 0 ? 'pos' : undefined}
          icon={Landmark}
          sub={`General expenses ${formatCompact(k.sales.generalExpenses, 'TZS')}`}
          info="Profit / loss on sold vehicles minus general business expenses (rent, salaries…). General expenses are never part of landed cost."
        />
        <KpiCard
          emphasis
          label="Stock value at landed cost"
          value={formatMoney(k.sales.stockValue)}
          sub={`${k.vehicles.inStock} unsold vehicle${k.vehicles.inStock === 1 ? '' : 's'} · as of today`}
          icon={PackageOpen}
          href="/vehicles"
          info="Total landed cost of vehicles that do not yet have a completed sale."
        />
      </section>

      {/* Vehicles */}
      <section>
        <SectionTitle>Vehicles</SectionTitle>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          <KpiCard label="Total vehicles" value={k.vehicles.total} icon={CarFront} href="/vehicles" />
          <KpiCard label="In stock" value={k.vehicles.inStock} sub="Total − sold" href="/vehicles" />
          <KpiCard label="Sold" value={k.vehicles.sold} href="/sales" />
          <KpiCard label="In transit" value={k.vehicles.inTransit} icon={Ship} sub="Status flagged as in transit" />
          <KpiCard label="Reserved" value={k.vehicles.reserved} sub="Reserved sales" href="/sales" />
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Panel title="Sales, costs & profit by month" description={filtered ? range.label : 'Last 12 months'} className="xl:col-span-2">
          <MonthlyChart data={d.monthly} />
        </Panel>
        <Panel title="Vehicles by status" aside={<Link href="/vehicles" className="text-xs text-muted-foreground hover:text-foreground">View all</Link>}>
          <StatusChart data={d.statusCounts} />
          {d.longInStock > 0 && (
            <p className="mt-4 flex items-center gap-1.5 rounded-lg bg-warning-soft px-2.5 py-1.5 text-xs text-warning">
              <Clock className="size-3.5" /> {d.longInStock} vehicle{d.longInStock === 1 ? '' : 's'} in stock longer than{' '}
              {d.settings.long_in_stock_days} days
            </p>
          )}
        </Panel>
      </section>

      {/* Costs */}
      <section>
        <SectionTitle>Costs (TZS){periodNote}</SectionTitle>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <KpiCard label="Purchase costs" value={formatMoney(k.costs.purchases)} href="/purchases" info="Buying price × the rate recorded on each purchase." />
          <KpiCard label="Freight (containers)" value={formatMoney(k.costs.freight)} href="/containers" info="Total container freight, split across vehicles automatically." />
          <KpiCard label="Individual vehicle expenses" value={formatMoney(k.costs.vehicleExpenses)} href="/expenses" />
          <KpiCard
            label="Total landed cost"
            value={formatMoney(k.costs.landed)}
            info="Purchase costs + container freight + vehicle expenses."
            tone="brand"
            icon={Receipt}
          />
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Panel title="Landed cost breakdown" description="Buying price, freight and every vehicle expense category">
          <CostBreakdownChart data={d.costBreakdown} />
        </Panel>
        <Panel title="Sales vs cost">
          <SalesVsCostChart landedSold={k.sales.landedSold} sales={k.sales.total} profit={k.sales.profit} stock={k.sales.stockValue} />
        </Panel>
      </section>

      {/* Investment */}
      <section>
        <SectionTitle aside={<Link href="/investments" className="text-xs text-muted-foreground hover:text-foreground">Open JPY wallet →</Link>}>
          Investment & currency (PKR → JPY){periodNote}
        </SectionTitle>
        <div className="grid gap-4 2xl:grid-cols-[1.3fr_1fr]">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <KpiCard label="Investment sent" value={formatMoney(k.investment.pkrSent, 'PKR')} />
            <KpiCard label="PKR converted (net)" value={formatMoney(k.investment.pkrConverted, 'PKR')} sub="After bank charges" />
            <KpiCard label="JPY received" value={formatMoney(k.investment.jpyReceived, 'JPY')} />
            <KpiCard label="JPY spent" value={formatMoney(k.investment.jpySpent, 'JPY')} sub="Money-out payments in JPY" />
            <KpiCard
              label="Remaining JPY balance"
              value={formatMoney(k.investment.jpyRemaining, 'JPY')}
              tone={k.investment.jpyRemaining < 0 ? 'neg' : 'pos'}
              icon={Coins}
              sub="All time, after fees"
              className="col-span-2"
              info="Net JPY available from all conversions − all JPY money-out payments."
            />
            <KpiCard label="Bank fees (PKR)" value={formatMoney(k.investment.bankFeesPkr, 'PKR')} />
            <KpiCard label="Conversion charges" value={formatMoney(k.investment.conversionJpy, 'JPY')} sub={`Total fees ≈ ${formatMoney(k.investment.feesPkr, 'PKR')}`} />
          </div>
          <Panel title="JPY funding">
            <JpyFundingChart
              received={k.investment.jpyReceived}
              charges={k.investment.conversionJpy}
              spent={k.investment.jpySpent}
              remaining={k.investment.jpyRemaining}
            />
          </Panel>
        </div>
      </section>

      {/* Cash */}
      <section>
        <SectionTitle>Payments & balances (TZS){periodNote}</SectionTitle>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <KpiCard label="Cash received" value={formatMoney(k.cash.in)} icon={ArrowDownLeft} tone="pos" href="/payments" info="Sum of money-in payments. Sales value is not cash until it is received." />
          <KpiCard label="Cash paid" value={formatMoney(k.cash.out)} icon={ArrowUpRight} tone="neg" href="/payments" sub={`Net ${formatMoney(k.cash.net, 'TZS', { signed: true })}`} />
          <KpiCard
            label="Outstanding from customers"
            value={formatMoney(k.cash.customerOutstanding)}
            icon={Wallet}
            href="/buyers"
            info="Completed sales value − customer payments received. As of today."
          />
          <KpiCard
            label="Outstanding to suppliers"
            value={formatMoney(k.cash.supplierOutstanding)}
            href="/suppliers"
            info="Purchases + vehicle expenses + container freight not yet covered by linked payments. Negative = paid in advance. As of today."
          />
        </div>
      </section>

      {/* Widgets */}
      <section className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Panel title="Customers owing" bodyClassName="p-0" aside={<Link href="/sales" className="text-xs text-muted-foreground hover:text-foreground">Sales</Link>}>
          {d.outstandingSales.length ? (
            <ul className="divide-y">
              {d.outstandingSales.map(s => (
                <li key={s.id}>
                  <Link href={`/sales/${s.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/40">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{s.buyer_name ?? 'No buyer'}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {s.vehicle_code} · {s.vehicle_name}
                      </div>
                    </div>
                    <span className="num text-sm font-medium text-negative">{formatMoney(s.balance_tzs)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={CircleCheck} title="Nothing outstanding" description="All completed sales are fully paid." className="py-8" />
          )}
        </Panel>
        <Panel title="Unpaid supplier balances" bodyClassName="p-0">
          {d.unpaidPayables.length ? (
            <ul className="divide-y">
              {d.unpaidPayables.map(p => (
                <li key={p.kind + p.id} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">
                      <span className="num">{p.code}</span> <span className="text-muted-foreground">· {p.label}</span>
                    </div>
                    <div className="truncate text-xs text-muted-foreground">{p.supplier_name ?? 'No supplier'}</div>
                  </div>
                  <span className="num text-sm font-medium">{formatMoney(p.balance_tzs)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={CircleCheck} title="No unpaid balances" description="Link payments to purchases, expenses and freight to track this." className="py-8" />
          )}
        </Panel>
        <Panel title="General expenses by category" description={range.label}>
          <SimpleBars data={d.generalByCat} />
        </Panel>
        <Panel title="Recent payments" bodyClassName="p-0" aside={<Link href="/payments" className="text-xs text-muted-foreground hover:text-foreground">All</Link>}>
          {d.recentPayments.length ? (
            <ul className="divide-y">
              {d.recentPayments.map(p => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className={`grid size-7 shrink-0 place-items-center rounded-full ${p.direction === 'in' ? 'bg-positive-soft text-positive' : 'bg-negative-soft text-negative'}`}>
                    {p.direction === 'in' ? <ArrowDownLeft className="size-3.5" /> : <ArrowUpRight className="size-3.5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm">{p.counterparty ?? paymentTypeLabel(p.payment_type)}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {formatDate(p.payment_date)} · {paymentTypeLabel(p.payment_type)}
                      {p.vehicle_code ? ` · ${p.vehicle_code}` : ''}
                    </div>
                  </div>
                  <span className="num text-sm font-medium">{formatMoney(p.amount, p.currency)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={Wallet} title="No payments yet" className="py-8" action={<OpenFormButton kind="payment" label="Record payment" variant="outline" />} />
          )}
        </Panel>
        <Panel title="Reservations" bodyClassName="p-0">
          {d.reservations.length ? (
            <ul className="divide-y">
              {d.reservations.map(r => (
                <li key={r.id}>
                  <Link href={`/sales/${r.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/40">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{r.vehicle_code} · {r.vehicle_name}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {r.buyer_name ?? 'No buyer'} · since {formatDate(r.sale_date)}
                      </div>
                    </div>
                    <span className="num text-xs text-muted-foreground">Deposit {formatMoney(r.received_tzs)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No reserved vehicles" className="py-8" />
          )}
        </Panel>
        <Panel title="Recent status changes" bodyClassName="p-0">
          {d.recentStatus.length ? (
            <ul className="divide-y">
              {d.recentStatus.map((h, i) => (
                <li key={i}>
                  <Link href={`/vehicles/${h.vehicle_id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/40">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {h.code} <span className="font-normal text-muted-foreground">· {h.make} {h.model}</span>
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {h.old_status} → <span className="text-foreground">{h.new_status}</span>
                      </div>
                    </div>
                    <span className="text-xs text-muted-foreground">{timeAgo(h.created_at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : d.recentVehicles.length ? (
            <ul className="divide-y">
              {d.recentVehicles.map(v => (
                <li key={v.id}>
                  <Link href={`/vehicles/${v.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/40">
                    <div className="min-w-0 flex-1 truncate text-sm">
                      <span className="num font-medium">{v.code}</span> {v.make} {v.model} {v.year}
                    </div>
                    <StatusBadge status={v.status} color={v.status_color} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No vehicles yet" className="py-8" />
          )}
        </Panel>
      </section>
    </div>
  )
}
