-- @supabase-only
-- The app writes a few audit entries itself (Excel import summary, settings changes, file
-- removals). Allow the active owner to add entries in their own name only. The log stays
-- append-only: no update or delete rights exist for this table.

grant insert on table public.audit_logs to authenticated;

drop policy if exists audit_logs_insert on public.audit_logs;
create policy audit_logs_insert on public.audit_logs for insert to authenticated
  with check ((select public.app_is_active_user()) and actor_id = (select auth.uid()));
