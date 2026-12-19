const panel=$('#staff'), modal=$('#staffDialog'), staffForm=$('#staffDialog form')
const fields=staffForm.elements, saveStaff=$('#staffSave'), notice=$('#staffNotice')
let directory=[], revision=0, pending=null
function resetStaff(){
  resetHistory()
  resetLogins()
  clearPermissions()
  revision++
  directory=[]
  pending=null
  $('#staffRows').replaceChildren()
  $('#searchStaff').value=$('#filterStaff').value=''
  notice.textContent=$('#totals').textContent=''
  $('#manage').hidden=panel.hidden=true
  $('#manage').textContent='Admin panel'
  $('#overview').hidden=false
  modal.close()
  staffForm.reset()
}
$('#manage').onclick=()=>{
  panel.hidden=!panel.hidden
  $('#overview').hidden=!panel.hidden
  $('#manage').textContent=panel.hidden?'Admin panel':'← Home'
  if(!panel.hidden){
    loadStaff()
    if(!$('#logPage').hidden)loadHistory()
    if(!$('#loginPage').hidden)loadLogins()
  }else recentHistory(generation)
}

async function loadStaff(message=''){
  const request=++revision
  notice.textContent='Loading employees…'
  try{
    const [{rows},roles,assignments]=await Promise.all([cloud.manage({action:'list'}),cloud.access('roles?select=*&order=name'),cloud.access('assignments?select=*')])
    if(request!==revision)return
    directory=rows
    accessRoles=roles
    grants=assignments
    renderRoles()
    $('#roleNotice').textContent=message
    notice.textContent=message
    renderStaff()
  }catch(err){
    if(request!==revision)return
    directory=[]
    grants=[]
    accessRoles=[]
    $('#roleCards').replaceChildren()
    $('#roleNotice').textContent=err.message
    $('#staffRows').replaceChildren()
    $('#totals').textContent=''
    notice.textContent=err.message
  }
}

function node(tag,text,style){
  const el=document.createElement(tag)
  if(text) el.textContent=text
  if(style) el.className=style
  return el
}
function renderStaff(){
  const list=$('#staffRows'), filter=$('#filterStaff').value
  const query=$('#searchStaff').value.toLowerCase().trim()
  const active=directory.filter(row=>row.active).length
  $('#totals').textContent=active+' active · '+(directory.length-active)+' inactive'
  list.replaceChildren()
  for(const row of directory){
    if(filter&&String(row.active)!==filter)continue
    if(!(row.display_name+' '+row.email).toLowerCase().includes(query))continue
    const item=node('section',null,'employee'), identity=node('div')
    identity.append(node('b',row.display_name||'Unnamed account'),node('p',row.email))
    const grant=grants.find(g=>g.user_id===row.user_id)
    const title=accessRoles.find(r=>r.id===grant?.role_id)?.name||'No role'
    const custom=grant&&[grant.allowed,grant.blocked,grant.allow_actions,grant.block_actions].some(items=>items?.length)
    identity.append(node('small',title+' · '+permitted(grant).length+' modules'+(custom?' · Custom':'')))
    const badge=node('span',row.active?'Active':'Inactive',row.active?'enabled':'disabled')
    const actions=node('div',null,'staffActions')
    const accessButton=node('button','Access')
    accessButton.onclick=()=>permissionsDialog('employee',row)
    actions.append(accessButton)
    for(const [action,label] of [['edit','Edit'],['password','Reset password'],['status',row.active?'Deactivate':'Activate']]){
      const button=node('button',label)
      button.onclick=()=>editStaff(action,row)
      actions.append(button)
    }
    item.append(identity,badge,actions)
    list.append(item)
  }
  if(!list.childElementCount)list.append(node('p',directory.length?'No matching employees.':'Add an employee to get started.','empty'))
}
$('#searchStaff').oninput=renderStaff
$('#filterStaff').onchange=renderStaff
$('#refreshStaff').onclick=()=>loadStaff()
$('#addStaff').onclick=()=>editStaff('create')
$('#staffCancel').onclick=()=>modal.close()
modal.onclose=()=>{staffForm.reset();pending=null}
modal.oncancel=e=>{if(saveStaff.disabled)e.preventDefault()}

function editStaff(action,row={}){
  pending={action,id:row.user_id}
  const status=row.active?'Deactivate':'Activate'
  const [heading,hint,save]={
    create:['Add employee','Use a verified work email. Share the password privately and ask the employee to change it after signing in.','Add employee'],
    edit:['Edit employee','Verify the login email before saving. A new address requires a fresh sign-in.','Save changes'],
    password:['Reset password','Set a new password for '+row.email+'. The old password will stop working.','Reset password'],
    status:[status+' employee',status+' access for '+row.email+'? '+(row.active?'The dashboard will close at its next access check.':'This employee will be able to sign in.'),status]
  }[action]
  $('#staffHeading').textContent=heading
  $('#staffHint').textContent=hint
  saveStaff.textContent=save
  $('#staffError').textContent=''
  for(const field of staffForm.querySelectorAll('input')){
    const visible=action==='create'||(action==='edit'&&['staffName','staffEmail'].includes(field.name))||
      (action==='password'&&field.type==='password')
    field.disabled=field.closest('label').hidden=!visible
  }
  fields.staffName.value=row.display_name||''
  fields.staffEmail.value=row.email||''
  if(action==='status')pending.active=!row.active
  modal.showModal()
}

staffForm.onsubmit=async e=>{
  e.preventDefault()
  if(!pending||saveStaff.disabled)return
  const data={...pending}
  if(!fields.staffName.disabled){
    data.name=fields.staffName.value.trim()
    data.email=fields.staffEmail.value.trim().toLowerCase()
  }
  if(!fields.staffPassword.disabled){
    data.password=fields.staffPassword.value
    if(data.password!==fields.repeatPassword.value){
      $('#staffError').textContent='Passwords do not match.'
      return
    }
  }
  if(data.action==='create')data.active=fields.enabled.checked
  const current=generation
  $('#staffError').textContent=''
  $('#staffCancel').disabled=saveStaff.disabled=true
  try{
    await cloud.manage(data)
    if(generation!==current)return
    modal.close()
    loadStaff({create:'Employee added. Select Access to assign a role or allow modules.',edit:'Employee updated.',password:'Password reset.',status:data.active?'Account activated.':'Account deactivated.'}[data.action])
  }catch(err){
    if(generation===current)$('#staffError').textContent=err.message
  }finally{
    $('#staffCancel').disabled=saveStaff.disabled=false
  }
}
