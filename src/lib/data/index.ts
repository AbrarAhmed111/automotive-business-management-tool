import 'server-only'
import { cache } from 'react'
import { query, one, type Row } from '@/lib/db'

// ---------------------------------------------------------------------------
// Settings & lists
// ---------------------------------------------------------------------------
export type Settings = {
  business_name: string
  address: string | null
  phone: string | null
  email: string | null
  reporting_currency: string
  timezone: string
  default_rates: Record<string, string>
  long_in_stock_days: number
}

export const getSettings = cache(async () => (await one<Settings>(`select * from business_settings where id = 1`))!)

export const getLists = cache(async () => {
  const [statuses, categories, lookups] = await Promise.all([
    query<{ name: string; sort: number; is_in_transit: boolean; is_system: boolean; is_active: boolean; color: string; used: number }>(
      `select s.*, (select count(*)::int from vehicles v where v.status = s.name and v.archived_at is null) used
         from vehicle_statuses s order by sort, name`,
    ),
    query<{ id: string; name: string; type: 'vehicle' | 'general'; sort: number; is_system: boolean; is_active: boolean; used: number }>(
      `select c.*, (select count(*)::int from expenses e where e.category_id = c.id) used
         from expense_categories c order by type desc, sort, name`,
    ),
    query<{ id: string; kind: string; value: string; sort: number; is_active: boolean; is_system: boolean }>(
      `select * from lookups order by kind, sort, value`,
    ),
  ])
  const byKind = (k: string) => lookups.filter(l => l.kind === k)
  return {
    statuses,
    categories,
    lookups,
    vehicleSources: byKind('vehicle_source'),
    purchaseSources: byKind('purchase_source'),
    paymentMethods: byKind('payment_method'),
    supplierTypes: byKind('supplier_type'),
  }
})

// ---------------------------------------------------------------------------
// Form options (loaded once by the client form host, refreshed after saves)
// ---------------------------------------------------------------------------
export async function getFormOptions() {
  const [lists, settings, vehicles, containers, suppliers, buyers, purchases, expenses, sales] = await Promise.all([
    getLists(),
    getSettings(),
    query(
      `select id, code, make, model, year, status, container_id, chassis_number, sale_status, sale_id,
              landed_cost_tzs, expected_price_tzs, freight_share_pct,
              trim(make || ' ' || model || coalesce(' ' || year, '')) as label
         from v_vehicles order by code desc`,
    ),
    query(`select id, code, shipping_company, bl_number, freight_currency, freight_amount, freight_tzs, balance_tzs, payment_status, vehicle_count
             from v_containers order by code desc`),
    query(`select id, code, name, supplier_type from suppliers where archived_at is null and is_active order by name`),
    query(`select id, code, full_name, phone from buyers where archived_at is null order by full_name`),
    query(`select id, code, vehicle_id, vehicle_code, vehicle_name, supplier_id, currency, amount, amount_tzs, balance_tzs, payment_status
             from v_purchases order by code desc`),
    query(`select id, code, vehicle_id, vehicle_code, category_name, category_type, description, supplier_id, currency, amount,
                  amount_tzs, balance_tzs, payment_status
             from v_expenses order by code desc`),
    query(`select id, code, vehicle_id, vehicle_code, vehicle_name, buyer_id, buyer_name, status, net_price_tzs, received_tzs, balance_tzs
             from v_sales where status <> 'cancelled' order by code desc`),
  ])
  return {
    statuses: lists.statuses.filter(s => s.is_active).map(s => ({ name: s.name, color: s.color })),
    categories: lists.categories.filter(c => c.is_active).map(c => ({ id: c.id, name: c.name, type: c.type })),
    vehicleSources: lists.vehicleSources.filter(l => l.is_active).map(l => l.value),
    purchaseSources: lists.purchaseSources.filter(l => l.is_active).map(l => l.value),
    paymentMethods: lists.paymentMethods.filter(l => l.is_active).map(l => l.value),
    supplierTypes: lists.supplierTypes.filter(l => l.is_active).map(l => l.value),
    defaultRates: settings.default_rates ?? {},
    vehicles,
    containers,
    suppliers,
    buyers,
    purchases,
    expenses,
    sales,
  }
}
export type FormOptions = Awaited<ReturnType<typeof getFormOptions>>

