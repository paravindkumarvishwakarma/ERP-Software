-- Auth owns passwords. Only the project owner can approve employee records.
begin;
create table public.employees (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  active boolean not null default false,
  created_at timestamptz not null default now(),
  constraint named_employee check (not active or btrim(display_name) <> '')
);
alter table public.employees enable row level security;
revoke all on public.employees from public, anon, authenticated;
grant select (user_id, display_name, active) on public.employees to authenticated;
create policy "Read own active employee profile" on public.employees
  for select to authenticated using (active and user_id = (select auth.uid()));

create function public.padam_new_employee() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.employees(user_id) values (new.id);
  return new;
end;
$$;
revoke all on function public.padam_new_employee() from public, anon, authenticated;
create trigger padam_new_employee after insert on auth.users
  for each row execute function public.padam_new_employee();
insert into public.employees(user_id) select id from auth.users on conflict do nothing;
commit;
