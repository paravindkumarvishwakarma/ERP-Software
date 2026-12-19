import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
const origin='http://127.0.0.1:4181'
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PADAM_TEST:'1',PADAM_PORT:'4181'},stdio:['ignore','pipe','inherit']})
try{
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Test server exited')})])
  const account={name:'Test',email:'test@example.com',password:randomUUID()}
  const post=(path,data,cookie='')=>fetch(origin+path,{method:'POST',headers:{origin,cookie,'Content-Type':'application/json'},body:JSON.stringify(data)})
  const session=async cookie=>(await fetch(origin+'/session',{headers:{cookie}})).json()
  assert.equal((await session('')).setup,true)
  const setup=await post('/setup',account)
  assert.equal(setup.status,200)
  assert.equal((await post('/setup',account)).status,409)
  assert.equal((await post('/login',{...account,password:'incorrect'})).status,401)
  const login=await post('/login',{...account,remember:true})
  assert.equal(login.status,200)
  const cookie=login.headers.get('set-cookie').split(';')[0]
  assert.equal((await session(cookie)).name,'Test')
  assert.equal((await post('/logout',{},cookie)).status,200)
  assert.equal((await session(cookie)).name,null)
  console.log('Account setup, duplicate prevention, invalid password, login, session and logout passed.')
}finally{server.kill()}