// ---------------------------------------------------------------------------
// Lists
// ---------------------------------------------------------------------------
export const listVehicles = () => query(`select * from v_vehicles order by code desc`)
export const listContainers = () => query(`select * from v_containers order by coalesce(shipment_date, created_at::date) desc, code desc`)
export const listPurchases = () => query(`select * from v_purchases order by coalesce(purchase_date, created_at::date) desc, code desc`)
export const listExpenses = () => query(`select * from v_expenses order by coalesce(expense_date, created_at::date) desc, code desc`)
export const listInvestments = () => query(`select * from investments where archived_at is null order by txn_date desc nulls last, code desc`)
export const jpyLedger = () => query(`select * from v_jpy_ledger order by entry_date desc nulls last, created_at desc`)
export const listSales = () => query(`select * from v_sales order by coalesce(sale_date, created_at::date) desc, code desc`)
export const listPayments = () =>
  query(`select p.*, v.code as vehicle_code, c.code as container_code, s.name as supplier_name, b.full_name as buyer_name,
                coalesce(pur.code, ex.code, ct.code, sl.code) as related_code
           from payments p
           left join vehicles v on v.id = p.vehicle_id
           left join containers c on c.id = p.container_id
           left join suppliers s on s.id = p.supplier_id
           left join buyers b on b.id = p.buyer_id
           left join vehicle_purchases pur on p.related_type = 'purchase' and pur.id = p.related_id
           left join expenses ex on p.related_type = 'expense' and ex.id = p.related_id
           left join containers ct on p.related_type = 'container' and ct.id = p.related_id
           left join sales sl on p.related_type = 'sale' and sl.id = p.related_id
          where p.archived_at is null
          order by p.payment_date desc, p.created_at desc`)

export const listBuyers = () =>
  query(`select b.*,
                coalesce(st.sales_count, 0) as sales_count,
                coalesce(st.total_tzs, 0) as total_tzs,
                coalesce(st.received_tzs, 0) as received_tzs,
                coalesce(st.balance_tzs, 0) as balance_tzs,
                st.last_sale
           from buyers b
           left join lateral (
             select count(*)::int sales_count, sum(counted_value_tzs) total_tzs, sum(received_tzs) received_tzs,
                    sum(balance_tzs) balance_tzs, max(sale_date) last_sale
               from v_sales s where s.buyer_id = b.id and s.status <> 'cancelled'
           ) st on true
          where b.archived_at is null order by b.full_name`)

export const listSuppliers = () =>
  query(`select s.*, sb.billed_tzs, sb.paid_tzs, sb.balance_tzs, sb.record_count
           from suppliers s join v_supplier_balances sb on sb.supplier_id = s.id
          where s.archived_at is null order by s.name`)

export const needsAttention = () =>
  query<{ severity: string; entity_type: string; entity_id: string; code: string; message: string }>(
    `select * from v_needs_attention
      order by case severity when 'error' then 0 when 'warning' then 1 else 2 end, entity_type, code`,
  )

export const attentionCount = cache(async () => {
  const r = await one<{ n: number }>(`select count(*)::int n from v_needs_attention where severity <> 'info'`)
  return r?.n ?? 0
})

export const auditLogs = (limit = 300) =>
  query(`select a.*, p.email as actor_email, p.full_name as actor_name
           from audit_logs a left join profiles p on p.id = a.actor_id
          order by a.created_at desc limit $1`, [limit])

