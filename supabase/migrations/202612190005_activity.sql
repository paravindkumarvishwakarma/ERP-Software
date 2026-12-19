begin;
-- Snapshots deliberately have no cascading references to users or records.
create table public.erp_activity (
  event_id bigint generated always as identity primary key,
  occurred_at timestamptz not null default clock_timestamp(),
  actor_id uuid,
  actor_name text not null,
  actor_email text,
  module_key text not null,
  action text not null check(action in ('added','edited','deleted')),
  record_id uuid not null,
  before_data jsonb,
  after_data jsonb,
  search_text text generated always as (
    actor_name || ' ' || coalesce(actor_email,'') || ' ' || record_id::text || ' ' ||
    coalesce(before_data->>'description','') || ' ' || coalesce(after_data->>'description','')
  ) stored
);
create index activity_module_time on public.erp_activity(module_key,occurred_at desc);
create index activity_time on public.erp_activity(occurred_at desc);
alter table public.erp_activity enable row level security;
revoke all on public.erp_activity from public,anon,authenticated,service_role;
grant select on public.erp_activity to authenticated;
create policy admin_history on public.erp_activity for select to authenticated
  using ((select public.erp_is_admin()));

create function public.erp_log_change() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  who uuid := auth.uid();
  staff_name text;
  staff_email text;
  prior jsonb;
  current_data jsonb;
begin
  if tg_op <> 'INSERT' then
    prior := jsonb_build_object('description',old.description,'entry_date',old.entry_date,
      'value',old.value,'closed',old.closed);
  end if;
  if tg_op <> 'DELETE' then
    current_data := jsonb_build_object('description',new.description,'entry_date',new.entry_date,
      'value',new.value,'closed',new.closed);
  end if;
  if tg_op='UPDATE' and prior=current_data and old.module_key=new.module_key then
    return null;
  end if;
  select e.display_name,u.email into staff_name,staff_email
    from public.employees e join auth.users u on u.id=e.user_id where e.user_id=who;
  insert into public.erp_activity
    (actor_id,actor_name,actor_email,module_key,action,record_id,before_data,after_data)
  values (who,coalesce(nullif(staff_name,''),case when who is null then 'System' else 'Unknown user' end),
    staff_email,coalesce(new.module_key,old.module_key),
    case tg_op when 'INSERT' then 'added' when 'UPDATE' then 'edited' else 'deleted' end,
    coalesce(new.id,old.id),prior,current_data);
  return null;
end;
$$;
revoke all on function public.erp_log_change() from public,anon,authenticated,service_role;
create trigger record_activity after insert or update or delete on public.erp_records
  for each row execute function public.erp_log_change();
commit;
