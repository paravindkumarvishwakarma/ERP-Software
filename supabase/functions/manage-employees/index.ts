import { createClient } from 'npm:@supabase/supabase-js@2'

const url = Deno.env.get('SUPABASE_URL')!
const options = { auth: { persistSession:false, autoRefreshToken:false } }
const headers = {
  'Access-Control-Allow-Origin':'https://paravindkumarvishwakarma.github.io',
  'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Access-Control-Allow-Headers':'authorization, apikey, content-type',
  'Cache-Control':'no-store'
}
const reply = (data:unknown,status=200)=>Response.json(data,{headers,status})
const fail = (error:string,status=400)=>reply({error},status)

Deno.serve(async req=>{
  if(req.method==='OPTIONS') return new Response(null,{headers})
  if(req.method!=='POST') return fail('POST required.',405)
  try {
    const authorization=req.headers.get('authorization') || ''
    if(!authorization.startsWith('Bearer ')) return fail('Sign in again.',401)
    const caller=createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,{
      ...options,global:{headers:{Authorization:authorization}}
    })
    const {data:{user}}=await caller.auth.getUser(authorization.slice(7))
    if(!user) return fail('Sign in again.',401)
    const {data:profile}=await caller.from('employees').select('is_admin')
      .eq('user_id',user.id).eq('active',true).single()
    if(!profile?.is_admin) return fail('Administrator access required.',403)

    const db=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,options)
    const {action,id,name,email,password,active}=await req.json()
    if(action==='list'){
      const {data,error}=await db.from('staff_directory').select('*').order('display_name').limit(1000)
      return error?fail('Could not load employees.',500):reply({rows:data})
    }
    if(!['create','edit','password','status'].includes(action)) return fail('Unknown action.')
    if(['create','edit'].includes(action)){
      if(typeof name!=='string'||!name.trim()||name.length>80) return fail('Enter the employee name.')
      if(typeof email!=='string'||email.length>254||!/^\S+@\S+\.\S+$/.test(email)) return fail('Enter a valid email.')
    }
    if(['create','password'].includes(action) &&
      (typeof password!=='string'||password.length<12||new TextEncoder().encode(password).length>72))
      return fail('Use at least 12 characters and at most 72 bytes for the password.')
    if(['create','status'].includes(action)&&typeof active!=='boolean') return fail('Select account status.')
    let target=id
    const patch:Record<string,unknown>={}
    const revoke=()=>{patch.revoked_through=Math.floor(Date.now()/1000)}
    if(action==='create'){
      const {data,error}=await db.auth.admin.createUser({email,password,email_confirm:true})
      if(error||!data.user) return fail('Account creation failed. Check the email is unused and the password meets requirements.')
      target=data.user.id
      patch.display_name=name.trim()
      patch.active=active
    }else{
      if(typeof id!=='string'||id===user.id) return fail('Invalid employee.')
      const {data:staff}=await db.from('staff_directory').select('email').eq('user_id',id).single()
      if(!staff) return fail('Employee not found.',404)
      if(action==='status'){
        patch.active=active
        if(!active) revoke()
      }else{
        if(action==='edit') patch.display_name=name.trim()
        if(action==='password'||email.toLowerCase()!==staff.email){
          const changes=action==='password'?{password}:{email,email_confirm:true}
          const {error}=await db.auth.admin.updateUserById(id,changes)
          if(error) return fail('Login update failed. Check for duplicate email or an invalid password.')
          revoke()
        }
      }
    }
    const {error}=await db.from('employees').update(patch).eq('user_id',target)
      .eq('is_admin',false).select('user_id').single()
    if(error) return fail('The profile could not be saved. Refresh and check the account before retrying.',500)
    return reply({ok:true})
  }catch{
    return fail('Unable to complete this request. Refresh and check the account.',500)
  }
})
