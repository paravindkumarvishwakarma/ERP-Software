import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const port = Number(process.env.PADAM_PORT || 4180)
const origin = 'http://127.0.0.1:' + port
const dir = join(process.env.LOCALAPPDATA || homedir(), 'PadamERP')
if (!process.env.PADAM_TEST) mkdirSync(dir,{ recursive:true, mode:0o700 })
const db = new DatabaseSync(process.env.PADAM_TEST ? ':memory:' : join(dir,'account.sqlite'))
db.exec('CREATE TABLE IF NOT EXISTS admin(id INTEGER PRIMARY KEY CHECK(id=1), name TEXT, email TEXT, salt TEXT, hash BLOB)')
const derive = promisify(scrypt)
const sessions = new Map()
let attempts = []
const files = {'/':'index.html','/app.js':'app.js','/style.css':'style.css','/scene.js':'scene.js','/employee-auth.js':'employee-auth.js'}
files['/admin.js']='admin.js'
files['/permissions.js']='permissions.js'
files['/records.js']='records.js'
files['/activity.js']='activity.js'
files['/logins.js']='logins.js'
const types = {html:'text/html',css:'text/css',js:'text/javascript'}

http.createServer(async (req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
  function send(data,status=200){
    res.writeHead(status,{'Content-Type':'application/json'})
    res.end(JSON.stringify(data))
  }
  try {
    if (req.headers.host !== '127.0.0.1:'+port) return send({},403)
    const path = req.url.split('?')[0]
    const file = Object.hasOwn(files,path) && files[path]
    if (file && req.method==='GET'){
      res.setHeader('Content-Type', types[file.split('.').pop()]+'; charset=utf-8')
      return res.end(await readFile(new URL(file,import.meta.url)))
    }
    const token = req.headers.cookie?.match(/(?:^|; )padam=([a-f0-9]+)/)?.[1]
    const admin = db.prepare('SELECT * FROM admin').get()
    const now = Date.now()
    for(const [key,expires] of sessions) if(expires<=now) sessions.delete(key)
    if(req.url==='/session' && req.method==='GET'){
      return send({setup:!admin,name:sessions.has(token)?admin.name:null})
    }
    if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json') return send({},403)
    function cookie(value,age){
      res.setHeader('Set-Cookie','padam='+value+'; Path=/; HttpOnly; SameSite=Strict'+(age==null?'':'; Max-Age='+age))
    }
    if(req.url==='/logout'){
      sessions.delete(token)
      cookie('',0)
      return send({})
    }
    if(!['/login','/setup'].includes(req.url)) return send({},404)
    attempts=attempts.filter(time=>time>now-60000)
    if(attempts.length>=10) return send({error:'Too many attempts. Try again in a minute.'},429)
    attempts.push(now)
    let body=''
    req.setEncoding('utf8')
    for await(const part of req){
      body+=part
      if(body.length>4096) return send({},413)
    }
    const {email,password,name,remember}=JSON.parse(body)
    if(typeof email!=='string'||typeof password!=='string'||password.length>256) return send({},400)
    const address=email.trim().toLowerCase()
    if(req.url==='/setup'){
      if(admin) return send({error:'Administrator already exists. Please sign in.'},409)
      if(typeof name!=='string'||!name.trim()||name.length>60||!/^\S+@\S+\.\S+$/.test(address)||password.length<12)
        return send({error:'Enter a name, valid email and at least 12 password characters.'},400)
      const salt=randomBytes(16).toString('hex')
      const hash=await derive(password,salt,64)
      if(!db.prepare('INSERT OR IGNORE INTO admin VALUES(1,?,?,?,?)').run(name.trim(),address,salt,hash).changes) return send({},409)
    } else {
      if(!admin) return send({error:'Create the administrator account first.'},400)
      const hash=await derive(password,admin.salt,64)
      if(!timingSafeEqual(hash,admin.hash)||address!==admin.email) return send({error:'Email or password is incorrect.'},401)
    }
    const key=randomBytes(32).toString('hex')
    const seconds=remember?604800:28800
    sessions.delete(token)
    sessions.set(key,now+seconds*1000)
    cookie(key,remember?seconds:null)
    send({name:admin?.name??name.trim()})
  } catch(err){send({error:'Unable to complete request.'},err instanceof SyntaxError?400:500)}
}).listen(port,'127.0.0.1',()=>console.log(origin))
