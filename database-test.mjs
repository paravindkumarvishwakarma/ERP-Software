// Run only in a disposable PostgreSQL instance with simulated Supabase roles.
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {pathToFileURL} from 'node:url'
const {PGlite}=await import(process.env.PGLITE_PATH?pathToFileURL(process.env.PGLITE_PATH).href:'@electric-sql/pglite')
const db=new PGlite()
const one=randomUUID(), two=randomUUID()
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key,email text,last_sign_in_at timestamptz);
    create function auth.jwt() returns jsonb language sql stable
      as $$ select '{"iat":100}'::jsonb $$;
    create function auth.uid() returns uuid language sql stable
      as $$ select current_setting('test.uid')::uuid $$;
    grant usage on schema auth to authenticated;
    insert into auth.users values ('${one}');
  `)
  await db.exec(await readFile(new URL('supabase/migrations/202612190001_employees.sql',import.meta.url),'utf8'))
  await db.exec(await readFile(new URL('supabase/migrations/202612190002_admin.sql',import.meta.url),'utf8'))
  await db.exec(await readFile(new URL('supabase/migrations/202612190003_permissions.sql',import.meta.url),'utf8'))
  const modules=async()=> (await db.query('select module_key from public.erp_modules order by 1')).rows.map(r=>r.module_key)
  const profiles=async()=> (await db.query('select display_name from public.employees where active')).rows
  await db.exec(`insert into auth.users values ('${two}'); set role anon`)
  await assert.rejects(profiles,/permission denied/)
  await assert.rejects(modules,/permission denied/)
  await db.exec(`set role authenticated; set test.uid='${one}'`)
  assert.deepEqual(await profiles(),[])
  await assert.rejects(db.exec('update public.employees set active=true'),/permission denied/)
  await assert.rejects(db.exec('update public.employees set is_admin=true'),/permission denied/)
  await assert.rejects(db.exec('select * from public.staff_directory'),/permission denied/)
  await db.exec(`reset role;
    update public.employees set display_name=case when user_id='${one}' then 'One' else 'Two' end, active=true;
    set role authenticated`)
  assert.deepEqual(await profiles(),[{display_name:'One'}])
  await db.exec(`set test.uid='${two}'`)
  assert.deepEqual(await profiles(),[{display_name:'Two'}])
  await db.exec(`reset role; update public.employees set is_admin=true where user_id='${one}'; set role service_role`)
  assert.deepEqual((await db.query('select display_name from public.staff_directory')).rows,[{display_name:'Two'}])
  await db.exec(`set role authenticated; set test.uid='${two}'`)
  assert.deepEqual(await modules(),[])
  await assert.rejects(db.exec(`insert into erp_assignments(user_id,allowed) values ('${two}','{sales}')`),/row-level security/)
  await db.exec(`set test.uid='${one}'`)
  assert.equal((await modules()).length,4)
  await db.exec(`insert into erp_assignments(user_id,role_id,allowed,blocked)
    select '${two}',id,'{inventory}','{orders}' from erp_roles where name='Sales team';set test.uid='${two}'`)
  assert.deepEqual(await modules(),['inventory','sales'])
  assert.equal((await db.query('select * from erp_roles')).rows.length,0)
  await db.exec(`set test.uid='${one}';update erp_roles set modules='{orders,invoices}' where name='Sales team'`)
  await assert.rejects(db.exec("delete from erp_roles where name='Sales team'"),/foreign key/)
  await assert.rejects(db.exec("insert into erp_roles(name,modules) values('Invalid','{admin}')"),/check constraint/)
  await db.exec(`set test.uid='${two}'`)
  assert.deepEqual(await modules(),['inventory','invoices'])
  await db.exec('reset role')
  await db.exec(await readFile(new URL('supabase/migrations/202612190004_actions.sql',import.meta.url),'utf8'))
  await db.exec(await readFile(new URL('supabase/migrations/202612190005_activity.sql',import.meta.url),'utf8'))
  await db.exec(`update auth.users set email='qa@example.com' where id='${two}'`)
  const history=async()=> (await db.query('select * from erp_activity order by event_id')).rows
  await db.exec('set role authenticated')
  const add=m=>db.query("insert into erp_records(module_key,description,entry_date,value) values($1,'Test',current_date,10) returning id",[m])
  const edit=()=>db.query("update erp_records set value=20 returning id")
  const remove=()=>db.query("delete from erp_records returning id")
  assert.deepEqual((await db.query('select module_key from erp_overview order by 1')).rows.map(r=>r.module_key),['inventory','invoices'])
  await assert.rejects(add('inventory'),/row-level security/)
  await db.exec(`set test.uid='${one}'; update erp_roles set actions='{invoices.add,invoices.delete,orders.add}' where name='Sales team';
    update erp_assignments set allow_actions='{inventory.add}',block_actions='{invoices.delete}'; set test.uid='${two}'`)
  await assert.rejects(add('orders'),/row-level security/)
  await add('inventory')
  await add('invoices')
  assert.equal((await edit()).rows.length,0)
  assert.equal((await remove()).rows.length,0)
  await db.exec(`set test.uid='${one}';update erp_assignments set allow_actions='{inventory.edit,invoices.delete}',block_actions='{invoices.add}';set test.uid='${two}'`)
  await assert.rejects(add('invoices'),/row-level security/)
  await assert.rejects(db.exec("update erp_records set module_key='orders'"),/permission denied/)
  assert.equal((await edit()).rows.length,1)
  await edit() // Identical save must not create a duplicate event.
  assert.equal((await remove()).rows.length,1)
  assert.deepEqual(await history(),[])
  await assert.rejects(db.exec("insert into erp_activity default values"),/permission denied/)
  assert.equal((await db.query('select value from erp_records')).rows[0].value,'20.00')
  await db.exec(`set test.uid='${one}'`)
  await add('sales')
  await add('orders')
  assert.equal((await remove()).rows.length,3)
  const events=await history()
  assert.equal(events.length,9)
  assert.deepEqual(events.slice(0,4).map(x=>x.action),['added','added','edited','deleted'])
  assert.equal(events[2].actor_id,two)
  assert.equal(events[2].actor_name,'Two')
  assert.equal(events[2].actor_email,'qa@example.com')
  assert.equal(events[2].before_data.value,10)
  assert.equal(events[2].after_data.value,20)
  assert.equal(events[0].record_id,events[2].record_id)
  assert.equal(events[3].before_data.description,'Test')
  assert.equal(events[3].after_data,null)
  assert.equal(events[4].actor_id,one)
  assert.equal(new Set(events.map(e=>e.module_key)).size,4)
  assert.ok(events.every(e=>Number.isFinite(Date.parse(e.occurred_at))))
  await assert.rejects(db.exec('delete from erp_activity'),/permission denied/)
  await assert.rejects(db.exec("update erp_activity set actor_name='Changed'"),/permission denied/)
  await db.exec('begin')
  await add('sales')
  await db.exec('rollback')
  assert.equal((await history()).length,9)
  await db.exec('set role anon')
  await assert.rejects(history,/permission denied/)
  await db.exec('set role authenticated')
  await db.exec(`set test.uid='${two}'`)
  console.log('View, Add, Edit, Delete and individual overrides passed')
  await db.exec('reset role; set role service_role')
  await db.exec(`update public.employees set revoked_through=100 where user_id='${two}'; set role authenticated`)
  assert.deepEqual(await modules(),[])
  assert.deepEqual(await profiles(),[])
  await db.exec(`reset role; update public.employees set active=false where user_id='${two}'; set role authenticated`)
  assert.deepEqual(await profiles(),[])
  await db.exec('reset role; delete from auth.users')
  assert.equal((await history()).length,9)
  console.log('Activity log attribution, snapshots, isolation, rollback and retention passed')
  assert.equal((await db.query('select * from public.employees')).rows.length,0)
  console.log('PostgreSQL approval, isolation, deactivation and deletion checks passed')
} finally { await db.close() }
