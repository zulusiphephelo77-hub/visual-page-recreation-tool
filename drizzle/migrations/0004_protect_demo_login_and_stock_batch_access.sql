-- Keep credential hashes and patient cell numbers server-side; grant only safe columns for account summaries.
revoke select on public.staff_accounts from authenticated;
grant select (id, facility_id, staff_number, full_name, user_id, created_at) on public.staff_accounts to authenticated;
revoke select on public.patients from authenticated;
grant select (id, user_id, full_name, area, created_at) on public.patients to authenticated;

create table public.smartmed_login_attempts (
  attempt_key text primary key,
  window_started_at timestamptz not null default now(),
  attempts integer not null default 0,
  locked_until timestamptz
);
grant all on public.smartmed_login_attempts to service_role;
alter table public.smartmed_login_attempts enable row level security;

create or replace function public.smartmed_login_is_locked(_kind text, _subject text, _ip text)
returns boolean language sql stable security definer set search_path = public, extensions as $$
  with keys as (
    select 'account:' || encode(extensions.digest(lower(trim(_kind)) || ':' || lower(trim(_subject)), 'sha256'), 'hex') as attempt_key
    union all
    select 'ip:' || encode(extensions.digest(coalesce(nullif(trim(_ip), ''), 'unavailable'), 'sha256'), 'hex')
  )
  select exists (
    select 1 from public.smartmed_login_attempts a join keys k using (attempt_key)
    where a.locked_until > now()
  )
$$;

create or replace function public.smartmed_record_failed_login(_kind text, _subject text, _ip text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  v_account_key text := 'account:' || encode(extensions.digest(lower(trim(_kind)) || ':' || lower(trim(_subject)), 'sha256'), 'hex');
  v_ip_key text := 'ip:' || encode(extensions.digest(coalesce(nullif(trim(_ip), ''), 'unavailable'), 'sha256'), 'hex');
  v_key text;
  v_limit integer;
begin
  delete from public.smartmed_login_attempts where window_started_at < now() - interval '24 hours';
  for v_key, v_limit in select v.k, v.l from (values (v_account_key, 5), (v_ip_key, 20)) as v(k,l) loop
    insert into public.smartmed_login_attempts (attempt_key, window_started_at, attempts, locked_until)
    values (v_key, now(), 1, null)
    on conflict (attempt_key) do update set
      window_started_at = case
        when public.smartmed_login_attempts.window_started_at < now() - interval '15 minutes' then now()
        else public.smartmed_login_attempts.window_started_at end,
      attempts = case
        when public.smartmed_login_attempts.window_started_at < now() - interval '15 minutes' then 1
        else public.smartmed_login_attempts.attempts + 1 end,
      locked_until = case
        when (case
          when public.smartmed_login_attempts.window_started_at < now() - interval '15 minutes' then 1
          else public.smartmed_login_attempts.attempts + 1 end) >= v_limit then now() + interval '15 minutes'
        else null end;
  end loop;
end $$;

create or replace function public.smartmed_clear_login_lock(_kind text, _subject text)
returns void language sql security definer set search_path = public, extensions as $$
  delete from public.smartmed_login_attempts
  where attempt_key = 'account:' || encode(extensions.digest(lower(trim(_kind)) || ':' || lower(trim(_subject)), 'sha256'), 'hex')
$$;

revoke all on function public.smartmed_login_is_locked(text,text,text) from public, anon, authenticated;
revoke all on function public.smartmed_record_failed_login(text,text,text) from public, anon, authenticated;
revoke all on function public.smartmed_clear_login_lock(text,text) from public, anon, authenticated;
grant execute on function public.smartmed_login_is_locked(text,text,text) to service_role;
grant execute on function public.smartmed_record_failed_login(text,text,text) to service_role;
grant execute on function public.smartmed_clear_login_lock(text,text) to service_role;

create or replace function public.medicine_availability(_query text)
returns table (facility_id uuid, facility_name text, facility_kind text, area text, address text, lat double precision, lng double precision, medicine_id uuid, medicine_name text, status text, last_updated timestamptz)
language sql stable security definer set search_path = public as $$
  with m as (select id, name from public.medicines where name ilike '%' || trim(_query) || '%'),
  agg as (
    select b.facility_id, b.medicine_id,
      sum(case when b.expiry_date >= current_date then b.quantity else 0 end) as qty,
      sum(case when b.expiry_date >= current_date then b.avg_daily_use else 0 end) as adu,
      max(b.updated_at) as upd
    from public.stock_batches b join m on m.id = b.medicine_id group by 1,2
  )
  select f.id, f.name, f.kind, f.area, f.address, f.lat, f.lng, m.id, m.name,
    case when coalesce(a.qty,0) = 0 then 'not_available'
         when a.qty < 30 then 'low'
         else 'available' end,
    coalesce(a.upd, f.created_at)
  from m cross join public.facilities f
  left join agg a on a.facility_id = f.id and a.medicine_id = m.id
  where (public.is_patient() or public.is_staff()) and f.kind <> 'warehouse'
$$;
revoke all on function public.medicine_availability(text) from public, anon;
grant execute on function public.medicine_availability(text) to authenticated;