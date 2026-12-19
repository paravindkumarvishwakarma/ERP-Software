begin;
-- Existing module grants remain View permissions. New actions default to denied.
create function public.erp_valid_actions(items text[]) returns boolean
language sql immutable set search_path='' as $$
  select items <@ array['sales.add','sales.edit','sales.delete',
    'orders.add','orders.edit','orders.delete','inventory.add','inventory.edit',
    'inventory.delete','invoices.add','invoices.edit','invoices.delete']
$$;
alter table public.erp_roles add column actions text[] not null default '{}'
  check(public.erp_valid_actions(actions));
alter table public.erp_assignments
  add column allow_actions text[] not null default '{}',
  add column block_actions text[] not null default '{}',
  add constraint valid_exceptions check(public.erp_valid_actions(allow_actions || block_actions)
    and not (allow_actions && block_actions));

create function public.erp_can(m text, op text) returns boolean
language sql stable security definer set search_path='' as $$
  select public.can_access_module(m) and op in ('view','add','edit','delete')
    and exists(
      select from public.employees e
      left join public.erp_assignments a on a.user_id=e.user_id
      left join public.erp_roles r on r.id=a.role_id
      where e.user_id=auth.uid() and (e.is_admin or op='view' or
        (((m||'.'||op)=any(r.actions) or (m||'.'||op)=any(a.allow_actions))
         and not (m||'.'||op)=any(a.block_actions)))
    )
$$;
revoke all on function public.erp_can(text,text) from public,anon;
grant execute on function public.erp_can(text,text) to authenticated;

create table public.erp_records (
  id uuid primary key default gen_random_uuid(),
  module_key text not null references public.erp_modules(module_key),
  description text not null check(length(btrim(description)) between 1 and 160),
  entry_date date not null,
  value numeric(14,2) not null check(value>=0 and value<'Infinity'::numeric),
  closed boolean not null default false,
  created_at timestamptz not null default now(),
  check(not closed or module_key in ('orders','invoices'))
);
create index records_by_module on public.erp_records(module_key,entry_date desc,created_at desc);
alter table public.erp_records enable row level security;
revoke all on public.erp_records from public,anon,authenticated;
grant select,delete on public.erp_records to authenticated;
grant insert(module_key,description,entry_date,value,closed),
  update(description,entry_date,value,closed) on public.erp_records to authenticated;
create policy read_records on public.erp_records for select to authenticated
  using (public.erp_can(module_key,'view'));
create policy add_records on public.erp_records for insert to authenticated
  with check (public.erp_can(module_key,'add'));
create policy edit_records on public.erp_records for update to authenticated
  using (public.erp_can(module_key,'edit')) with check (public.erp_can(module_key,'edit'));
create policy delete_records on public.erp_records for delete to authenticated
  using (public.erp_can(module_key,'delete'));

create view public.erp_overview with (security_invoker=true) as
select m.module_key,m.title,m.metric,
  public.erp_can(m.module_key,'add') as can_add,
  public.erp_can(m.module_key,'edit') as can_edit,
  public.erp_can(m.module_key,'delete') as can_delete,
  case when m.module_key='sales' then coalesce(sum(r.value) filter (
    where date_trunc('month',r.entry_date::timestamp)=date_trunc('month',now() at time zone 'Asia/Kolkata')),0)
    else count(r.id) filter (where not r.closed) end as amount
from public.erp_modules m left join public.erp_records r on m.module_key=r.module_key
group by m.module_key,m.title,m.metric;
revoke all on public.erp_overview from public,anon;
grant select on public.erp_overview to authenticated;
commit;
