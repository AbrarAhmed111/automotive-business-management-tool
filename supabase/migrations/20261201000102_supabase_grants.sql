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
