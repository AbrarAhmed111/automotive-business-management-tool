-- Auto Business Dashboard: full database setup for Supabase.
-- Paste this whole file into Supabase -> SQL Editor -> New query, and click Run (once, on an empty project).
-- Generated from supabase/migrations; do not edit by hand.

-- ===== 20261130000001_schema.sql =====
-- Automotive Business Dashboard — core schema.
-- Portable PostgreSQL (runs on Supabase Postgres and on the embedded PGlite
-- database used for local development).
--
-- Money conventions
--   * All money is numeric. Original amount + currency + the actual rate used
--     are stored on every row. The TZS value is a STORED generated column, so
--     it is fixed at save time from the row's own rate and never changes when a
--     default/indicative rate changes.
--   * Rates are "TZS per 1 unit" of the row currency (TZS rows: rate ignored).
--   * Investment rows use "JPY per 1 PKR".

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function app_touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(nullif(current_setting('app.user_id', true), '')::uuid, new.updated_by);
  return new;
end $$;

create or replace function app_set_created_by() returns trigger
language plpgsql as $$
begin
  if new.created_by is null then
    new.created_by := nullif(current_setting('app.user_id', true), '')::uuid;
  end if;
  new.updated_by := new.created_by;
  return new;
end $$;

-- Human readable codes: PREFIX-0001. Generated when the code is left empty.
create table code_counters (
  prefix text primary key,
  last_value integer not null default 0
);

create or replace function app_next_code(p_prefix text, p_table regclass, p_col text default 'code')
returns text language plpgsql as $$
declare
  v_n integer;
  v_code text;
  v_exists boolean;
begin
  loop
    insert into code_counters(prefix, last_value) values (p_prefix, 1)
    on conflict (prefix) do update set last_value = code_counters.last_value + 1
    returning last_value into v_n;
    v_code := p_prefix || '-' || lpad(v_n::text, 4, '0');
    execute format('select exists(select 1 from %s where %I = $1)', p_table, p_col)
      into v_exists using v_code;
    exit when not v_exists;
  end loop;
  return v_code;
end $$;

create or replace function app_fill_code() returns trigger
language plpgsql as $$
begin
  if new.code is null or btrim(new.code) = '' then
    new.code := app_next_code(tg_argv[0], tg_relid::regclass);
  else
    new.code := btrim(new.code);
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Users / settings / lists
-- ---------------------------------------------------------------------------

create table profiles (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  full_name text,
  role text not null default 'owner' check (role in ('owner', 'viewer')),
  is_active boolean not null default true,
  -- Only used by the local (non-Supabase) auth provider. scrypt hash.
  password_hash text,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table business_settings (
  id integer primary key default 1 check (id = 1),
  business_name text not null default 'My Automotive Business',
  address text,
  phone text,
  email text,
  reporting_currency text not null default 'TZS',
  timezone text not null default 'Africa/Dar_es_Salaam',
  -- Indicative/default rates offered as suggestions in forms only.
  -- { "JPY": "17.5", "USD": "2600", "PKR_JPY": "0.53" }
  default_rates jsonb not null default '{}'::jsonb,
  long_in_stock_days integer not null default 90 check (long_in_stock_days > 0),
  updated_at timestamptz not null default now()
);
insert into business_settings (id) values (1);

create table currencies (
  code text primary key,
  name text not null,
  symbol text not null,
  decimals integer not null default 0,
  sort integer not null default 0
);

create table lookups (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('vehicle_source', 'payment_method', 'supplier_type', 'purchase_source')),
  value text not null,
  sort integer not null default 0,
  is_active boolean not null default true,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  unique (kind, value)
);

create table vehicle_statuses (
  name text primary key,
  sort integer not null default 0,
  is_in_transit boolean not null default false,
  is_system boolean not null default false,
  is_active boolean not null default true,
  color text not null default 'slate'
);

create table expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  type text not null check (type in ('vehicle', 'general')),
  sort integer not null default 0,
  is_system boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Parties
-- ---------------------------------------------------------------------------

