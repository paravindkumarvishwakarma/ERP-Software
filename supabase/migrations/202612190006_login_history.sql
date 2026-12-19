begin;
-- Authenticated ERP sign-ins only. Never persist passwords or bearer tokens.
create table public.erp_login_history (
  login_id bigint generated always as identity primary key,
  auth_session uuid unique not null,
  employee_id uuid not null,
  employee_name text not null,
  employee_email text,
  login_at timestamptz not null,
  logout_at timestamptz,
  expires_at timestamptz not null,
  login_ip text,
  user_agent text,
  search_text text generated always as
    (employee_name || ' ' || coalesce(employee_email,'') || ' ' || coalesce(login_ip,'')) stored
);
create index login_history_time on public.erp_login_history(login_at desc);
alter table public.erp_login_history enable row level security;
revoke all on public.erp_login_history from public,anon,authenticated,service_role;
grant select(login_id,employee_id,employee_name,employee_email,login_at,logout_at,
  expires_at,login_ip,user_agent,search_text) on public.erp_login_history to authenticated;

create function public.erp_session_exists() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from auth.sessions where id=(auth.jwt()->>'session_id')::uuid
    and user_id=auth.uid())
$$;
revoke all on function public.erp_session_exists() from public,anon;
grant execute on function public.erp_session_exists() to authenticated;
create policy admin_login_history on public.erp_login_history for select to authenticated
  using ((select public.erp_is_admin()) and (select public.erp_session_exists()));

-- Look up the verified session and approved profile on the server. The client
-- cannot choose another user, device, login time, or IP for this event.
create function public.erp_log_login() returns boolean
language plpgsql security definer set search_path='' as $$
declare
  sid uuid := (auth.jwt()->>'session_id')::uuid;
begin
  insert into public.erp_login_history
    (auth_session,employee_id,employee_name,employee_email,login_at,expires_at,login_ip,user_agent)
  select s.id,e.user_id,e.display_name,u.email,s.created_at,
    to_timestamp((auth.jwt()->>'exp')::bigint),
    nullif(left(to_jsonb(s)->>'ip',64),''),
    nullif(left(to_jsonb(s)->>'user_agent',512),'')
  from auth.sessions s join public.employees e on e.user_id=s.user_id
    join auth.users u on u.id=s.user_id
  where s.id=sid and s.user_id=auth.uid() and e.active
    and e.revoked_through < (auth.jwt()->>'iat')::bigint
  on conflict (auth_session) do nothing;
  return found or (public.erp_session_exists() and exists(
    select from public.erp_login_history h join public.employees e on e.user_id=h.employee_id
    where h.auth_session=sid and h.employee_id=auth.uid() and h.logout_at is null and e.active
      and e.revoked_through < (auth.jwt()->>'iat')::bigint));
end;
$$;

-- Called after Auth confirms local sign-out. The still-signed JWT identifies
-- the caller but cannot mark a session as logged out while it still exists.
create function public.erp_log_logout() returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if public.erp_session_exists() then return false; end if;
  update public.erp_login_history set logout_at=clock_timestamp()
    where auth_session=(auth.jwt()->>'session_id')::uuid
    and employee_id=auth.uid() and logout_at is null;
  return found;
end;
$$;
revoke all on function public.erp_log_login(),public.erp_log_logout() from public,anon;
grant execute on function public.erp_log_login(),public.erp_log_logout() to authenticated;

create view public.erp_logins with (security_invoker=true) as
  select login_id,employee_id,employee_name,employee_email,login_at,logout_at,
    expires_at,login_ip,user_agent,search_text,
    case when logout_at is not null then 'out'
      when expires_at<=now() then 'expired' else 'unconfirmed' end as state
  from public.erp_login_history;
revoke all on public.erp_logins from public,anon;
grant select on public.erp_logins to authenticated;
commit;
