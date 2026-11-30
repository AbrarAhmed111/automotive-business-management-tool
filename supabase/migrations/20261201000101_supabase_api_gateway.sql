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