create table suppliers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  supplier_type text not null default 'Other',
  country text,
  contact_person text,
  phone text,
  email text,
  address text,
  notes text,
  is_active boolean not null default true,
  created_by uuid, updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create table buyers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  full_name text not null,
  phone text,
  email text,
  location text,
  notes text,
  created_by uuid, updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Containers & vehicles
-- ---------------------------------------------------------------------------

create table containers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  shipment_date date,
  supplier_id uuid references suppliers(id) on delete set null,
  shipping_company text,
  container_ref text,
  bl_number text,
  freight_amount numeric(20, 2) check (freight_amount is null or freight_amount >= 0),
  freight_currency text references currencies(code),
  rate numeric(20, 8) check (rate is null or rate > 0),
  freight_tzs numeric(24, 4) generated always as (
    case
      when freight_amount is null then null
      when freight_currency = 'TZS' then freight_amount
      when rate is null then null
      else freight_amount * rate
    end
  ) stored,
  notes text,
  created_by uuid, updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create table vehicles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  source text not null default 'Japan Import',
  make text not null,
  model text not null,
  variant text,
  year integer check (year is null or year between 1950 and 2100),
  engine text,
  color text,
  chassis_number text,
  registration_number text,
  mileage integer check (mileage is null or mileage >= 0),
  transmission text,
  fuel_type text,
  purchase_date date,
  status text not null default 'Purchased' references vehicle_statuses(name) on update cascade,
  container_id uuid references containers(id) on delete set null,
  freight_share_pct numeric(9, 4) check (freight_share_pct is null or (freight_share_pct >= 0 and freight_share_pct <= 100)),
  location text,
  expected_price_tzs numeric(20, 2) check (expected_price_tzs is null or expected_price_tzs >= 0),
  notes text,
  created_by uuid, updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create table vehicle_status_history (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references vehicles(id) on delete cascade,
  old_status text,
  new_status text not null,
  notes text,
  changed_by uuid,
  created_at timestamptz not null default now()
);

create or replace function app_vehicle_status_history() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    insert into vehicle_status_history(vehicle_id, old_status, new_status, changed_by, notes)
    values (new.id, null, new.status, nullif(current_setting('app.user_id', true), '')::uuid,
            nullif(current_setting('app.status_note', true), ''));
  elsif new.status is distinct from old.status then
    insert into vehicle_status_history(vehicle_id, old_status, new_status, changed_by, notes)
    values (new.id, old.status, new.status, nullif(current_setting('app.user_id', true), '')::uuid,
            nullif(current_setting('app.status_note', true), ''));
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Money records
-- ---------------------------------------------------------------------------

