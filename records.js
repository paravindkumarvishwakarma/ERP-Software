const recordDialog=$('#recordEditor'), recordForm=$('#recordEditor form')
const entry=recordForm.elements, recordList=$('#recordList'), feedback=$('#recordNotice')
const pageSize=10
let moduleInfo=null, recordPage=0, reading=0, writing=null

function closeRecordEditor(){
  reading++
  moduleInfo=null
  writing=null
  recordDialog.close()
  recordList.replaceChildren()
  feedback.textContent=''
}
function showRecords(row,opened){
  moduleInfo=row
  if(opened){
    recordPage=0
    feedback.textContent=''
    recordList.replaceChildren()
  }
  if(writing&&!row['can_'+writing.action]){
    recordDialog.close()
    feedback.textContent='This action is no longer allowed.'
  }
  $('#addRecord').hidden=!row.can_add
  readRecords()
}
function recordValue(row){
  const quantity=row.module_key==='inventory'
  const value=Number(row.value).toLocaleString('en-IN',{maximumFractionDigits:2})
  return quantity?value+' units':'₹'+value
}
async function readRecords(){
  const request=++reading, current=moduleInfo
  if(!current)return
  $('#previousPage').hidden=$('#nextPage').hidden=true
  try{
    const rows=await cloud.access('records?module_key=eq.'+current.module_key+
      '&order=entry_date.desc,created_at.desc,id.desc&limit='+(pageSize+1)+'&offset='+recordPage*pageSize)
    if(request!==reading)return
    if(!rows.length&&recordPage){recordPage--;return readRecords()}
    $('#previousPage').hidden=!recordPage
    $('#nextPage').hidden=rows.length<=pageSize
    recordList.replaceChildren()
    if(!rows.length)recordList.append(node('p','No records yet.'))
    for(const row of rows.slice(0,pageSize)){
      const item=node('div',null,'recordRow')
      const identity=node('div')
      const state=row.module_key==='invoices'?(row.closed?'Paid':'Pending'):
        row.module_key==='orders'?(row.closed?'Closed':'Open'):''
      identity.append(node('b',row.description),node('small',row.entry_date+(state?' · '+state:'')))
      item.append(identity,node('span',recordValue(row)))
      for(const action of ['edit','delete']){
        if(!current['can_'+action])continue
        const control=node('button',opTitle(action),action)
        control.onclick=()=>writeRecord(action,row)
        item.append(control)
      }
      recordList.append(item)
    }
  }catch(err){
    if(request!==reading)return
    recordList.replaceChildren()
    feedback.textContent=err.message
  }
}
$('#previousPage').onclick=()=>{if(recordPage>0){recordPage--;readRecords()}}
$('#nextPage').onclick=()=>{recordPage++;readRecords()}
$('#addRecord').onclick=()=>writeRecord('add')
$('#recordCancel').onclick=()=>recordDialog.close()
recordDialog.oncancel=e=>{if($('#recordSave').disabled)e.preventDefault()}
recordDialog.onclose=()=>{writing=null;recordForm.reset()}

function writeRecord(action,row={}){
  if(!moduleInfo?.['can_'+action])return
  const key=moduleInfo.module_key, deleting=action==='delete'
  writing={action,key,id:row.id}
  $('#recordTitle').textContent=opTitle(action)+' '+({sales:'sale',orders:'order',inventory:'item',invoices:'invoice'})[key]
  $('#recordPrompt').textContent=deleting?'Permanently delete “'+row.description+'” ('+recordValue(row)+')? This cannot be undone.':''
  const fieldset=$('#recordEditor fieldset')
  fieldset.hidden=fieldset.disabled=deleting
  $('#descriptionTitle').textContent=key==='inventory'?'Item name':'Description or reference'
  $('#valueTitle').textContent=key==='inventory'?'Quantity':'Amount (₹)'
  entry.description.value=row.description||''
  entry.entry_date.value=row.entry_date||new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Kolkata'})
  entry.value.value=row.value??''
  entry.closed.closest('label').hidden=!['invoices','orders'].includes(key)
  $('#closedTitle').textContent=key==='invoices'?'Paid':'Closed'
  entry.closed.checked=!!row.closed
  $('#recordSave').textContent=deleting?'Delete':'Save'
  $('#recordSave').classList.toggle('danger',deleting)
  $('#recordError').textContent=''
  recordDialog.showModal()
}

recordForm.onsubmit=async e=>{
  e.preventDefault()
  if(!writing||$('#recordSave').disabled)return
  const {action,key,id}=writing, current=generation
  const body={description:entry.description.value.trim(),entry_date:entry.entry_date.value,
    value:entry.value.value,closed:entry.closed.checked}
  if(action!=='delete'&&!body.description){
    $('#recordError').textContent='Enter a name or description.'
    return
  }
  $('#recordCancel').disabled=$('#recordSave').disabled=true
  try{
    if(action==='add')await cloud.access('records','POST',{...body,module_key:key})
    else await cloud.access('records?id=eq.'+id+'&module_key=eq.'+key,action==='edit'?'PATCH':'DELETE',action==='edit'?body:undefined)
    if(current!==generation)return
    recordDialog.close()
    if(action==='add')recordPage=0
    feedback.textContent=action==='delete'?'Record deleted.':'Record saved.'
    await loadModules(current)
  }catch(err){
    if(current!==generation)return
    $('#recordError').textContent=err.message
    await loadModules(current)
  }finally{
    $('#recordCancel').disabled=$('#recordSave').disabled=false
  }
}