// ---------------------------------------------------------------------------
// Details
// ---------------------------------------------------------------------------
export async function getVehicle(id: string) {
  const v = await one(`select * from v_vehicles where id = $1`, [id])
  if (!v) return null
  const [purchases, expenses, sales, payments, documents, history, audit] = await Promise.all([
    query(`select * from v_purchases where vehicle_id = $1 order by purchase_date nulls last, code`, [id]),
    query(`select * from v_expenses where vehicle_id = $1 order by expense_date nulls last, code`, [id]),
    query(`select * from v_sales where vehicle_id = $1 order by created_at desc`, [id]),
    query(`select * from payments where vehicle_id = $1 and archived_at is null order by payment_date desc, created_at desc`, [id]),
    listDocuments('vehicle', id),
    query(`select h.*, p.full_name, p.email from vehicle_status_history h left join profiles p on p.id = h.changed_by
            where vehicle_id = $1 order by created_at desc`, [id]),
    query(`select a.*, p.email as actor_email from audit_logs a left join profiles p on p.id = a.actor_id
            where (a.entity_type = 'vehicles' and a.entity_id = $1)
               or (a.entity_type in ('vehicle_purchases','expenses','sales','payments') and (a.after_data->>'vehicle_id' = $1::text or a.before_data->>'vehicle_id' = $1::text))
            order by a.created_at desc limit 100`, [id]),
  ])
  let container: Row | null = null
  if (v.container_id) container = await one(`select * from v_containers where id = $1`, [v.container_id])
  return { vehicle: v, purchases, expenses, sales, payments, documents, history, audit, container }
}

export async function getContainer(id: string) {
  const c = await one(`select * from v_containers where id = $1`, [id])
  if (!c) return null
  const [vehicles, payments, documents] = await Promise.all([
    query(`select v.id, v.code, v.make, v.model, v.year, v.status, v.freight_share_pct, v.freight_tzs, v.landed_cost_tzs
             from v_vehicles v where v.container_id = $1 order by v.code`, [id]),
    query(`select * from payments where related_type = 'container' and related_id = $1 and archived_at is null order by payment_date desc`, [id]),
    listDocuments('container', id),
  ])
  return { container: c, vehicles, payments, documents }
}

export async function getSale(id: string) {
  const s = await one(`select * from v_sales where id = $1`, [id])
  if (!s) return null
  const [payments, vehicle, documents] = await Promise.all([
    query(`select * from payments where related_type = 'sale' and related_id = $1 and archived_at is null order by payment_date, created_at`, [id]),
    one(`select * from v_vehicles where id = $1`, [s.vehicle_id]),
    listDocuments('sale', id),
  ])
  const buyer = s.buyer_id ? await one(`select * from buyers where id = $1`, [s.buyer_id]) : null
  return { sale: s, payments, vehicle, buyer, documents }
}

export async function getBuyer(id: string) {
  const b = await one(`select * from buyers where id = $1 and archived_at is null`, [id])
  if (!b) return null
  const [sales, payments] = await Promise.all([
    query(`select * from v_sales where buyer_id = $1 order by sale_date desc nulls last`, [id]),
    query(`select p.*, v.code as vehicle_code from payments p left join vehicles v on v.id = p.vehicle_id
            where p.buyer_id = $1 and p.archived_at is null order by payment_date desc`, [id]),
  ])
  return { buyer: b, sales, payments }
}

export async function getSupplier(id: string) {
  const s = await one(
    `select s.*, sb.billed_tzs, sb.paid_tzs, sb.balance_tzs from suppliers s join v_supplier_balances sb on sb.supplier_id = s.id where s.id = $1`,
    [id],
  )
  if (!s) return null
  const [purchases, expenses, containers, payments, investments, documents] = await Promise.all([
    query(`select * from v_purchases where supplier_id = $1 order by purchase_date desc nulls last`, [id]),
    query(`select * from v_expenses where supplier_id = $1 order by expense_date desc nulls last`, [id]),
    query(`select * from v_containers where supplier_id = $1 order by shipment_date desc nulls last`, [id]),
    query(`select * from payments where supplier_id = $1 and archived_at is null order by payment_date desc`, [id]),
    query(`select * from investments where supplier_id = $1 and archived_at is null order by txn_date desc`, [id]),
    listDocuments('supplier', id),
  ])
  return { supplier: s, purchases, expenses, containers, payments, investments, documents }
}