create table vehicle_purchases (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  vehicle_id uuid not null references vehicles(id) on delete restrict,
  purchase_source text,
  purchase_date date,
  supplier_id uuid references suppliers(id) on delete set null,
  seller_text text,
  currency text not null references currencies(code),
  amount numeric(20, 2) not null check (amount >= 0),
  rate numeric(20, 8) check (rate is null or rate > 0),
  amount_tzs numeric(24, 4) generated always as (
    case when currency = 'TZS' then amount when rate is null then null else amount * rate end
  ) stored,
  legacy_payment_status text,
  document_ref text,
  notes text,
  created_by uuid, updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create table expenses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  expense_date date,
  vehicle_id uuid references vehicles(id) on delete restrict,
  scope text generated always as (case when vehicle_id is null then 'general' else 'vehicle' end) stored,
  category_id uuid not null references expense_categories(id),
  description text,
  currency text not null references currencies(code),
  amount numeric(20, 2) not null check (amount >= 0),
  rate numeric(20, 8) check (rate is null or rate > 0),
  amount_tzs numeric(24, 4) generated always as (
    case when currency = 'TZS' then amount when rate is null then null else amount * rate end
  ) stored,
  supplier_id uuid references suppliers(id) on delete set null,
  payee text,
  legacy_payment_status text,
  receipt_ref text,
  notes text,
  created_by uuid, updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create table investments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  txn_date date,
  transfer_ref text,
  amount_pkr numeric(20, 2) not null check (amount_pkr >= 0),
  bank_charges_pkr numeric(20, 2) not null default 0 check (bank_charges_pkr >= 0),
  rate_jpy_per_pkr numeric(20, 8) check (rate_jpy_per_pkr is null or rate_jpy_per_pkr > 0),
  conversion_charges_jpy numeric(20, 2) not null default 0 check (conversion_charges_jpy >= 0),
  net_pkr numeric(20, 2) generated always as (amount_pkr - bank_charges_pkr) stored,
  jpy_received numeric(24, 4) generated always as (
    case when rate_jpy_per_pkr is null then null else (amount_pkr - bank_charges_pkr) * rate_jpy_per_pkr end
  ) stored,
  net_jpy numeric(24, 4) generated always as (
    case when rate_jpy_per_pkr is null then null
         else (amount_pkr - bank_charges_pkr) * rate_jpy_per_pkr - conversion_charges_jpy end
  ) stored,
  fees_pkr_equiv numeric(24, 4) generated always as (
    bank_charges_pkr + case when rate_jpy_per_pkr is null then 0 else conversion_charges_jpy / rate_jpy_per_pkr end
  ) stored,
  supplier_id uuid references suppliers(id) on delete set null,
  exchange_company text,
  notes text,
  created_by uuid, updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create table sales (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  vehicle_id uuid not null references vehicles(id) on delete restrict,
  buyer_id uuid references buyers(id) on delete set null,
  sale_date date,
  currency text not null default 'TZS' references currencies(code),
  price numeric(20, 2) not null check (price >= 0),
  rate numeric(20, 8) check (rate is null or rate > 0),
  price_tzs numeric(24, 4) generated always as (
    case when currency = 'TZS' then price when rate is null then null else price * rate end
  ) stored,
  discount_tzs numeric(20, 2) not null default 0 check (discount_tzs >= 0),
  selling_expenses_tzs numeric(20, 2) not null default 0 check (selling_expenses_tzs >= 0),
  status text not null default 'completed' check (status in ('reserved', 'completed', 'cancelled')),
  -- Vehicle status before the sale was created, restored on cancellation.
  previous_vehicle_status text,
  notes text,
  created_by uuid, updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

-- A vehicle can have only one active (reserved or completed) sale.
create unique index sales_one_active_per_vehicle
  on sales(vehicle_id) where status in ('reserved', 'completed') and archived_at is null;

create table payments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  payment_date date not null,
  direction text not null check (direction in ('in', 'out')),
  payment_type text not null check (payment_type in (
    'vehicle_purchase', 'container_freight', 'vehicle_expense',
    'general_expense', 'customer_sale', 'other')),
  vehicle_id uuid references vehicles(id) on delete set null,
  container_id uuid references containers(id) on delete set null,
  related_type text check (related_type in ('purchase', 'expense', 'container', 'sale')),
  related_id uuid,
  supplier_id uuid references suppliers(id) on delete set null,
  buyer_id uuid references buyers(id) on delete set null,
  counterparty text,
  currency text not null references currencies(code),
  amount numeric(20, 2) not null check (amount > 0),
  rate numeric(20, 8) check (rate is null or rate > 0),
  amount_tzs numeric(24, 4) generated always as (
    case when currency = 'TZS' then amount when rate is null then null else amount * rate end
  ) stored,
  method text,
  reference text,
  notes text,
  created_by uuid, updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  check ((related_type is null) = (related_id is null))
);

create table documents (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in (
    'vehicle', 'container', 'purchase', 'expense', 'sale', 'payment', 'investment', 'supplier', 'buyer')),
  entity_id uuid not null,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0),
  category text not null default 'other',
  is_primary boolean not null default false,
  uploaded_by uuid,
  created_at timestamptz not null default now()
);

create table audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  entity_code text,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create or replace function app_audit() returns trigger
language plpgsql as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_id uuid;
  v_code text;
  v_action text;
