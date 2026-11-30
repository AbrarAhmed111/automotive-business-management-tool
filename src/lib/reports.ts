import 'server-only'
import { query, type Row } from '@/lib/db'

export type ColType = 'text' | 'money' | 'number' | 'date' | 'rate' | 'pct'
export type ReportCol = { key: string; label: string; type?: ColType; currencyKey?: string; total?: boolean }
export type ReportDef = {
  id: string
  title: string
  description: string
  group: 'Vehicles & costs' | 'Sales & cash' | 'Expenses & suppliers' | 'Investment'
  dated: boolean
  columns: ReportCol[]
  run: (from: string | null, to: string | null) => Promise<Row[]>
}

const R = `with r as (select coalesce($1::date,'1900-01-01'::date) d1, coalesce($2::date,'2999-12-31'::date) d2)`
const q = (sql: string) => (from: string | null, to: string | null) => query(sql, [from, to])

export const REPORTS: ReportDef[] = [
  {
    id: 'vehicle-costs',
    title: 'Vehicle cost & profit',
    description: 'Every vehicle with purchase, freight share, expenses, landed cost, sale value and profit / loss.',
    group: 'Vehicles & costs',
    dated: true,
    columns: [
      { key: 'code', label: 'Vehicle ID' },
      { key: 'vehicle', label: 'Vehicle' },
      { key: 'chassis_number', label: 'Chassis' },
      { key: 'status', label: 'Status' },
      { key: 'container_code', label: 'Container' },
      { key: 'purchase_date', label: 'Purchased', type: 'date' },
      { key: 'purchase_tzs', label: 'Purchase', type: 'money', total: true },
      { key: 'freight_tzs', label: 'Freight', type: 'money', total: true },
      { key: 'expenses_tzs', label: 'Expenses', type: 'money', total: true },
      { key: 'landed_cost_tzs', label: 'Landed cost', type: 'money', total: true },
      { key: 'sale_value_tzs', label: 'Sale value', type: 'money', total: true },
      { key: 'selling_expenses_tzs', label: 'Selling exp.', type: 'money', total: true },
      { key: 'profit_tzs', label: 'Profit / loss', type: 'money', total: true },
      { key: 'margin_pct', label: 'Margin', type: 'pct' },
    ],
    run: q(`${R} select v.*, trim(v.make||' '||v.model||coalesce(' '||v.year,'')) vehicle from v_vehicles v, r
            where coalesce(v.purchase_date, v.created_at::date) between r.d1 and r.d2 order by v.code`),
  },
  {
    id: 'expense-breakdown',
    title: 'Vehicle expense breakdown',
    description: 'Vehicle expenses by category with original currency, rate and TZS value.',
    group: 'Vehicles & costs',
    dated: true,
    columns: [
      { key: 'code', label: 'Expense' },
      { key: 'expense_date', label: 'Date', type: 'date' },
      { key: 'vehicle_code', label: 'Vehicle' },
      { key: 'category_name', label: 'Category' },
      { key: 'description', label: 'Description' },
      { key: 'currency', label: 'Cur.' },
      { key: 'amount', label: 'Amount', type: 'money', currencyKey: 'currency' },
      { key: 'rate', label: 'Rate', type: 'rate' },
      { key: 'amount_tzs', label: 'TZS', type: 'money', total: true },
      { key: 'payment_status', label: 'Paid' },
    ],
    run: q(`${R} select e.* from v_expenses e, r where e.vehicle_id is not null
            and coalesce(e.expense_date, r.d1) between r.d1 and r.d2 order by e.category_name, e.expense_date`),
  },
  {
    id: 'container-freight',
    title: 'Container freight & allocation',
    description: 'Freight per container, how it is split, unallocated amounts and what is still owed.',
    group: 'Vehicles & costs',
    dated: true,
    columns: [
      { key: 'code', label: 'Container' },
      { key: 'shipment_date', label: 'Shipped', type: 'date' },
      { key: 'company', label: 'Shipping company' },
      { key: 'bl_number', label: 'BL no.' },
      { key: 'vehicle_count', label: 'Vehicles', type: 'number' },
      { key: 'vehicles', label: 'Vehicle IDs' },
      { key: 'freight_tzs', label: 'Freight', type: 'money', total: true },
      { key: 'allocated_tzs', label: 'Allocated', type: 'money', total: true },
      { key: 'unallocated_tzs', label: 'Unallocated', type: 'money', total: true },
      { key: 'paid_tzs', label: 'Paid', type: 'money', total: true },
      { key: 'balance_tzs', label: 'Balance due', type: 'money', total: true },
    ],
    run: q(`${R} select c.*, coalesce(c.supplier_name, c.shipping_company) company, array_to_string(c.vehicle_codes, ', ') vehicles
            from v_containers c, r where coalesce(c.shipment_date, r.d1) between r.d1 and r.d2 order by c.code`),
  },
  {
    id: 'stock-valuation',
    title: 'Stock valuation',
    description: 'Unsold vehicles at landed cost, with expected price and estimated profit. As of today.',
    group: 'Vehicles & costs',
    dated: false,
    columns: [
      { key: 'code', label: 'Vehicle ID' },
      { key: 'vehicle', label: 'Vehicle' },
      { key: 'status', label: 'Status' },
      { key: 'days_held', label: 'Days held', type: 'number' },
      { key: 'landed_cost_tzs', label: 'Landed cost', type: 'money', total: true },
      { key: 'expected_price_tzs', label: 'Expected price', type: 'money', total: true },
      { key: 'expected_profit_tzs', label: 'Expected profit (est.)', type: 'money', total: true },
    ],
    run: q(`select v.*, trim(v.make||' '||v.model||coalesce(' '||v.year,'')) vehicle from v_vehicles v
            where v.sale_value_tzs = 0 and v.status <> 'Archived' and ($1::text is null or true) and ($2::text is null or true) order by v.days_held desc`),
  },
  {
    id: 'inventory-status',
    title: 'Inventory by status',
    description: 'How many vehicles are in each lifecycle status, and their landed cost.',
    group: 'Vehicles & costs',
    dated: false,
    columns: [
      { key: 'status', label: 'Status' },
      { key: 'vehicles', label: 'Vehicles', type: 'number', total: true },
      { key: 'landed', label: 'Landed cost', type: 'money', total: true },
    ],
    run: q(`select s.name status, count(v.id)::int vehicles, coalesce(sum(v.landed_cost_tzs),0) landed
            from vehicle_statuses s left join v_vehicles v on v.status = s.name
            where ($1::text is null or true) and ($2::text is null or true)
            group by s.name, s.sort order by s.sort`),
  },
  {
    id: 'profit-loss',
    title: 'Realised profit & loss',
    description: 'Vehicles sold in the period: sale value, landed cost, selling expenses and profit.',
    group: 'Sales & cash',
    dated: true,
    columns: [
      { key: 'sale_date', label: 'Sold', type: 'date' },
      { key: 'code', label: 'Vehicle ID' },
      { key: 'vehicle', label: 'Vehicle' },
      { key: 'buyer_name', label: 'Buyer' },
      { key: 'sale_value_tzs', label: 'Sale value', type: 'money', total: true },
      { key: 'landed_cost_tzs', label: 'Landed cost', type: 'money', total: true },
      { key: 'selling_expenses_tzs', label: 'Selling exp.', type: 'money', total: true },
      { key: 'profit_tzs', label: 'Profit / loss', type: 'money', total: true },
      { key: 'margin_pct', label: 'Margin', type: 'pct' },
    ],
    run: q(`${R} select v.*, trim(v.make||' '||v.model||coalesce(' '||v.year,'')) vehicle from v_vehicles v, r
            where v.sale_value_tzs > 0 and coalesce(v.sale_date, r.d1) between r.d1 and r.d2 order by v.sale_date`),
  },
  {
    id: 'sales',
    title: 'Sales',
    description: 'All sales with status, price, received and balance.',
    group: 'Sales & cash',
    dated: true,
    columns: [
      { key: 'code', label: 'Sale' },
      { key: 'sale_date', label: 'Date', type: 'date' },
      { key: 'status', label: 'Status' },
      { key: 'vehicle_code', label: 'Vehicle ID' },
      { key: 'vehicle_name', label: 'Vehicle' },
      { key: 'buyer_name', label: 'Buyer' },
      { key: 'net_price_tzs', label: 'Net price', type: 'money', total: true },
      { key: 'counted_value_tzs', label: 'Counted', type: 'money', total: true },
      { key: 'received_tzs', label: 'Received', type: 'money', total: true },
      { key: 'balance_tzs', label: 'Balance', type: 'money', total: true },
    ],
    run: q(`${R} select s.* from v_sales s, r where coalesce(s.sale_date, r.d1) between r.d1 and r.d2 order by s.sale_date`),
  },
  {
    id: 'customer-balances',
    title: 'Outstanding customer balances',
    description: 'Completed sales not yet fully paid. As of today.',
    group: 'Sales & cash',
    dated: false,
    columns: [
      { key: 'buyer_name', label: 'Buyer' },
      { key: 'buyer_phone', label: 'Phone' },
      { key: 'code', label: 'Sale' },
      { key: 'sale_date', label: 'Sold', type: 'date' },
      { key: 'vehicle_name', label: 'Vehicle' },
      { key: 'counted_value_tzs', label: 'Sale value', type: 'money', total: true },
      { key: 'received_tzs', label: 'Received', type: 'money', total: true },
      { key: 'balance_tzs', label: 'Balance due', type: 'money', total: true },
    ],
    run: q(`select s.* from v_sales s where s.status = 'completed' and s.balance_tzs > 0.5
            and ($1::text is null or true) and ($2::text is null or true) order by s.balance_tzs desc`),
  },
  {
    id: 'collections',
    title: 'Payment collection',
    description: 'Customer payments received (and refunds) in the period.',
    group: 'Sales & cash',
    dated: true,
    columns: [
      { key: 'payment_date', label: 'Date', type: 'date' },
      { key: 'code', label: 'Ref' },
      { key: 'buyer_name', label: 'Buyer' },
      { key: 'sale_code', label: 'Sale' },
      { key: 'vehicle_code', label: 'Vehicle' },
      { key: 'method', label: 'Method' },
      { key: 'reference', label: 'Reference' },
      { key: 'signed_tzs', label: 'Amount (TZS)', type: 'money', total: true },
    ],
    run: q(`${R} select p.*, b.full_name buyer_name, s.code sale_code, v.code vehicle_code,
              case when p.direction = 'in' then p.amount_tzs else -p.amount_tzs end signed_tzs
            from payments p left join buyers b on b.id = p.buyer_id left join sales s on p.related_type = 'sale' and s.id = p.related_id
            left join vehicles v on v.id = p.vehicle_id, r
            where p.archived_at is null and p.payment_type = 'customer_sale' and p.payment_date between r.d1 and r.d2 order by p.payment_date`),
  },
  {
    id: 'cash-movement',
    title: 'Cash movement',
    description: 'Money in and out by month and payment type. Net = cash received − cash paid.',
    group: 'Sales & cash',
    dated: true,
    columns: [
      { key: 'month', label: 'Month' },
      { key: 'type', label: 'Payment type' },
      { key: 'cash_in', label: 'Money in', type: 'money', total: true },
      { key: 'cash_out', label: 'Money out', type: 'money', total: true },
      { key: 'net', label: 'Net', type: 'money', total: true },
    ],
    run: q(`${R} select to_char(date_trunc('month', p.payment_date), 'YYYY-MM') as month, replace(initcap(replace(p.payment_type,'_',' ')),'_',' ') as type,
              coalesce(sum(p.amount_tzs) filter (where p.direction='in'),0) cash_in,
              coalesce(sum(p.amount_tzs) filter (where p.direction='out'),0) cash_out,
              coalesce(sum(case when p.direction='in' then p.amount_tzs else -p.amount_tzs end),0) net
            from payments p, r where p.archived_at is null and p.payment_date between r.d1 and r.d2
            group by 1, 2 order by 1, 2`),
  },
  {
    id: 'pending-payables',
    title: 'Pending supplier payments',
    description: 'Purchases, expenses and freight not yet fully covered by linked payments. As of today.',
    group: 'Expenses & suppliers',
    dated: false,
    columns: [
      { key: 'kind', label: 'Type' },
      { key: 'code', label: 'ID' },
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'label', label: 'For' },
      { key: 'supplier_name', label: 'Supplier' },
      { key: 'amount_tzs', label: 'Amount', type: 'money', total: true },
      { key: 'paid_tzs', label: 'Paid', type: 'money', total: true },
      { key: 'balance_tzs', label: 'Balance', type: 'money', total: true },
    ],
    run: q(`select * from (
              select 'Purchase' kind, code, purchase_date date, vehicle_code || ' ' || vehicle_name label, supplier_name, amount_tzs, paid_tzs, balance_tzs from v_purchases where balance_tzs > 0.5 and payment_status <> 'paid'
              union all
              select 'Expense', code, expense_date, concat_ws(' · ', category_name, vehicle_code, description), supplier_name, amount_tzs, paid_tzs, balance_tzs from v_expenses where balance_tzs > 0.5 and payment_status <> 'paid'
              union all
              select 'Freight', code, shipment_date, coalesce('BL ' || bl_number, shipping_company), supplier_name, freight_tzs, paid_tzs, balance_tzs from v_containers where balance_tzs > 0.5
            ) x where ($1::text is null or true) and ($2::text is null or true) order by balance_tzs desc`),
  },
  {
    id: 'general-expenses',
    title: 'Business operating expenses',
    description: 'General business expenses (not vehicle cost) by month and category.',
    group: 'Expenses & suppliers',
    dated: true,
    columns: [
      { key: 'month', label: 'Month' },
      { key: 'category', label: 'Category' },
      { key: 'entries', label: 'Entries', type: 'number', total: true },
      { key: 'total', label: 'Total (TZS)', type: 'money', total: true },
    ],
    run: q(`${R} select to_char(date_trunc('month', e.expense_date), 'YYYY-MM') month, e.category_name category, count(*)::int entries, sum(e.amount_tzs) total
            from v_expenses e, r where e.vehicle_id is null and coalesce(e.expense_date, r.d1) between r.d1 and r.d2
            group by 1, 2 order by 1, 2`),
  },
  {
    id: 'supplier-balances',
    title: 'Supplier balances',
    description: 'What each supplier billed, what was paid and what is outstanding. As of today.',
    group: 'Expenses & suppliers',
    dated: false,
    columns: [
      { key: 'code', label: 'Code' },
      { key: 'name', label: 'Supplier' },
      { key: 'supplier_type', label: 'Type' },
      { key: 'record_count', label: 'Records', type: 'number' },
      { key: 'billed_tzs', label: 'Billed', type: 'money', total: true },
      { key: 'paid_tzs', label: 'Paid', type: 'money', total: true },
      { key: 'balance_tzs', label: 'Outstanding', type: 'money', total: true },
    ],
    run: q(`select * from v_supplier_balances where ($1::text is null or true) and ($2::text is null or true) order by balance_tzs desc`),
  },
  {
    id: 'investments',
    title: 'Investment & currency exchange',
    description: 'PKR sent, charges, actual rates, JPY received and fees.',
    group: 'Investment',
    dated: true,
    columns: [
      { key: 'txn_date', label: 'Date', type: 'date' },
      { key: 'code', label: 'Ref' },
      { key: 'exchange_company', label: 'Exchange / bank' },
      { key: 'amount_pkr', label: 'Sent (PKR)', type: 'money', currencyKey: 'PKR', total: true },
      { key: 'bank_charges_pkr', label: 'Bank fee (PKR)', type: 'money', currencyKey: 'PKR', total: true },
      { key: 'net_pkr', label: 'Net PKR', type: 'money', currencyKey: 'PKR', total: true },
      { key: 'rate_jpy_per_pkr', label: 'JPY/PKR', type: 'rate' },
      { key: 'jpy_received', label: 'JPY received', type: 'money', currencyKey: 'JPY', total: true },
      { key: 'conversion_charges_jpy', label: 'Conv. fee (JPY)', type: 'money', currencyKey: 'JPY', total: true },
      { key: 'net_jpy', label: 'Net JPY', type: 'money', currencyKey: 'JPY', total: true },
      { key: 'fees_pkr_equiv', label: 'Fees (PKR eq.)', type: 'money', currencyKey: 'PKR', total: true },
    ],
    run: q(`${R} select i.* from investments i, r where i.archived_at is null and coalesce(i.txn_date, r.d1) between r.d1 and r.d2 order by i.txn_date`),
  },
  {
    id: 'jpy-ledger',
    title: 'JPY wallet ledger',
    description: 'Every JPY in (conversions) and out (payments) with the running balance.',
    group: 'Investment',
    dated: false,
    columns: [
      { key: 'entry_date', label: 'Date', type: 'date' },
      { key: 'code', label: 'Ref' },
      { key: 'kind', label: 'Type' },
      { key: 'description', label: 'Description' },
      { key: 'jpy_in', label: 'In (JPY)', type: 'money', currencyKey: 'JPY', total: true },
      { key: 'jpy_out', label: 'Out (JPY)', type: 'money', currencyKey: 'JPY', total: true },
      { key: 'balance_jpy', label: 'Balance (JPY)', type: 'money', currencyKey: 'JPY' },
    ],
    run: q(`select * from v_jpy_ledger where ($1::text is null or true) and ($2::text is null or true) order by entry_date nulls first, created_at`),
  },
]

export const getReport = (id: string) => REPORTS.find(r => r.id === id)
