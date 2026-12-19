begin;
create table public.erp_roles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name=btrim(name) and length(name) between 1 and 48
    and lower(name) not in ('administrator','admin','no role')),
  modules text[] not null default '{}' check (modules <@ array['sales','orders','inventory','invoices'])
);
create unique index erp_role_name on public.erp_roles(lower(name));
insert into public.erp_roles(name,modules) values
  ('Sales team','{sales,orders}'),('Warehouse','{orders,inventory}'),
  ('Accounts','{sales,invoices}'),('Operations manager','{sales,orders,inventory,invoices}');
create table public.erp_assignments (
  user_id uuid primary key references public.employees(user_id) on delete cascade,
  role_id uuid references public.erp_roles(id) on delete restrict,
  allowed text[] not null default '{}',
  blocked text[] not null default '{}',
  check ((allowed || blocked) <@ array['sales','orders','inventory','invoices']
         and not (allowed && blocked))
);

-- The default invoker context applies the existing active-profile and session policies.
create function public.erp_is_admin() returns boolean
language sql stable security invoker set search_path='' as $$
  select exists(select from public.employees where user_id=auth.uid() and is_admin and active)
$$;
revoke all on function public.erp_is_admin() from public,anon;
grant execute on function public.erp_is_admin() to authenticated;
alter table public.erp_roles enable row level security;
alter table public.erp_assignments enable row level security;
revoke all on public.erp_roles,public.erp_assignments from public,anon,authenticated;
grant select,insert,update,delete on public.erp_roles,public.erp_assignments to authenticated;
create policy manage_roles on public.erp_roles for all to authenticated
  using ((select public.erp_is_admin())) with check ((select public.erp_is_admin()));
create policy manage_assignments on public.erp_assignments for all to authenticated
  using ((select public.erp_is_admin())) with check ((select public.erp_is_admin()));

-- Read only the caller's permissions. Never accept a caller-supplied user ID.
create function public.can_access_module(module_key text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(
    select from public.employees e
    left join public.erp_assignments a on a.user_id=e.user_id
    left join public.erp_roles r on r.id=a.role_id
    where e.user_id=auth.uid() and e.active
      and e.revoked_through < (auth.jwt()->>'iat')::bigint
      and module_key in ('sales','orders','inventory','invoices')
      and (e.is_admin or (
        (module_key=any(r.modules) or module_key=any(a.allowed))
        and not module_key=any(a.blocked)
      ))
  )
$$;
revoke all on function public.can_access_module(text) from public,anon;
grant execute on function public.can_access_module(text) to authenticated;
create table public.erp_modules (
  module_key text primary key,
  title text not null,
  metric text not null,
  amount numeric not null default 0
);
insert into public.erp_modules(module_key,title,metric) values
  ('sales','Sales','Sales this month'),('orders','Orders','Open orders'),
  ('inventory','Inventory','Inventory items'),('invoices','Invoices','Pending invoices');
alter table public.erp_modules enable row level security;
revoke all on public.erp_modules from public,anon,authenticated;
grant select on public.erp_modules to authenticated;
create policy allowed_modules on public.erp_modules for select to authenticated
  using (public.can_access_module(module_key));
commit;