begin
  if tg_op = 'INSERT' then
    v_after := to_jsonb(new); v_id := new.id; v_action := 'create';
  elsif tg_op = 'UPDATE' then
    v_before := to_jsonb(old); v_after := to_jsonb(new); v_id := new.id;
    v_action := case
      when old.archived_at is null and new.archived_at is not null then 'archive'
      when old.archived_at is not null and new.archived_at is null then 'restore'
      else 'update' end;
    -- Skip no-op updates
    if (v_before - 'updated_at' - 'updated_by') = (v_after - 'updated_at' - 'updated_by') then
      return new;
    end if;
  else
    v_before := to_jsonb(old); v_id := old.id; v_action := 'delete';
  end if;
  v_code := coalesce(v_after ->> 'code', v_before ->> 'code');
  insert into audit_logs(actor_id, action, entity_type, entity_id, entity_code, before_data, after_data)
  values (nullif(current_setting('app.user_id', true), '')::uuid, v_action, tg_table_name, v_id, v_code,
          v_before - 'password_hash', v_after - 'password_hash');
  return coalesce(new, old);
end $$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create trigger suppliers_code before insert on suppliers for each row execute function app_fill_code('SUP');
create trigger buyers_code before insert on buyers for each row execute function app_fill_code('BUY');
create trigger containers_code before insert on containers for each row execute function app_fill_code('CONT');
create trigger vehicles_code before insert on vehicles for each row execute function app_fill_code('VEH');
create trigger purchases_code before insert on vehicle_purchases for each row execute function app_fill_code('PUR');
create trigger expenses_code before insert on expenses for each row execute function app_fill_code('EXP');
create trigger investments_code before insert on investments for each row execute function app_fill_code('INV');
create trigger sales_code before insert on sales for each row execute function app_fill_code('SAL');
create trigger payments_code before insert on payments for each row execute function app_fill_code('PAY');

do $$
declare t text;
begin
  foreach t in array array['suppliers','buyers','containers','vehicles','vehicle_purchases','expenses','investments','sales','payments']
  loop
    execute format('create trigger %I before insert on %I for each row execute function app_set_created_by()', t || '_created_by', t);
    execute format('create trigger %I before update on %I for each row execute function app_touch_updated_at()', t || '_touch', t);
    execute format('create trigger %I after insert or update or delete on %I for each row execute function app_audit()', t || '_audit', t);
  end loop;
end $$;

create trigger vehicles_status_history after insert or update of status on vehicles
  for each row execute function app_vehicle_status_history();

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

create index vehicles_container_idx on vehicles(container_id);
create index vehicles_status_idx on vehicles(status);
create index vehicles_chassis_idx on vehicles(lower(chassis_number));
create index purchases_vehicle_idx on vehicle_purchases(vehicle_id);
create index purchases_supplier_idx on vehicle_purchases(supplier_id);
create index expenses_vehicle_idx on expenses(vehicle_id);
create index expenses_category_idx on expenses(category_id);
create index expenses_date_idx on expenses(expense_date);
create index sales_vehicle_idx on sales(vehicle_id);
create index sales_buyer_idx on sales(buyer_id);
create index payments_vehicle_idx on payments(vehicle_id);
create index payments_container_idx on payments(container_id);
create index payments_related_idx on payments(related_type, related_id);
create index payments_date_idx on payments(payment_date);
create index documents_entity_idx on documents(entity_type, entity_id);
create index audit_entity_idx on audit_logs(entity_type, entity_id);
create index audit_created_idx on audit_logs(created_at desc);
create index status_history_vehicle_idx on vehicle_status_history(vehicle_id, created_at desc);


-- ===== 20261130000002_seed_lists.sql =====
-- Default list values (from the "Lists" sheet of the original Excel tracker).

insert into currencies (code, name, symbol, decimals, sort) values
  ('TZS', 'Tanzanian Shilling', 'TSh', 0, 1),
  ('JPY', 'Japanese Yen', '¥', 0, 2),
  ('USD', 'US Dollar', '$', 2, 3),
  ('PKR', 'Pakistani Rupee', 'Rs', 0, 4);

