-- Calculation views. Every figure shown in the app (dashboard, tables,
-- detail pages, reports, exports) comes from these views so they always agree.

-- ---------------------------------------------------------------------------
-- Container freight allocation
--   Vehicle with a manual share %: freight × share%.
--   Other vehicles split the remainder equally:
--     freight × max(0, 1 − Σ manual shares) ÷ (#vehicles without a share).
-- ---------------------------------------------------------------------------
create or replace view v_container_shares as
select
  c.id as container_id,
  c.freight_tzs,
  count(v.id)::int as vehicle_count,
  (count(v.id) filter (where v.freight_share_pct > 0))::int as manual_count,
  coalesce(sum(v.freight_share_pct) filter (where v.freight_share_pct > 0), 0) as manual_pct
from containers c
left join vehicles v on v.container_id = c.id and v.archived_at is null
where c.archived_at is null
group by c.id, c.freight_tzs;

create or replace view v_vehicle_freight as
select
  v.id as vehicle_id,
  v.container_id,
  case
    when v.container_id is null or cs.freight_tzs is null then 0
    when v.freight_share_pct > 0 then cs.freight_tzs * v.freight_share_pct / 100
    when cs.vehicle_count - cs.manual_count = 0 then 0
    else cs.freight_tzs * greatest(0, 1 - cs.manual_pct / 100) / (cs.vehicle_count - cs.manual_count)
  end as freight_tzs
from vehicles v
left join v_container_shares cs on cs.container_id = v.container_id
where v.archived_at is null;

-- ---------------------------------------------------------------------------
-- Payment coverage of payable records (purchases, expenses, container freight)
--   A payment in the record's own currency covers amount/record_amount.
--   A payment in another currency covers amount_tzs/record_tzs.
--   Balance = record TZS × (1 − coverage); negative = paid in advance.
-- ---------------------------------------------------------------------------
create or replace view v_purchases as
select
  p.*,
  v.code as vehicle_code,
  trim(v.make || ' ' || v.model) as vehicle_name,
  v.year as vehicle_year,
  v.chassis_number,
  s.name as supplier_name,
  coalesce(pay.paid_tzs, 0) as paid_tzs,
  coalesce(pay.coverage, 0) as coverage,
  case when p.amount_tzs is null then null
       else p.amount_tzs * (1 - coalesce(pay.coverage, 0)) end as balance_tzs,
  case
    when coalesce(pay.coverage, 0) >= 0.9999 then 'paid'
    when coalesce(pay.coverage, 0) > 0 then 'partial'
    when p.legacy_payment_status ilike 'paid' then 'paid'
    when p.legacy_payment_status ilike 'partially paid' then 'partial'
    else 'unpaid'
  end as payment_status
from vehicle_purchases p
join vehicles v on v.id = p.vehicle_id
left join suppliers s on s.id = p.supplier_id
left join lateral (
  select
    sum(x.amount_tzs) as paid_tzs,
    sum(case when x.currency = p.currency then x.amount / nullif(p.amount, 0)
             else x.amount_tzs / nullif(p.amount_tzs, 0) end) as coverage
  from payments x
  where x.related_type = 'purchase' and x.related_id = p.id
    and x.direction = 'out' and x.archived_at is null
) pay on true
where p.archived_at is null;

create or replace view v_expenses as
select
  e.*,
  ec.name as category_name,
  ec.type as category_type,
  v.code as vehicle_code,
  case when v.id is null then null else trim(v.make || ' ' || v.model) end as vehicle_name,
  s.name as supplier_name,
  coalesce(pay.paid_tzs, 0) as paid_tzs,
  coalesce(pay.coverage, 0) as coverage,
  case when e.amount_tzs is null then null
       else e.amount_tzs * (1 - coalesce(pay.coverage, 0)) end as balance_tzs,
  case
    when coalesce(pay.coverage, 0) >= 0.9999 then 'paid'
    when coalesce(pay.coverage, 0) > 0 then 'partial'
    when e.legacy_payment_status ilike 'paid' then 'paid'
    when e.legacy_payment_status ilike 'partially paid' then 'partial'
    else 'unpaid'
  end as payment_status
from expenses e
join expense_categories ec on ec.id = e.category_id
left join vehicles v on v.id = e.vehicle_id
left join suppliers s on s.id = e.supplier_id
left join lateral (
  select
    sum(x.amount_tzs) as paid_tzs,
    sum(case when x.currency = e.currency then x.amount / nullif(e.amount, 0)
             else x.amount_tzs / nullif(e.amount_tzs, 0) end) as coverage
  from payments x
  where x.related_type = 'expense' and x.related_id = e.id
    and x.direction = 'out' and x.archived_at is null
) pay on true
where e.archived_at is null;

create or replace view v_containers as
select
  c.*,
  s.name as supplier_name,
  coalesce(cs.vehicle_count, 0) as vehicle_count,
  coalesce(cs.manual_pct, 0) as manual_pct,
  coalesce(alloc.allocated_tzs, 0) as allocated_tzs,
  case when c.freight_tzs is null then null else c.freight_tzs - coalesce(alloc.allocated_tzs, 0) end as unallocated_tzs,
  coalesce(pay.paid_tzs, 0) as paid_tzs,
  coalesce(pay.coverage, 0) as coverage,
  case when c.freight_tzs is null then null
       else c.freight_tzs * (1 - coalesce(pay.coverage, 0)) end as balance_tzs,
  case
    when c.freight_amount is null or c.freight_amount = 0 then 'none'
    when coalesce(pay.coverage, 0) >= 0.9999 then 'paid'
    when coalesce(pay.coverage, 0) > 0 then 'partial'
    else 'unpaid'
  end as payment_status,
  coalesce(vl.vehicle_codes, '{}') as vehicle_codes
from containers c
left join suppliers s on s.id = c.supplier_id
left join v_container_shares cs on cs.container_id = c.id
left join lateral (
  select sum(vf.freight_tzs) as allocated_tzs from v_vehicle_freight vf where vf.container_id = c.id
) alloc on true
left join lateral (
  select array_agg(v.code order by v.code) as vehicle_codes
  from vehicles v where v.container_id = c.id and v.archived_at is null
) vl on true
left join lateral (
  select
    sum(x.amount_tzs) as paid_tzs,
    sum(case when x.currency = c.freight_currency then x.amount / nullif(c.freight_amount, 0)
             else x.amount_tzs / nullif(c.freight_tzs, 0) end) as coverage
  from payments x
  where x.related_type = 'container' and x.related_id = c.id
    and x.direction = 'out' and x.archived_at is null
) pay on true
where c.archived_at is null;

-- ---------------------------------------------------------------------------
-- Sales: counted value, received, balance
--   Reserved and cancelled sales count as 0 (same rule as the Excel tracker).
--   Received = customer-sale money in − customer-sale money out (refunds).
-- ---------------------------------------------------------------------------
create or replace view v_sales as
select
  s.*,
  v.code as vehicle_code,
  trim(v.make || ' ' || v.model) as vehicle_name,
  v.year as vehicle_year,
  b.code as buyer_code,
  b.full_name as buyer_name,
  b.phone as buyer_phone,
  case when s.status = 'completed' and s.price_tzs is not null
       then s.price_tzs - s.discount_tzs else 0 end as counted_value_tzs,
  case when s.price_tzs is not null then s.price_tzs - s.discount_tzs end as net_price_tzs,
  coalesce(pay.received_tzs, 0) as received_tzs,
  coalesce(pay.payment_count, 0) as payment_count,
  case
    when s.status = 'completed' and s.price_tzs is not null
      then s.price_tzs - s.discount_tzs - coalesce(pay.received_tzs, 0)
    else 0
  end as balance_tzs
from sales s
join vehicles v on v.id = s.vehicle_id
left join buyers b on b.id = s.buyer_id
left join lateral (
  select
    sum(case when x.direction = 'in' then x.amount_tzs else -x.amount_tzs end) as received_tzs,
    count(*)::int as payment_count
  from payments x
  where x.related_type = 'sale' and x.related_id = s.id
    and x.payment_type = 'customer_sale' and x.archived_at is null
) pay on true
where s.archived_at is null;

-- ---------------------------------------------------------------------------
-- Vehicle financials: landed cost and profit/loss
-- ---------------------------------------------------------------------------
create or replace view v_vehicles as
select
  v.*,
  vs.sort as status_sort,
  vs.color as status_color,
  vs.is_in_transit,
  c.code as container_code,
  coalesce(pur.purchase_tzs, 0) as purchase_tzs,
  pur.purchase_count,
  pur.purchase_currency,
  pur.purchase_amount,
  pur.missing_rate as purchase_missing_rate,
  coalesce(ex.expenses_tzs, 0) as expenses_tzs,
  coalesce(ex.expense_count, 0) as expense_count,
  coalesce(vf.freight_tzs, 0) as freight_tzs,
  coalesce(pur.purchase_tzs, 0) + coalesce(ex.expenses_tzs, 0) + coalesce(vf.freight_tzs, 0) as landed_cost_tzs,
  sl.id as sale_id,
  sl.code as sale_code,
  sl.status as sale_status,
  sl.sale_date,
  sl.buyer_name,
  coalesce(sl.counted_value_tzs, 0) as sale_value_tzs,
  coalesce(sl.selling_expenses_tzs, 0) as selling_expenses_tzs,
  coalesce(sl.received_tzs, 0) as received_tzs,
  coalesce(sl.balance_tzs, 0) as balance_tzs,
  case when coalesce(sl.counted_value_tzs, 0) > 0 then
    sl.counted_value_tzs - sl.selling_expenses_tzs
      - (coalesce(pur.purchase_tzs, 0) + coalesce(ex.expenses_tzs, 0) + coalesce(vf.freight_tzs, 0))
  end as profit_tzs,
  case when coalesce(sl.counted_value_tzs, 0) > 0 then
    (sl.counted_value_tzs - sl.selling_expenses_tzs
      - (coalesce(pur.purchase_tzs, 0) + coalesce(ex.expenses_tzs, 0) + coalesce(vf.freight_tzs, 0)))
      / sl.counted_value_tzs * 100
  end as margin_pct,
  case when v.expected_price_tzs is not null then
    v.expected_price_tzs - (coalesce(pur.purchase_tzs, 0) + coalesce(ex.expenses_tzs, 0) + coalesce(vf.freight_tzs, 0))
  end as expected_profit_tzs,
  (current_date - coalesce(v.purchase_date, v.created_at::date))::int as days_held,
  ph.photo_id
from vehicles v
join vehicle_statuses vs on vs.name = v.status
left join containers c on c.id = v.container_id
left join lateral (
  select
    sum(p.amount_tzs) as purchase_tzs,
    count(*)::int as purchase_count,
    min(p.currency) as purchase_currency,
    sum(p.amount) as purchase_amount,
    bool_or(p.amount_tzs is null) as missing_rate
  from vehicle_purchases p where p.vehicle_id = v.id and p.archived_at is null
) pur on true
left join lateral (
  select sum(e.amount_tzs) as expenses_tzs, count(*)::int as expense_count
  from expenses e where e.vehicle_id = v.id and e.archived_at is null
) ex on true
left join v_vehicle_freight vf on vf.vehicle_id = v.id
left join lateral (
  select * from v_sales s
  where s.vehicle_id = v.id and s.status in ('reserved', 'completed')
  order by s.created_at desc limit 1
) sl on true
left join lateral (
  select d.id as photo_id from documents d
  where d.entity_type = 'vehicle' and d.entity_id = v.id and d.mime_type like 'image/%'
  order by d.is_primary desc, d.created_at asc limit 1
) ph on true
where v.archived_at is null;

-- ---------------------------------------------------------------------------
-- JPY wallet: net JPY from investments in, JPY money-out payments out.
-- ---------------------------------------------------------------------------
create or replace view v_jpy_ledger as
with entries as (
  select i.id, i.code, i.txn_date as entry_date, 'investment'::text as kind,
         coalesce(i.exchange_company, i.transfer_ref, 'PKR → JPY conversion') as description,
         i.net_jpy as jpy_in, 0::numeric as jpy_out, i.created_at
  from investments i where i.archived_at is null and i.net_jpy is not null
  union all
  select p.id, p.code, p.payment_date, 'payment',
         coalesce(p.counterparty, p.reference, replace(p.payment_type, '_', ' ')),
         0, p.amount, p.created_at
  from payments p where p.archived_at is null and p.direction = 'out' and p.currency = 'JPY'
)
select e.*,
  sum(e.jpy_in - e.jpy_out) over (order by e.entry_date nulls first, e.created_at, e.id) as balance_jpy
from entries e;

-- ---------------------------------------------------------------------------
-- Supplier balances (purchases + vehicle/general expenses + freight)
-- ---------------------------------------------------------------------------
create or replace view v_supplier_balances as
select
  s.id as supplier_id,
  s.code,
  s.name,
  s.supplier_type,
  coalesce(sum(r.amount_tzs), 0) as billed_tzs,
  coalesce(sum(r.paid_tzs), 0) as paid_tzs,
  coalesce(sum(r.balance_tzs), 0) as balance_tzs,
  count(r.*)::int as record_count
from suppliers s
left join (
  select supplier_id, amount_tzs, paid_tzs, balance_tzs from v_purchases
  union all
  select supplier_id, amount_tzs, paid_tzs, balance_tzs from v_expenses
  union all
  select supplier_id, freight_tzs, paid_tzs, balance_tzs from v_containers
) r on r.supplier_id = s.id
where s.archived_at is null
group by s.id, s.code, s.name, s.supplier_type;

-- ---------------------------------------------------------------------------
-- Data checks (the Excel "Row Check" columns). One row per problem.
-- ---------------------------------------------------------------------------
create or replace view v_needs_attention as
-- Vehicles
select 'warning'::text as severity, 'vehicle'::text as entity_type, v.id as entity_id, v.code,
       'Freight share % is set but the vehicle has no container'::text as message
from vehicles v where v.archived_at is null and v.freight_share_pct > 0 and v.container_id is null
union all
select 'info', 'vehicle', v.id, v.code, 'No purchase recorded for this vehicle'
from vehicles v where v.archived_at is null
  and not exists (select 1 from vehicle_purchases p where p.vehicle_id = v.id and p.archived_at is null)
union all
select 'warning', 'vehicle', v.id, v.code, 'Chassis number ' || v.chassis_number || ' is used by another vehicle'
from vehicles v where v.archived_at is null and coalesce(btrim(v.chassis_number), '') <> ''
  and exists (select 1 from vehicles o where o.id <> v.id and o.archived_at is null
              and lower(btrim(o.chassis_number)) = lower(btrim(v.chassis_number)))
union all
select 'warning', 'vehicle', v.id, v.code, 'Has a completed sale but status is "' || v.status || '"'
from vehicles v where v.archived_at is null and v.status <> 'Sold'
  and exists (select 1 from sales s where s.vehicle_id = v.id and s.status = 'completed' and s.archived_at is null)
-- Containers
union all
select 'error', 'container', c.id, c.code, 'Exchange rate missing for ' || c.freight_currency || ' freight'
from containers c where c.archived_at is null and c.freight_amount is not null
  and c.freight_currency <> 'TZS' and c.rate is null
union all
select 'error', 'container', c.id, c.code, 'Freight currency not selected'
from containers c where c.archived_at is null and c.freight_amount is not null and c.freight_currency is null
union all
select 'error', 'container', c.id, c.code, 'Manual freight shares add up to ' || round(cs.manual_pct, 2) || '% (over 100%)'
from containers c join v_container_shares cs on cs.container_id = c.id
where cs.manual_pct > 100
union all
select 'warning', 'container', vc.id, vc.code,
       'Freight not fully allocated: TZS ' || to_char(round(vc.unallocated_tzs), 'FM999,999,999,999') || ' unallocated'
from v_containers vc where vc.vehicle_count > 0 and abs(coalesce(vc.unallocated_tzs, 0)) >= 1
union all
select 'warning', 'container', vc.id, vc.code, 'Freight recorded but no vehicles linked'
from v_containers vc where vc.vehicle_count = 0 and coalesce(vc.freight_amount, 0) > 0
-- Purchases
union all
select 'error', 'purchase', p.id, p.code, 'Exchange rate missing for ' || p.currency || ' purchase'
from vehicle_purchases p where p.archived_at is null and p.currency <> 'TZS' and p.rate is null
-- Expenses
union all
select 'error', 'expense', e.id, e.code, 'Exchange rate missing for ' || e.currency || ' expense'
from expenses e where e.archived_at is null and e.currency <> 'TZS' and e.rate is null
union all
select 'error', 'expense', e.id, e.code, 'Vehicle category "' || ec.name || '" needs a vehicle'
from expenses e join expense_categories ec on ec.id = e.category_id
where e.archived_at is null and e.vehicle_id is null and ec.type = 'vehicle'
-- Investments
union all
select 'error', 'investment', i.id, i.code, 'Exchange rate (JPY per PKR) missing'
from investments i where i.archived_at is null and i.rate_jpy_per_pkr is null
union all
select 'error', 'investment', i.id, i.code, 'Bank charges exceed amount sent'
from investments i where i.archived_at is null and i.bank_charges_pkr > i.amount_pkr
-- Sales
union all
select 'error', 'sale', s.id, s.code, 'Exchange rate missing for ' || s.currency || ' sale'
from sales s where s.archived_at is null and s.currency <> 'TZS' and s.rate is null
-- Payments
union all
select 'error', 'payment', p.id, p.code, 'Exchange rate missing for ' || p.currency || ' payment'
from payments p where p.archived_at is null and p.currency <> 'TZS' and p.rate is null
union all
select 'info', 'payment', p.id, p.code, 'Payment is not linked to the purchase, expense, container or sale it settles'
from payments p where p.archived_at is null and p.related_id is null
  and p.payment_type in ('vehicle_purchase', 'container_freight', 'vehicle_expense', 'customer_sale');

-- ---------------------------------------------------------------------------
-- Dashboard KPIs. p_from / p_to filter flow figures by their transaction date
-- (null = all time). Stock figures are always "as of now".
-- ---------------------------------------------------------------------------
create or replace function dashboard_kpis(p_from date default null, p_to date default null)
returns jsonb language sql stable as $$
  with
  r as (select coalesce(p_from, '1900-01-01'::date) as d1, coalesce(p_to, '2999-12-31'::date) as d2),
  veh as (
    select
      count(*)::int as total,
      (count(*) filter (where sale_value_tzs = 0))::int as in_stock,
      (count(*) filter (where sale_value_tzs > 0))::int as sold,
      (count(*) filter (where is_in_transit))::int as in_transit,
      (count(*) filter (where sale_status = 'reserved'))::int as reserved,
      coalesce(sum(landed_cost_tzs), 0) as landed_all,
      coalesce(sum(landed_cost_tzs) filter (where sale_value_tzs = 0), 0) as stock_value
    from v_vehicles
  ),
  sold as (
    select
      coalesce(sum(v.sale_value_tzs), 0) as sales,
      coalesce(sum(v.landed_cost_tzs), 0) as landed_sold,
      coalesce(sum(v.profit_tzs), 0) as profit,
      coalesce(sum(v.profit_tzs) filter (where v.profit_tzs > 0), 0) as gains,
      coalesce(sum(v.profit_tzs) filter (where v.profit_tzs < 0), 0) as losses,
      (count(*))::int as sold_count
    from v_vehicles v, r where v.sale_value_tzs > 0 and coalesce(v.sale_date, r.d1) between r.d1 and r.d2
  ),
  inv as (
    select
      coalesce(sum(amount_pkr), 0) as pkr_sent,
      coalesce(sum(net_pkr), 0) as pkr_converted,
      coalesce(sum(jpy_received), 0) as jpy_received,
      coalesce(sum(net_jpy), 0) as jpy_net,
      coalesce(sum(bank_charges_pkr), 0) as bank_fees_pkr,
      coalesce(sum(conversion_charges_jpy), 0) as conversion_jpy,
      coalesce(sum(fees_pkr_equiv), 0) as fees_pkr
    from investments i, r where i.archived_at is null and coalesce(i.txn_date, r.d1) between r.d1 and r.d2
  ),
  jpy as (
    select coalesce(sum(amount), 0) as jpy_spent
    from payments p, r where p.archived_at is null and p.direction = 'out' and p.currency = 'JPY'
      and p.payment_date between r.d1 and r.d2
  ),
  jpy_all as (
    select
      (select coalesce(sum(net_jpy), 0) from investments where archived_at is null)
      - (select coalesce(sum(amount), 0) from payments where archived_at is null and direction = 'out' and currency = 'JPY')
      as remaining
  ),
  cost as (
    select
      (select coalesce(sum(amount_tzs), 0) from vehicle_purchases p, r
        where p.archived_at is null and coalesce(p.purchase_date, r.d1) between r.d1 and r.d2) as purchases,
      (select coalesce(sum(freight_tzs), 0) from containers c, r
        where c.archived_at is null and coalesce(c.shipment_date, r.d1) between r.d1 and r.d2) as freight,
      (select coalesce(sum(amount_tzs), 0) from expenses e, r
        where e.archived_at is null and e.vehicle_id is not null and coalesce(e.expense_date, r.d1) between r.d1 and r.d2) as vehicle_expenses,
      (select coalesce(sum(amount_tzs), 0) from expenses e, r
        where e.archived_at is null and e.vehicle_id is null and coalesce(e.expense_date, r.d1) between r.d1 and r.d2) as general_expenses
  ),
  cost_all as (
    select
      (select coalesce(sum(amount_tzs), 0) from vehicle_purchases where archived_at is null)
      + (select coalesce(sum(freight_tzs), 0) from containers where archived_at is null)
      + (select coalesce(sum(amount_tzs), 0) from expenses where archived_at is null and vehicle_id is not null)
      as total
  ),
  cash as (
    select
      coalesce(sum(amount_tzs) filter (where direction = 'in'), 0) as cash_in,
      coalesce(sum(amount_tzs) filter (where direction = 'out'), 0) as cash_out
    from payments p, r where p.archived_at is null and p.payment_date between r.d1 and r.d2
  ),
  bal as (
    select
      (select coalesce(sum(balance_tzs) filter (where balance_tzs > 0), 0) from v_sales where status = 'completed') as customers,
      (select coalesce(sum(balance_tzs), 0) from v_purchases)
      + (select coalesce(sum(balance_tzs), 0) from v_expenses where vehicle_id is not null)
      + (select coalesce(sum(balance_tzs), 0) from v_containers) as suppliers
  ),
  att as (select count(*)::int as n from v_needs_attention where severity <> 'info')
  select jsonb_build_object(
    'vehicles', jsonb_build_object(
      'total', veh.total, 'inStock', veh.in_stock, 'sold', veh.sold,
      'inTransit', veh.in_transit, 'reserved', veh.reserved),
    'investment', jsonb_build_object(
      'pkrSent', inv.pkr_sent, 'pkrConverted', inv.pkr_converted,
      'jpyReceived', inv.jpy_received, 'jpyNet', inv.jpy_net, 'jpySpent', jpy.jpy_spent,
      'jpyRemaining', jpy_all.remaining, 'bankFeesPkr', inv.bank_fees_pkr,
      'conversionJpy', inv.conversion_jpy, 'feesPkr', inv.fees_pkr),
    'costs', jsonb_build_object(
      'purchases', cost.purchases, 'freight', cost.freight,
      'vehicleExpenses', cost.vehicle_expenses,
      'landed', cost.purchases + cost.freight + cost.vehicle_expenses,
      'landedAllVehicles', veh.landed_all),
    'sales', jsonb_build_object(
      'total', sold.sales, 'soldCount', sold.sold_count, 'landedSold', sold.landed_sold,
      'profit', sold.profit, 'gains', sold.gains, 'losses', sold.losses,
      'stockValue', veh.stock_value, 'generalExpenses', cost.general_expenses,
      'profitAfterGeneral', sold.profit - cost.general_expenses),
    'cash', jsonb_build_object(
      'in', cash.cash_in, 'out', cash.cash_out, 'net', cash.cash_in - cash.cash_out,
      'customerOutstanding', bal.customers, 'supplierOutstanding', bal.suppliers),
    'checks', jsonb_build_object(
      'unlinkedCosts', round(cost_all.total - veh.landed_all, 2),
      'needsAttention', att.n)
  )
  from veh, sold, inv, jpy, jpy_all, cost, cost_all, cash, bal, att;
$$;
