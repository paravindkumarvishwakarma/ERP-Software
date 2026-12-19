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
  await db.exec('reset role; set role service_role')
  await db.exec(`update public.employees set revoked_through=100 where user_id='${two}'; set role authenticated`)
  assert.deepEqual(await modules(),[])
  assert.deepEqual(await profiles(),[])
  await db.exec(`reset role; update public.employees set active=false where user_id='${two}'; set role authenticated`)
  assert.deepEqual(await profiles(),[])
  await db.exec('reset role; delete from auth.users')
  assert.equal((await db.query('select * from public.employees')).rows.length,0)
  console.log('PostgreSQL approval, isolation, deactivation and deletion checks passed')
} finally { await db.close() }