insert into vehicle_statuses (name, sort, is_in_transit, is_system, color) values
  ('Purchased', 1, false, true, 'slate'),
  ('In Transit', 2, true, true, 'sky'),
  ('Arrived', 3, false, false, 'indigo'),
  ('Customs Clearance', 4, false, false, 'violet'),
  ('Ready for Sale', 5, false, true, 'emerald'),
  ('Reserved', 6, false, true, 'amber'),
  ('Sold', 7, false, true, 'zinc'),
  ('Archived', 99, false, true, 'stone');

insert into expense_categories (name, type, sort, is_system) values
  ('RIKSO', 'vehicle', 1, true),
  ('Inspection Charges', 'vehicle', 2, true),
  ('Repair and Maintenance', 'vehicle', 3, true),
  ('Local Transport', 'vehicle', 4, true),
  ('Port Charges', 'vehicle', 5, true),
  ('Customs / Duties', 'vehicle', 6, true),
  ('Clearing Charges', 'vehicle', 7, true),
  ('Registration Charges', 'vehicle', 8, true),
  ('Auction Fees', 'vehicle', 9, true),
  ('Insurance', 'vehicle', 10, true),
  ('VAT', 'vehicle', 11, true),
  ('Direct Shipping (non-container)', 'vehicle', 12, true),
  ('Other Expenses', 'vehicle', 13, true),
  ('Office Rent', 'general', 101, true),
  ('Internet', 'general', 102, true),
  ('Salaries', 'general', 103, true),
  ('Marketing', 'general', 104, true),
  ('Bank Charges', 'general', 105, true),
  ('Fuel', 'general', 106, true),
  ('Other General Expense', 'general', 107, true);

insert into lookups (kind, value, sort, is_system) values
  ('vehicle_source', 'Japan Import', 1, true),
  ('vehicle_source', 'Local Tanzania', 2, true),
  ('purchase_source', 'Japan', 1, true),
  ('purchase_source', 'Tanzania', 2, true),
  ('payment_method', 'Cash', 1, true),
  ('payment_method', 'Bank Transfer', 2, true),
  ('payment_method', 'Mobile Money', 3, true),
  ('payment_method', 'Card', 4, true),
  ('payment_method', 'Other', 5, true),
  ('supplier_type', 'Auction / Exporter', 1, true),
  ('supplier_type', 'Local Seller', 2, true),
  ('supplier_type', 'Shipping', 3, true),
  ('supplier_type', 'Inspection', 4, true),
  ('supplier_type', 'Clearing Agent', 5, true),
  ('supplier_type', 'Transport', 6, true),
  ('supplier_type', 'Repair / Garage', 7, true),
  ('supplier_type', 'Exchange / Bank', 8, true),
  ('supplier_type', 'Other', 9, true);


-- ===== 20261130000003_views.sql =====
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


-- ===== 20261130000100_supabase_security.sql =====
-- @supabase-only
-- Row Level Security and storage for the hosted Supabase project.
-- (Skipped by the local embedded database, which has no auth/storage schema.)
--
-- The app reads and writes through a server-only database connection after it
-- has verified the signed-in user's session. RLS is still enabled on every
-- table so the public anon key can never read or change anything through the
-- Supabase REST API, and signed-in users only get access when their profile
-- is active.

create or replace function public.app_is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_active);
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'business_settings', 'currencies', 'lookups', 'vehicle_statuses', 'expense_categories',
    'suppliers', 'buyers', 'containers', 'vehicles', 'vehicle_status_history', 'vehicle_purchases',
    'expenses', 'investments', 'sales', 'payments', 'documents', 'audit_logs', 'code_counters']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    if t = 'audit_logs' then
      execute format('create policy %I on public.%I for select to authenticated using (public.app_is_active_user())', t || '_read', t);
    elsif t <> 'code_counters' then
      execute format('create policy %I on public.%I for all to authenticated using (public.app_is_active_user()) with check (public.app_is_active_user())', t || '_owner', t);
    end if;
  end loop;
end $$;

-- Views run with the caller's permissions so RLS applies to them too.
do $$
declare v text;
begin
  foreach v in array array[
    'v_container_shares', 'v_vehicle_freight', 'v_purchases', 'v_expenses', 'v_containers',
    'v_sales', 'v_vehicles', 'v_jpy_ledger', 'v_supplier_balances', 'v_needs_attention']
  loop
    execute format('alter view public.%I set (security_invoker = true)', v);
    execute format('revoke all on public.%I from anon', v);
  end loop;
