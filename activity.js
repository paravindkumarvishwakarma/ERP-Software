const logForm=$('#logFilters'), logList=$('#logRows'), logModal=$('#logDetail')
const logSize=20, logZone='Asia/Kolkata'
const logDate=new Intl.DateTimeFormat('en-GB',{timeZone:logZone,day:'2-digit',month:'short',year:'numeric'})
const logTime=new Intl.DateTimeFormat('en-GB',{timeZone:logZone,timeStyle:'medium',hour12:false})
let historyVersion=0, recentVersion=0, cursors=[], applied={}

for(const [key,name] of Object.entries(catalog))logForm.elements.module.add(new Option(name,key))
$('#logTab').onclick=()=>showRoles(false,true)
$('#logRefresh').onclick=()=>{cursors=[];loadHistory()}
$('#logPrev').onclick=()=>{cursors.pop();loadHistory()}
$('#logNext').onclick=()=>{cursors.push($('#logNext').dataset.cursor);loadHistory()}
$('#logDetail button').onclick=()=>logModal.close()
logForm.onsubmit=e=>{
  e.preventDefault()
  const params=Object.fromEntries(new FormData(logForm))
  if(params.start&&params.end&&params.start>params.end){
    $('#logStatus').textContent='The start date must be on or before the end date.'
    return
  }
  applied=params
  cursors=[]
  loadHistory()
}
logForm.onreset=()=>{
  cursors=[]
  applied={}
  if(!$('#logPage').hidden&&!$('#home').hidden)loadHistory()
}
function resetHistory(){
  $('#logPage').hidden=true
  logForm.reset()
  historyVersion++
  recentVersion++
  logModal.close()
  logList.replaceChildren()
  $('#logValues').replaceChildren()
  $('#logBy').textContent=$('#logId').textContent=$('#logStatus').textContent=''
  $('#logPager').hidden=true
  $('#activity').replaceChildren()
  $('#activity').hidden=$('#activity').previousElementSibling.hidden=false
}

function historyPath(filters,cursor,limit){
  const q=new URLSearchParams({
    select:'event_id,occurred_at,actor_name,actor_email,module_key,action,record_id,before_data,after_data',
    order:'event_id.desc',limit:String(limit)
  })
  if(cursor)q.set('event_id','lt.'+cursor)
  if(filters.module)q.set('module_key','eq.'+filters.module)
  if(filters.event)q.set('action','eq.'+filters.event)
  const term=filters.term?.trim()
  if(term)q.set('search_text','ilike.*'+term.replace(/[\\%_]/g,'\\$&').replaceAll('*','%')+'*')
  if(filters.start)q.append('occurred_at','gte.'+filters.start+'T00:00:00+05:30')
  if(filters.end)q.append('occurred_at','lte.'+filters.end+'T23:59:59.999999+05:30')
  return 'activity?'+q
}
function eventStamp(event){
  const date=new Date(event.occurred_at)
  return [logDate.format(date),logTime.format(date)]
}
function descriptionOf(event){
  return (event.after_data||event.before_data).description
}
function eventLine(event){
  const row=node('button',null,'logRow')
  const when=node('span'), who=node('span'), record=node('span')
  const [day,time]=eventStamp(event)
  when.append(node('b',day),node('small',time+' IST'))
  who.append(node('b',event.actor_name),node('small',event.actor_email||'Database operation'))
  record.append(node('b',descriptionOf(event)),node('small',catalog[event.module_key]||event.module_key))
  row.append(when,who,node('span',opTitle(event.action),'tag '+event.action),record,node('span','Details ›','more'))
  row.onclick=()=>openEvent(event)
  return row
}
function refreshHistory(){
  if(!cursors.length&&!logModal.open)loadHistory(true)
}
async function loadHistory(quiet=false){
  const request=++historyVersion, status=$('#logStatus')
  if(!quiet){
    status.textContent='Loading activity…'
    logList.replaceChildren()
    $('#logPager').hidden=true
  }
  try{
    const events=await cloud.access(historyPath(applied,cursors.at(-1),logSize+1))
    if(request!==historyVersion)return
    const filtered=Object.values(applied).some(Boolean)
    status.textContent=events.length?'':filtered?'No changes match these filters.':'No record changes yet. New additions, edits and deletions will appear here.'
    logList.replaceChildren(...events.slice(0,logSize).map(eventLine))
    $('#logPager').hidden=!cursors.length&&events.length<=logSize
    $('#logPrev').disabled=!cursors.length
    $('#logNext').disabled=events.length<=logSize
    $('#logNext').dataset.cursor=String(events[logSize-1]?.event_id||'')
    $('#logNumber').textContent='Page '+(cursors.length+1)
  }catch(err){
    if(request!==historyVersion)return
    status.textContent=err.message
    logList.replaceChildren()
    $('#logPager').hidden=true
  }
}
async function recentHistory(current){
  const request=++recentVersion, box=$('#activity')
  box.hidden=box.previousElementSibling.hidden=false
  box.textContent='Loading activity…'
  try{
    const events=await cloud.access(historyPath({},null,3))
    if(current!==generation||request!==recentVersion)return
    box.replaceChildren(...events.map(eventLine))
    if(!events.length)box.append(node('p','No record changes yet.'))
    const all=node('button','View activity log →','allEvents')
    all.onclick=()=>{$('#manage').click();showRoles(false,true)}
    box.append(all)
  }catch(err){
    if(current===generation&&request===recentVersion)box.textContent=err.message
  }
}
function openEvent(event){
  const {before_data:before,after_data:after,module_key:key}=event
  $('#logTitle').textContent=catalog[key]+' · '+opTitle(event.action)
  $('#logBy').textContent=[event.actor_name,event.actor_email,...eventStamp(event)].filter(Boolean).join(' · ')+' IST'
  $('#logId').textContent='Record ID · '+event.record_id
  const fields={description:key==='inventory'?'Item':'Description',entry_date:'Record date',value:key==='inventory'?'Quantity':'Amount'}
  if(['orders','invoices'].includes(key))fields.closed='Status'
  function display(row,k){
    if(k==='value')return recordValue({...row,module_key:key})
    if(k==='closed')return key==='orders'?(row.closed?'Closed':'Open'):(row.closed?'Paid':'Pending')
    return row[k]
  }
  const table=node('table'), head=node('tr')
  head.append(node('th','Field'))
  if(before)head.append(node('th','Before'))
  if(after)head.append(node('th','After'))
  table.append(head)
  for(const [k,title] of Object.entries(fields)){
    const line=node('tr')
    if(before&&after&&before[k]!==after[k])line.className='changed'
    line.append(node('th',title))
    if(before)line.append(node('td',display(before,k)))
    if(after)line.append(node('td',display(after,k)))
    table.append(line)
  }
  $('#logValues').replaceChildren(table)
  logModal.showModal()
}
