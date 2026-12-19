begin;
alter table public.employees
  add column is_admin boolean not null default false,
  add column revoked_through bigint not null default 0;
grant select (is_admin) on public.employees to authenticated;
grant select, update (display_name,active,revoked_through) on public.employees to service_role;
create policy "Require a fresh login after revocation" on public.employees
  as restrictive for select to authenticated
  using (revoked_through < ((select auth.jwt())->>'iat')::bigint);

-- Only the Edge Function can query this directory through the API.
create view public.staff_directory as
  select e.user_id,e.display_name,e.active,u.email,u.last_sign_in_at
  from public.employees e join auth.users u on u.id=e.user_id
  where not e.is_admin;
revoke all on public.staff_directory from public, anon, authenticated;
grant select on public.staff_directory to service_role;
commit;