end $$;

revoke execute on function public.dashboard_kpis(date, date) from anon;

-- Private bucket for vehicle photos and business documents (signed URLs only).
insert into storage.buckets (id, name, public, file_size_limit)
values ('documents', 'documents', false, 15728640)
on conflict (id) do update set public = false;


-- ===== 20261201000101_supabase_api_gateway.sql =====
-- @supabase-only
-- Lets the server use the database through the Supabase API with only the project URL and the
-- publishable key. Every request carries the signed-in owner's session (JWT), so it runs as the
-- `authenticated` role with Row Level Security; there is no privileged connection in the app.

-- Trigger functions write to tables the signed-in user cannot write directly
-- (audit log, code counters), so they run with the table owner's rights.
alter function public.app_audit() security definer set search_path = public;
alter function public.app_next_code(text, regclass, text) security definer set search_path = public;
alter function public.app_fill_code() security definer set search_path = public;
alter function public.app_vehicle_status_history() security definer set search_path = public;

create or replace function public.app_is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.is_active and p.role = 'owner'
  );
$$;

-- Profile of the signed-in user (null if none).
create or replace function public.app_me()
returns table (id uuid, email text, full_name text, role text, is_active boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.email, p.full_name, p.role, p.is_active from public.profiles p where p.id = auth.uid();
$$;

-- Called right after sign-in. The first user to sign in becomes the owner; anyone else is refused.
-- Returns 'ok', 'inactive' or 'denied'.
create or replace function public.app_claim_login() returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_active boolean;
begin
  if v_uid is null then return 'denied'; end if;
  select is_active into v_active from public.profiles where id = v_uid;
  if found then
    if not v_active then return 'inactive'; end if;
    update public.profiles set last_login_at = now() where id = v_uid;
    return 'ok';
  end if;
  -- Serialise the "first user" check.
  lock table public.profiles in exclusive mode;
  if exists (select 1 from public.profiles) then return 'denied'; end if;
  insert into public.profiles (id, email, full_name, role, last_login_at)
  select u.id, u.email, u.raw_user_meta_data ->> 'full_name', 'owner', now()
  from auth.users u where u.id = v_uid;
  return 'ok';
end $$;

-- Runs one statement for the signed-in owner and returns the rows as JSON text.
-- Parameters ($1, $2, ...) are passed as text and bound as quoted literals, so Postgres infers
-- their types exactly as it would for real parameters. The statement is always wrapped in a
-- subquery or CTE, so a second statement cannot be smuggled in.
create or replace function public.app_sql(q text, p text[] default '{}') returns text
language plpgsql volatile security invoker set search_path = public as $$
declare
  v_sql text := q;
  v_wrapped text;
  v_result text;
  i int;
begin
  if not public.app_is_owner() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  perform set_config('app.user_id', auth.uid()::text, true);

  -- Exactly one statement: values arrive separately in p, so the template never needs ';'.
  v_sql := regexp_replace(v_sql, ';\s*$', '');
  if position(';' in v_sql) > 0 then
    raise exception 'Only one statement is allowed' using errcode = '42501';
  end if;

  -- Mark placeholders first ($10 before $1), then fill them, so values never get re-substituted.
  for i in reverse coalesce(array_length(p, 1), 0) .. 1 loop
    v_sql := regexp_replace(v_sql, '\$' || i || '(?![0-9])', chr(1) || i || chr(1), 'g');
  end loop;
  for i in 1 .. coalesce(array_length(p, 1), 0) loop
    v_sql := replace(v_sql, chr(1) || i || chr(1), quote_nullable(p[i]));
  end loop;

  if v_sql ~* '^\s*(select|with|values)\M' then
    v_wrapped := 'select coalesce(json_agg(__r), ''[]'')::text from (' || v_sql || ') __r';
  elsif v_sql ~* '^\s*(insert|update|delete)\M' then
    if v_sql ~* '\mreturning\M' then
      v_wrapped := 'with __r as (' || v_sql || ') select coalesce(json_agg(__r), ''[]'')::text from __r';
    else
      v_wrapped := 'with __r as (' || v_sql || ') select ''[]''::text';
    end if;
  else
    raise exception 'Statement type not allowed' using errcode = '42501';
  end if;

  execute v_wrapped into v_result;
  return v_result;
end $$;

revoke all on function public.app_sql(text, text[]) from public, anon;
revoke all on function public.app_me() from public, anon;
revoke all on function public.app_claim_login() from public, anon;
revoke all on function public.app_is_owner() from public, anon;
grant execute on function public.app_sql(text, text[]) to authenticated;
grant execute on function public.app_me() to authenticated;
grant execute on function public.app_claim_login() to authenticated;
grant execute on function public.app_is_owner() to authenticated;

-- Private document bucket: only the active owner can read or write files in it.
drop policy if exists documents_owner_select on storage.objects;
drop policy if exists documents_owner_insert on storage.objects;
drop policy if exists documents_owner_update on storage.objects;
drop policy if exists documents_owner_delete on storage.objects;
create policy documents_owner_select on storage.objects for select to authenticated
  using (bucket_id = 'documents' and public.app_is_owner());
create policy documents_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and public.app_is_owner());
create policy documents_owner_update on storage.objects for update to authenticated
  using (bucket_id = 'documents' and public.app_is_owner());
