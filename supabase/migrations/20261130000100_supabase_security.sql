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
    execute format('alter table public.%I force row level security', t);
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
