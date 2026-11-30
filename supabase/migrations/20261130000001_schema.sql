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
