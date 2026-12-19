import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'
import {randomUUID} from 'node:crypto'

const source=await readFile(new URL('employee-auth.js',import.meta.url),'utf8')
const client=runInNewContext(source+'\nemployeeClient',{location:{protocol:'http:'},AbortSignal})
const ref='a'.repeat(20), key='sb_publishable_test'
const calls=[]
const responses=[]
const send=async(url,options)=>{
  calls.push({url,options})
  const [status,body]=responses.shift()
  return {ok:status<300,status,json:async()=>body}
}
assert.equal(client(ref,'sb_secret_example',send),null)
const api=client(ref,key,send)
const login=()=>api.login(' user@example.com ',randomUUID())
responses.push([400,{}])
await assert.rejects(login,/Sign-in failed/)
const session=[200,{access_token:randomUUID(),expires_in:3600}]
responses.push(session,[200,[]],[204])
await assert.rejects(login,/inactive/)
assert.ok(calls.at(-1).url.endsWith('/logout?scope=local'))
const profile=[200,[{display_name:'Sample'}]]
responses.push(session,profile,[200,false],[204])
await assert.rejects(login,/verify the login session/)
responses.push(session,profile,[200,true])
const user=await login()
assert.equal(user.name,'Sample')
assert.equal(calls.at(-1).options.headers.Authorization,'Bearer '+session[1].access_token)
assert.ok(calls.at(-1).url.endsWith('/rpc/erp_log_login'))
assert.equal(calls.at(-1).options.body,'{}')
responses.push(profile,[200,{}])
await api.changePassword(randomUUID())
assert.equal(calls.at(-1).options.method,'PUT')
responses.push([200,[]])
await assert.rejects(api.profile,/inactive/)
responses.push([204],[200,true])
assert.equal(await api.logout(),true)
assert.ok(calls.at(-2).url.endsWith('/logout?scope=local'))
assert.ok(calls.at(-1).url.endsWith('/rpc/erp_log_logout'))
assert.equal(calls.at(-1).options.headers.Authorization,'Bearer '+session[1].access_token)
responses.push(session,profile,[200,true],[204],[500])
await login()
assert.equal(await api.logout(),false)
await assert.rejects(api.profile,/sign in again/)
assert.equal(responses.length,0)
console.log('Employee API simulations passed')