export const listDocuments = (entityType: string, entityId: string) =>
  query(`select id, entity_type, entity_id, file_name, mime_type, size_bytes, category, is_primary, created_at
           from documents where entity_type = $1 and entity_id = $2 order by is_primary desc, created_at desc`, [entityType, entityId])

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------
export type Kpis = {
  vehicles: { total: number; inStock: number; sold: number; inTransit: number; reserved: number }
  investment: Record<'pkrSent' | 'pkrConverted' | 'jpyReceived' | 'jpyNet' | 'jpySpent' | 'jpyRemaining' | 'bankFeesPkr' | 'conversionJpy' | 'feesPkr', number>
  costs: Record<'purchases' | 'freight' | 'vehicleExpenses' | 'landed' | 'landedAllVehicles', number>
  sales: Record<'total' | 'soldCount' | 'landedSold' | 'profit' | 'gains' | 'losses' | 'stockValue' | 'generalExpenses' | 'profitAfterGeneral', number>
  cash: Record<'in' | 'out' | 'net' | 'customerOutstanding' | 'supplierOutstanding', number>
  checks: { unlinkedCosts: number; needsAttention: number }
}

export async function getDashboard(from: string | null, to: string | null) {
  const range = [from, to]
  const [kpiRow, costBreakdown, statusCounts, monthly, generalByCat, recentPayments, recentVehicles, recentStatus,
    outstandingSales, unpaidPayables, reservations, longInStock, settings] = await Promise.all([
    one<{ k: Kpis }>(`select dashboard_kpis($1::date, $2::date) as k`, range),
    query<{ name: string; amount: string }>(
      `with r as (select coalesce($1::date,'1900-01-01'::date) d1, coalesce($2::date,'2999-12-31'::date) d2)
       select 'Buying price' as name, coalesce(sum(p.amount_tzs),0) amount, 0 o from vehicle_purchases p, r
         where p.archived_at is null and coalesce(p.purchase_date, r.d1) between r.d1 and r.d2
       union all
       select 'Freight (containers)', coalesce(sum(c.freight_tzs),0), 1 from containers c, r
         where c.archived_at is null and coalesce(c.shipment_date, r.d1) between r.d1 and r.d2
       union all
       select ec.name, coalesce(sum(e.amount_tzs),0), 2 + min(ec.sort) from expenses e join expense_categories ec on ec.id = e.category_id, r
         where e.archived_at is null and e.vehicle_id is not null and coalesce(e.expense_date, r.d1) between r.d1 and r.d2
         group by ec.name
       order by o`,
      range,
    ),
    query<{ name: string; color: string; count: number }>(
      `select s.name, s.color, count(v.id)::int as count from vehicle_statuses s
         left join vehicles v on v.status = s.name and v.archived_at is null
        where s.is_active group by s.name, s.color, s.sort order by s.sort`,
    ),
    query<{ month: string; sales: string; cost_sold: string; profit: string; vehicle_costs: string; general: string; cash_in: string; cash_out: string }>(
      `with r as (
         select date_trunc('month', coalesce($1::date, (current_date - interval '11 months')::date))::date d1,
                date_trunc('month', coalesce($2::date, current_date))::date d2),
       m as (select generate_series(r.d1, r.d2, interval '1 month')::date as month from r)
       select to_char(m.month, 'YYYY-MM') as month,
         (select coalesce(sum(v.sale_value_tzs),0) from v_vehicles v where v.sale_value_tzs > 0 and date_trunc('month', v.sale_date) = m.month) sales,
         (select coalesce(sum(v.landed_cost_tzs),0) from v_vehicles v where v.sale_value_tzs > 0 and date_trunc('month', v.sale_date) = m.month) cost_sold,
         (select coalesce(sum(v.profit_tzs),0) from v_vehicles v where v.sale_value_tzs > 0 and date_trunc('month', v.sale_date) = m.month) profit,
         (select coalesce(sum(p.amount_tzs),0) from vehicle_purchases p where p.archived_at is null and date_trunc('month', p.purchase_date) = m.month)
           + (select coalesce(sum(c.freight_tzs),0) from containers c where c.archived_at is null and date_trunc('month', c.shipment_date) = m.month)
           + (select coalesce(sum(e.amount_tzs),0) from expenses e where e.archived_at is null and e.vehicle_id is not null and date_trunc('month', e.expense_date) = m.month) vehicle_costs,
         (select coalesce(sum(e.amount_tzs),0) from expenses e where e.archived_at is null and e.vehicle_id is null and date_trunc('month', e.expense_date) = m.month) general,
         (select coalesce(sum(p.amount_tzs),0) from payments p where p.archived_at is null and p.direction = 'in' and date_trunc('month', p.payment_date) = m.month) cash_in,
         (select coalesce(sum(p.amount_tzs),0) from payments p where p.archived_at is null and p.direction = 'out' and date_trunc('month', p.payment_date) = m.month) cash_out
       from m order by m.month`,
      range,
    ),
    query<{ name: string; amount: string }>(
      `with r as (select coalesce($1::date,'1900-01-01'::date) d1, coalesce($2::date,'2999-12-31'::date) d2)
       select ec.name, sum(e.amount_tzs) amount from expenses e join expense_categories ec on ec.id = e.category_id, r
        where e.archived_at is null and e.vehicle_id is null and coalesce(e.expense_date, r.d1) between r.d1 and r.d2
        group by ec.name order by 2 desc nulls last`,
      range,
    ),
    query(`select p.id, p.code, p.payment_date, p.direction, p.payment_type, p.currency, p.amount, p.amount_tzs, p.counterparty, v.code vehicle_code
             from payments p left join vehicles v on v.id = p.vehicle_id where p.archived_at is null
             order by p.payment_date desc, p.created_at desc limit 6`),
    query(`select id, code, make, model, year, status, status_color, landed_cost_tzs, created_at from v_vehicles order by created_at desc limit 5`),
    query(`select h.vehicle_id, h.old_status, h.new_status, h.created_at, v.code, v.make, v.model
             from vehicle_status_history h join vehicles v on v.id = h.vehicle_id
            where v.archived_at is null and h.old_status is not null order by h.created_at desc limit 6`),
    query(`select id, code, vehicle_code, vehicle_name, buyer_name, balance_tzs, sale_date from v_sales
            where status = 'completed' and balance_tzs > 0.5 order by balance_tzs desc limit 6`),
    query(`select * from (
             select 'purchase' kind, id, code, coalesce(vehicle_code || ' · ' || vehicle_name, '') label, supplier_name, balance_tzs from v_purchases where balance_tzs > 0.5
             union all
             select 'expense', id, code, concat_ws(' · ', vehicle_code, category_name), supplier_name, balance_tzs from v_expenses where balance_tzs > 0.5 and payment_status <> 'paid'
             union all
             select 'container', id, code, coalesce(shipping_company, 'Freight'), supplier_name, balance_tzs from v_containers where balance_tzs > 0.5
           ) x order by balance_tzs desc limit 6`),
    query(`select id, code, vehicle_code, vehicle_name, buyer_name, sale_date, received_tzs from v_sales
            where status = 'reserved' order by sale_date nulls last limit 6`),
    one<{ n: number }>(`select count(*)::int n from v_vehicles where sale_value_tzs = 0 and status not in ('Sold','Archived')
                          and days_held > (select long_in_stock_days from business_settings where id = 1)`),
    getSettings(),
  ])
  return {
    kpis: kpiRow!.k,
    costBreakdown: costBreakdown.filter(c => Number(c.amount) !== 0),
    statusCounts,
    monthly,
    generalByCat,
    recentPayments,
    recentVehicles,
    recentStatus,
    outstandingSales,
    unpaidPayables,
    reservations,
    longInStock: longInStock?.n ?? 0,
    settings,
  }
}

export async function hasAnyData() {
  const r = await one<{ n: number }>(`select (select count(*) from vehicles) + (select count(*) from investments) + (select count(*) from payments) as n`)
  return Number(r?.n ?? 0) > 0
}
