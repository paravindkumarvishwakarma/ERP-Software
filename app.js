const $ = s => document.querySelector(s)
const icons={
  mail:'M3 5h18v14H3z M3 6l9 7 9-7',
  lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 15v2',
  eye:'M2 12Q12-4 22 12Q12 28 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  logout:'M10 4H4v16h6 M9 12h12m-5-5 5 5-5 5'
}
for(const header of document.querySelectorAll('header')) header.append($('#logo').content.cloneNode(true))
for(const i of document.querySelectorAll('i')) i.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[i.dataset.icon]+'"/></svg>'
const form=$('form'), password=form.elements.password
const cloud=typeof employees==='undefined'?null:employees
const previewOnly=!cloud && location.hostname!=='127.0.0.1'
let expiry, refresh, generation=0
let setup=false, available=false, demo=false
function togglePassword(show){
  password.type=show?'text':'password'
  $('#eye').setAttribute('aria-label',show?'Hide password':'Show password')
  $('#eye path').setAttribute('d',icons.eye+(show?' M3 3L21 21':''))
}
$('#eye').onclick=()=>togglePassword(password.type==='password')
function mode(create){
  setup=create
  $('#fullName').hidden=!create
  form.elements.name.required=create
  $('h1').textContent=create?'Create admin account':'Welcome back'
  $('#subtitle').textContent=create?'Set up your local Padam ERP workspace.':'Sign in to your Padam ERP workspace.'
  $('#submit').textContent=create?'Create account':'Sign in'
  $('#toggle').textContent=create?'Sign in':'Create admin account'
  $('.setup span').textContent=create?'Already registered?':'First time here?'
  $('#help').hidden=create
  $('#error').textContent=''
  password.value=''
  password.placeholder=create?'At least 12 characters':'Enter your password'
  password.minLength=create?12:1
  password.autocomplete=create?'new-password':'current-password'
  togglePassword(false)
}
$('#toggle').onclick=()=>mode(!setup)
$('#help').onclick=()=>{
  $('dialog p').textContent=cloud?'Contact your company administrator to reset your employee password.':available?'No account has been created yet. Choose Create admin account to set up this PC.':'This local version has no email recovery. Check your password manager for the saved password.'
  $('dialog').showModal()
}
$('dialog button').onclick=()=>$('dialog').close()
async function request(path,data){
  if(location.protocol==='file:') throw Error('Open Start ERP.cmd for account access, or explore the demo.')
  const response=await fetch(path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
  const result=await response.json()
  if(!response.ok) throw Error(result.error||'Please refresh and try again.')
  return result
}
function home(name,preview=false){
  demo=preview
  form.reset()
  $('#auth').hidden=true
  $('#home').hidden=false
  $('#role').textContent=demo?'Demo workspace':cloud?'Employee':'Administrator'
  $('#change').hidden=!cloud||demo
  $('time').textContent=new Date().toLocaleDateString('en-IN',{dateStyle:'full'})
  $('#greeting').textContent='Welcome, '+name
  $('#caption').textContent=demo?'Here’s how your business overview could look with sample data.':'Your Padam ERP workspace is ready.'
  $('#metrics').replaceChildren()
  if(!cloud) ['Sales this month','Open orders','Inventory items','Pending invoices'].forEach((label,i)=>{
    const card=document.createElement('section')
    card.innerHTML=label+'<strong>'+(demo?['₹8,45,000','24','1,284','12'][i]:i?'0':'₹0')+'</strong>'
    $('#metrics').append(card)
  })
  $('#activity').replaceChildren()
  for(const item of demo?['Invoice INV-1042 paid · ₹32,500','Sales order SO-208 received · ₹18,200','Inventory updated · 48 units added']:['No activity yet. Future ERP modules will show updates here.']){
    const p=document.createElement('p')
    p.textContent=item
    $('#activity').append(p)
  }
  window.scrollTo(0,0)
}
$('#demo').onclick=()=>home('Guest',true)
form.onsubmit=async e=>{
  e.preventDefault()
  if(previewOnly) return home('Guest',true)
  $('#submit').disabled=true
  try{
    if(cloud){
      const user=await cloud.login(form.elements.email.value,password.value)
      home(user.name)
      if(user.admin){
        $('#role').textContent='Administrator'
        $('#manage').hidden=false
      }
      const current=++generation
      if(user.admin)recentHistory(current)
      else $('#activity').hidden=$('#activity').previousElementSibling.hidden=true
      loadModules(current)
      expiry=setTimeout(()=>endSession('Session expired. Please sign in again.'),user.expires*1000)
      refresh=setInterval(async()=>{
        try{
          const fresh=await cloud.profile()
          if(current===generation&&fresh.admin!==user.admin) endSession('Access changed. Please sign in again.')
          else if(current===generation)loadModules(current)
          if(current===generation&&fresh.admin){
            if(!$('#overview').hidden)recentHistory(current)
            else if(!$('#logPage').hidden)refreshHistory()
            else if(!$('#loginPage').hidden)refreshLogins()
          }
        }
        catch(err){if(current===generation) endSession(err.message)}
      },60000)
      return
    }
    const result=await request(setup?'/setup':'/login',Object.fromEntries(new FormData(form)))
    available=false
    $('.setup').hidden=true
    home(result.name)
  } catch(err){$('#error').textContent=err.message}
  finally{$('#submit').disabled=false; if(cloud)password.value=''}
}
const update=$('#update')
const changeForm=$('#update form')
$('#change').onclick=()=>{
  $('#update p').textContent=''
  update.showModal()
}
$('#cancel').onclick=()=>update.close()
update.onclose=()=>changeForm.reset()
changeForm.onsubmit=async e=>{
  e.preventDefault()
  const next=changeForm.elements.newPassword.value
  if(next!==changeForm.elements.confirmation.value){
    $('#update p').textContent='Passwords do not match.'
    return
  }
  $('#update .primary').disabled=true
  const current=generation
  try{
    await cloud.changePassword(next)
    if(current===generation) endSession('Password updated. Sign in with your new password.')
  }catch(err){$('#update p').textContent=err.message}
  finally{$('#update .primary').disabled=false}
}
$('#logout').onclick=()=>endSession()
async function endSession(message=''){
  if(!demo&&!cloud){
    try{await request('/logout',{})}
    catch{alert('Sign out failed. Check the local server and try again.');return}
  }
  clearInterval(refresh)
  clearTimeout(expiry)
  generation++
  resetStaff()
  update.close()
  if(!previewOnly) mode(false)
  $('#greeting').textContent=''
  $('#error').textContent=message
  $('#home').hidden=true
  $('#auth').hidden=false
  if(cloud&&!demo){
    $('#submit').disabled=true
    try{
      if(await cloud.logout()===false&&!message)$('#error').textContent='Signed out. The logout time could not be confirmed.'
    }
    catch{$('#error').textContent='Signed out on this page. Remote sign-out could not be confirmed.'}
    finally{$('#submit').disabled=false}
  }
}
async function init(){
  if(cloud){
    $('fieldset').disabled=false
    $('.check').hidden=true
    $('.divider').hidden=true
    $('#demo').hidden=true
    $('#subtitle').textContent='Sign in with your employee email and password.'
    return
  }
  if(previewOnly){
    $('#subtitle').textContent='Public demo with sample data. Administrator sign-in is available only in the local app.'
    form.elements.email.placeholder='guest@example.com'
    password.placeholder='••••••••••••'
    $('#eye').hidden=true
    $('.check').parentElement.hidden=true
    $('#submit').textContent='Sign in as guest'
    $('.divider').hidden=true
    $('#demo').hidden=true
    return
  }
  $('fieldset').disabled=false
  try{
    const state=await request('/session')
    available=state.setup
    $('.setup').hidden=!available
    if(state.name) home(state.name)
  }catch(err){$('#error').textContent=err.message}
}
init()
