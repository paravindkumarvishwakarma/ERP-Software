const sessionForm=$('#loginFilters'), loginList=$('#loginRows'), sessionModal=$('#loginDetail')
const sessionLabels={out:'Signed out',expired:'Expired',unconfirmed:'No logout recorded'}
let sessionFilters={}, sessionPages=[], loginVersion=0

function describeDevice(agent=''){
  const ua=agent||''
  const ipad=/iPad|Macintosh.*Mobile/i.test(ua)
  const tablet=ipad||/Tablet|Android(?!.*Mobile)/i.test(ua)
  const mobile=/iPhone|iPod|Mobile|Android/i.test(ua)
  const system=ipad?'iPadOS':/iPhone|iPod/i.test(ua)?'iOS':
    /Android/i.test(ua)?'Android':/Windows/i.test(ua)?'Windows':
    /CrOS/i.test(ua)?'ChromeOS':/Macintosh/i.test(ua)?'macOS':/Linux/i.test(ua)?'Linux':'Unknown OS'
  const device=tablet?'Tablet':mobile?'Phone':system==='Unknown OS'?'Unknown device':'Computer'
  const browsers=[
    ['Edge',/Edg(?:A|iOS|e)?\/([\d.]+)/i],['Opera',/(?:OPR|OPiOS)\/([\d.]+)/i],
    ['Samsung Internet',/SamsungBrowser\/([\d.]+)/i],['Firefox',/(?:Firefox|FxiOS)\/([\d.]+)/i],
    ['Chrome',/(?:Chrome|CriOS)\/([\d.]+)/i],['Safari',/Version\/([\d.]+).*Safari/i]
  ]
  for(const [name,pattern] of browsers){
    const match=ua.match(pattern)
    if(match)return {device,system,browser:name+' '+match[1].split('.')[0]}
  }
  return {device,system,browser:'Unknown browser'}
}
function loginPath(filters,cursor){
  const query=new URLSearchParams({
    select:'login_id,employee_name,employee_email,login_at,logout_at,expires_at,login_ip,user_agent,state',
    order:'login_id.desc',limit:String(logSize+1)
  })
  if(cursor)query.set('login_id','lt.'+cursor)
  if(filters.state)query.set('state','eq.'+filters.state)
  const term=filters.term?.trim()
  if(term)query.set('search_text','ilike.*'+term.replace(/[\\%_]/g,'\\$&')+'*')
  if(filters.start)query.append('login_at','gte.'+filters.start+'T00:00:00+05:30')
  if(filters.end)query.append('login_at','lte.'+filters.end+'T23:59:59.999999+05:30')
  return 'logins?'+query
}
function loginStamp(value){
  const date=new Date(value)
  return [logDate.format(date),logTime.format(date)]
}
function sessionIP(row){
  return row.login_ip?.replace(/\/(32|128)$/,'')||'Unavailable'
}
function loginLine(row){
  const {device,system,browser}=describeDevice(row.user_agent)
  const item=node('button',null,'sessionRow')
  function column(title,value,detail){
    const cell=node('span')
    cell.append(node('small',title,'sessionLabel'),node('b',value),node('small',detail))
    item.append(cell)
  }
  column('Employee',row.employee_name,row.employee_email)
  column('Login',...loginStamp(row.login_at))
  if(row.logout_at)column('Logout',...loginStamp(row.logout_at))
  else column('Logout','—',sessionLabels[row.state])
  column('IP address',sessionIP(row),'')
  column('Device',browser,device+' · '+system)
  item.append(node('span','Details ›','more'))
  item.onclick=()=>openSession(row)
  return item
}
function openSession(row){
  const {device,system,browser}=describeDevice(row.user_agent)
  const values=$('#loginValues')
  values.replaceChildren()
  function detail(label,value){
    values.append(node('dt',label),node('dd',value||'Unavailable'))
  }
  const stamp=value=>loginStamp(value).join(' · ')+' IST'
  detail('Employee',row.employee_name)
  detail('Email',row.employee_email)
  detail('Login',stamp(row.login_at))
  detail('Logout',row.logout_at?stamp(row.logout_at):'No logout recorded')
  if(row.state==='expired')detail('Access expired',stamp(row.expires_at))
  detail('Login IP',sessionIP(row))
  detail('Device',device+' · '+system)
  detail('Browser',browser)
  detail('User agent',row.user_agent)
  sessionModal.showModal()
}
function resetLogins(){
  $('#loginPage').hidden=true
  sessionForm.reset()
  loginVersion++
  loginList.replaceChildren()
  $('#sessionPager').hidden=true
  $('#sessionNotice').textContent=''
  sessionModal.close()
  $('#loginValues').replaceChildren()
}
function refreshLogins(){
  if(!sessionPages.length&&!sessionModal.open)loadLogins(true)
}
async function loadLogins(quiet=false){
  const request=++loginVersion, status=$('#sessionNotice')
  if(!quiet){
    status.textContent='Loading login history…'
    loginList.replaceChildren()
    $('#sessionPager').hidden=true
  }
  try{
    const rows=await cloud.access(loginPath(sessionFilters,sessionPages.at(-1)))
    if(request!==loginVersion)return
    status.textContent=rows.length?'':Object.values(sessionFilters).some(Boolean)?
      'No sessions match these filters.':'New employee logins will appear here.'
    loginList.replaceChildren()
    if(rows.length){
      const head=node('div',null,'sessionRow sessionHead')
      for(const label of ['Employee','Login','Logout','IP address','Device',''])head.append(node('span',label))
      loginList.append(head,...rows.slice(0,logSize).map(loginLine))
    }
    $('#sessionPager').hidden=!sessionPages.length&&rows.length<=logSize
    $('#loginPrev').disabled=!sessionPages.length
    $('#loginNext').disabled=rows.length<=logSize
    $('#loginNext').dataset.cursor=String(rows[logSize-1]?.login_id||'')
    $('#loginNumber').textContent='Page '+(sessionPages.length+1)
  }catch(err){
    if(request!==loginVersion)return
    status.textContent=err.message
    loginList.replaceChildren()
    $('#sessionPager').hidden=true
  }
}
$('#loginTab').onclick=()=>showRoles(false,false,true)
$('#loginRefresh').onclick=()=>{sessionPages=[];loadLogins()}
$('#loginPrev').onclick=()=>{sessionPages.pop();loadLogins()}
$('#loginNext').onclick=()=>{sessionPages.push($('#loginNext').dataset.cursor);loadLogins()}
$('#loginDetail button').onclick=()=>sessionModal.close()
sessionModal.onclose=()=>$('#loginValues').replaceChildren()
sessionForm.onsubmit=e=>{
  e.preventDefault()
  const params=Object.fromEntries(new FormData(sessionForm))
  if(params.start&&params.end&&params.start>params.end){
    $('#sessionNotice').textContent='The start date must be on or before the end date.'
    return
  }
  sessionPages=[]
  sessionFilters=params
  loadLogins()
}
sessionForm.onreset=()=>{
  sessionPages=[]
  sessionFilters={}
  if(!$('#loginPage').hidden)loadLogins()
}