create policy documents_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and public.app_is_owner());


-- ===== 20261201000102_supabase_grants.sql =====
-- @supabase-only
-- Table rights for the signed-in role, plus faster RLS checks.
--
-- Newer Supabase projects no longer grant the API roles access to new tables automatically,
-- so the owner's session (role `authenticated`) could not read or write anything. Row Level
-- Security still decides which rows that role may touch (only an active owner: see policies).

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
do $$ begin
  if to_regclass('public.app_migrations') is not null then
    revoke all on table public.app_migrations from authenticated;
  end if;
end $$;
-- Writes to these go only through security-definer triggers, never directly.
revoke insert, update, delete on table public.audit_logs from authenticated;
revoke insert, update, delete on table public.code_counters from authenticated;
-- Tables added by later migrations get the same rights.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;

-- `(select fn())` is evaluated once per query instead of once per row.
do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'business_settings', 'currencies', 'lookups', 'vehicle_statuses', 'expense_categories',
    'suppliers', 'buyers', 'containers', 'vehicles', 'vehicle_status_history', 'vehicle_purchases',
    'expenses', 'investments', 'sales', 'payments', 'documents']
  loop
    execute format('drop policy if exists %I on public.%I', t || '_owner', t);
    execute format('create policy %I on public.%I for all to authenticated using ((select public.app_is_active_user())) with check ((select public.app_is_active_user()))', t || '_owner', t);
  end loop;
  drop policy if exists audit_logs_read on public.audit_logs;
  create policy audit_logs_read on public.audit_logs for select to authenticated using ((select public.app_is_active_user()));
end $$;


-- ===== 20261201000103_supabase_audit_insert.sql =====
-- @supabase-only
-- The app writes a few audit entries itself (Excel import summary, settings changes, file
-- removals). Allow the active owner to add entries in their own name only. The log stays
-- append-only: no update or delete rights exist for this table.

grant insert on table public.audit_logs to authenticated;

drop policy if exists audit_logs_insert on public.audit_logs;
create policy audit_logs_insert on public.audit_logs for insert to authenticated
  with check ((select public.app_is_active_user()) and actor_id = (select auth.uid()));


create table if not exists app_migrations (name text primary key, applied_at timestamptz not null default now());
alter table app_migrations enable row level security;
revoke all on app_migrations from anon, authenticated;
insert into app_migrations(name) values ('20261130000001_schema.sql'),('20261130000002_seed_lists.sql'),('20261130000003_views.sql'),('20261130000100_supabase_security.sql'),('20261201000101_supabase_api_gateway.sql'),('20261201000102_supabase_grants.sql'),('20261201000103_supabase_audit_insert.sql') on conflict do nothing;
