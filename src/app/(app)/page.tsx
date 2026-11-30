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
    { kind: 'container' as const, label: 'Add a container', text: 'Enter the shipping cost once.' },
    { kind: 'vehicle' as const, label: 'Add cars', text: 'Put them in the container.' },
    { kind: 'purchase' as const, label: 'Record purchases', text: 'Car price and exchange rate.' },
    { kind: 'investment' as const, label: 'Record money sent', text: 'Rupees sent, Yen received.' },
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
            Upload your Excel sheet in one go, or start adding cars. All the numbers below fill in by themselves.
          </p>
          <Button asChild>
            <Link href="/import">
              <Upload /> Upload Excel sheet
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
            ? `Showing money for ${range.label}. Car counts are as of today.`
            : 'A quick look at your whole business: cars, money in, money out and profit.'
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
              {k.checks.needsAttention} thing{k.checks.needsAttention === 1 ? ' needs' : 's need'} checking
            </span>
            {Math.abs(k.checks.unlinkedCosts) >= 1 && (
              <span className="text-muted-foreground"> · {formatMoney(k.checks.unlinkedCosts)} of costs not linked to any car</span>
            )}
          </span>
          <span className="text-xs font-medium">Check now →</span>
        </Link>
      )}

      {/* Headline */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          emphasis
          label={`Total sales${periodNote}`}
          value={formatMoney(k.sales.total)}
          sub={`${k.sales.soldCount} car${k.sales.soldCount === 1 ? '' : 's'} sold`}
          icon={BadgeDollarSign}
          tone="brand"
          href="/sales"
          info="Money from cars sold (after any discount). Reserved or cancelled sales are not counted."
        />
        <KpiCard
          emphasis
          label="Profit on cars sold"
          value={formatMoney(k.sales.profit, 'TZS', { signed: true })}
          tone={k.sales.profit < 0 ? 'neg' : k.sales.profit > 0 ? 'pos' : undefined}
          icon={k.sales.profit < 0 ? TrendingDown : TrendingUp}
          sub={`Made ${formatCompact(k.sales.gains)} · Lost ${formatCompact(k.sales.losses)}`}
          info="Selling price minus everything the car cost you (buying, shipping, repairs and selling costs)."
        />
        <KpiCard
          emphasis
          label="Final profit (after office costs)"
          value={formatMoney(k.sales.profitAfterGeneral, 'TZS', { signed: true })}
          tone={k.sales.profitAfterGeneral < 0 ? 'neg' : k.sales.profitAfterGeneral > 0 ? 'pos' : undefined}
          icon={Landmark}
          sub={`Office costs ${formatCompact(k.sales.generalExpenses, 'TZS')}`}
          info="Profit on cars sold minus office and running costs like rent and salaries. This is what the business really earned."
        />
        <KpiCard
          emphasis
          label="Value of unsold cars"
          value={formatMoney(k.sales.stockValue)}
          sub={`${k.vehicles.inStock} car${k.vehicles.inStock === 1 ? '' : 's'} not sold yet · today`}
          icon={PackageOpen}
          href="/vehicles"
          info="What you paid in total (buying, shipping, repairs) for cars that are not sold yet."
        />
      </section>

      {/* Vehicles */}
      <section>
        <SectionTitle>Cars</SectionTitle>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          <KpiCard label="All cars" value={k.vehicles.total} icon={CarFront} href="/vehicles" />
          <KpiCard label="Not sold yet" value={k.vehicles.inStock} sub="Still with you" href="/vehicles" />
          <KpiCard label="Sold" value={k.vehicles.sold} href="/sales" />
          <KpiCard label="In transit" value={k.vehicles.inTransit} icon={Ship} sub="On the way" />
          <KpiCard label="Reserved" value={k.vehicles.reserved} sub="Held for a customer" href="/sales" />
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Panel title="Money each month" description={filtered ? range.label : 'Last 12 months'} className="xl:col-span-2">
          <MonthlyChart data={d.monthly} />
        </Panel>
        <Panel title="Where your cars are" aside={<Link href="/vehicles" className="text-xs text-muted-foreground hover:text-foreground">View all</Link>}>
          <StatusChart data={d.statusCounts} />
          {d.longInStock > 0 && (
            <p className="mt-4 flex items-center gap-1.5 rounded-lg bg-warning-soft px-2.5 py-1.5 text-xs text-warning">
              <Clock className="size-3.5" /> {d.longInStock} car{d.longInStock === 1 ? '' : 's'} not sold for more than{' '}
              {d.settings.long_in_stock_days} days
            </p>
          )}
        </Panel>
      </section>

      {/* Costs */}
      <section>
        <SectionTitle>What you spent on cars (TZS){periodNote}</SectionTitle>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <KpiCard label="Buying cars" value={formatMoney(k.costs.purchases)} href="/purchases" info="Price paid for the cars, changed to TZS at the rate you entered." />
          <KpiCard label="Shipping" value={formatMoney(k.costs.freight)} href="/containers" info="Container shipping costs. Shared between the cars in each container automatically." />
          <KpiCard label="Repairs & other car costs" info="Money spent on a single car, like repairs, port fees or transport." value={formatMoney(k.costs.vehicleExpenses)} href="/expenses" />
          <KpiCard
            label="Total cost of cars"
            value={formatMoney(k.costs.landed)}
            info="Buying + shipping + repairs and other car costs."
            tone="brand"
            icon={Receipt}
          />
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Panel title="Where the money went" description="Buying, shipping and every kind of car cost">
          <CostBreakdownChart data={d.costBreakdown} />
        </Panel>
        <Panel title="Sold vs spent">
          <SalesVsCostChart landedSold={k.sales.landedSold} sales={k.sales.total} profit={k.sales.profit} stock={k.sales.stockValue} />
        </Panel>
      </section>

      {/* Investment */}
      <section>
        <SectionTitle aside={<Link href="/investments" className="text-xs text-muted-foreground hover:text-foreground">Open Yen wallet →</Link>}>
          Money sent to Japan (Rupees to Yen){periodNote}
        </SectionTitle>
        <div className="grid gap-4 2xl:grid-cols-[1.3fr_1fr]">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <KpiCard label="Rupees sent" value={formatMoney(k.investment.pkrSent, 'PKR')} />
            <KpiCard label="Rupees changed to Yen" value={formatMoney(k.investment.pkrConverted, 'PKR')} sub="After bank fees" />
            <KpiCard label="Yen received" value={formatMoney(k.investment.jpyReceived, 'JPY')} />
            <KpiCard label="Yen spent" value={formatMoney(k.investment.jpySpent, 'JPY')} sub="Payments made in Yen" />
            <KpiCard
              label="Yen left to spend"
              value={formatMoney(k.investment.jpyRemaining, 'JPY')}
              tone={k.investment.jpyRemaining < 0 ? 'neg' : 'pos'}
              icon={Coins}
              sub="All time, after fees"
              className="col-span-2"
              info="All Yen you received, minus all Yen you have paid out."
            />
            <KpiCard label="Bank fees (Rupees)" value={formatMoney(k.investment.bankFeesPkr, 'PKR')} />
            <KpiCard label="Exchange fees" value={formatMoney(k.investment.conversionJpy, 'JPY')} sub={`All fees about ${formatMoney(k.investment.feesPkr, 'PKR')}`} />
          </div>
          <Panel title="Yen in and out">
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
        <SectionTitle>Money in & out (TZS){periodNote}</SectionTitle>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <KpiCard label="Money received" value={formatMoney(k.cash.in)} icon={ArrowDownLeft} tone="pos" href="/payments" info="All payments you got. A sale only counts here once the customer actually pays." />
          <KpiCard label="Money paid out" value={formatMoney(k.cash.out)} icon={ArrowUpRight} tone="neg" href="/payments" sub={`Difference ${formatMoney(k.cash.net, 'TZS', { signed: true })}`} />
          <KpiCard
            label="Customers still owe you"
            value={formatMoney(k.cash.customerOutstanding)}
            icon={Wallet}
            href="/buyers"
            info="Money customers have not paid yet for cars they bought. As of today."
          />
          <KpiCard
            label="You still owe suppliers"
            value={formatMoney(k.cash.supplierOutstanding)}
            href="/suppliers"
            info="Money you have not paid yet for cars, shipping and repairs. A minus number means you paid in advance. As of today."
          />
        </div>
      </section>

      {/* Widgets */}
      <section className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Panel title="Customers who owe you" bodyClassName="p-0" aside={<Link href="/sales" className="text-xs text-muted-foreground hover:text-foreground">Sales</Link>}>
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
            <EmptyState icon={CircleCheck} title="Nobody owes you" description="All sold cars are fully paid." className="py-8" />
          )}
        </Panel>
        <Panel title="Suppliers you still owe" bodyClassName="p-0">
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
            <EmptyState icon={CircleCheck} title="Nothing to pay" description="When you record a payment, pick what it was for so it shows here." className="py-8" />
          )}
        </Panel>
        <Panel title="Office & running costs" description={range.label}>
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
        <Panel title="Reserved cars" bodyClassName="p-0">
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
                    <span className="num text-xs text-muted-foreground">Paid so far {formatMoney(r.received_tzs)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No reserved cars" className="py-8" />
          )}
        </Panel>
        <Panel title="Latest car updates" bodyClassName="p-0">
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
            <EmptyState title="No cars yet" className="py-8" />
          )}
        </Panel>
      </section>
    </div>
  )
}
