const catalog={sales:'Sales',orders:'Orders',inventory:'Inventory',invoices:'Invoices'}
const keys=Object.keys(catalog), perm=$('#permissions'), picker=$('#roleChoice')
let accessRoles=[], grants=[], editing=null, moduleVersion=0, openModule=null

function permitted(grant){
  const role=accessRoles.find(r=>r.id===grant?.role_id)
  return keys.filter(key=>!grant?.blocked.includes(key)&&(grant?.allowed.includes(key)||role?.modules.includes(key)))
}
function showRoles(roles){
  $('#peoplePage').hidden=roles
  $('#rolesPage').hidden=!roles
  $('#peopleTab').setAttribute('aria-pressed',String(!roles))
  $('#rolesTab').setAttribute('aria-pressed',String(roles))
}
$('#peopleTab').onclick=()=>showRoles(false)
$('#rolesTab').onclick=()=>showRoles(true)
$('#newRole').onclick=()=>permissionsDialog('role',{})
$('#permCancel').onclick=()=>perm.close()
perm.oncancel=e=>{if($('#permSave').disabled)e.preventDefault()}
function clearPermissions(){
  moduleVersion++
  accessRoles=[]
  grants=[]
  editing=null
  perm.close()
  $('#moduleView').close()
  $('#metrics').replaceChildren()
  $('#roleCards').replaceChildren()
  $('#moduleNotice').textContent=$('#roleNotice').textContent=''
  showRoles(false)
}

function renderRoles(){
  const container=$('#roleCards')
  container.replaceChildren()
  for(const role of accessRoles){
    const count=grants.filter(g=>g.role_id===role.id).length
    const card=node('section')
    const title=node('h2',role.name)
    const chips=node('div',null,'chips')
    for(const key of role.modules)chips.append(node('span',catalog[key]))
    if(!role.modules.length)chips.append(node('small','Home only'))
    const tools=node('div',null,'line')
    const edit=node('button','Edit role'), remove=node('button','Delete')
    edit.onclick=()=>permissionsDialog('role',role)
    remove.onclick=()=>permissionsDialog('delete',role)
    remove.disabled=count>0
    if(count)remove.title='Reassign employees first'
    tools.append(edit,remove)
    card.append(title,node('p',count+' employee'+(count===1?'':'s')),chips,tools)
    container.append(card)
  }
  if(!accessRoles.length)container.append(node('p','No roles yet. Create one to share module access.'))
}

function permissionsDialog(mode,row){
  editing={mode,row}
  const personal=mode==='employee', deleting=mode==='delete'
  const existing=grants.find(g=>g.user_id===row.user_id)
  const count=grants.filter(g=>g.role_id===row.id).length
  $('#permTitle').textContent=personal?'Employee access':deleting?'Delete role?':row.id?'Edit role':'New role'
  $('#permHint').textContent=personal?(row.display_name||row.email)+' · '+row.email+(row.active?'':' · Inactive'):
    deleting?'Remove the unused role “'+row.name+'”?':count?'Changes apply to '+count+' assigned employee(s). Individual exceptions stay in place.':'Select the modules this role can open. Home is always available.'
  $('#roleNameLabel').hidden=$('#roleName').disabled=mode!=='role'
  $('#roleName').value=row.name||''
  $('#roleChoiceLabel').hidden=picker.disabled=!personal
  picker.replaceChildren(new Option('No role',''))
  for(const role of accessRoles)picker.add(new Option(role.name,role.id))
  picker.value=existing?.role_id||''
  const choices=$('#moduleChoices')
  choices.replaceChildren()
  if(!deleting)for(const key of keys){
    const label=node('label',null,'moduleChoice')
    label.append(node('span',catalog[key]))
    const input=node(personal?'select':'input')
    input.name=key
    if(personal){
      input.add(new Option('Inherit','inherit'))
      input.add(new Option('Allow','allow'))
      input.add(new Option('Block','block'))
      input.value=existing?.allowed.includes(key)?'allow':existing?.blocked.includes(key)?'block':'inherit'
    }else{
      input.type='checkbox'
      input.checked=!!row.modules?.includes(key)
    }
    label.append(input)
    choices.append(label)
  }
  $('#permSave').textContent=personal?'Save access':deleting?'Delete role':'Save role'
  $('#permError').textContent=''
  summarize()
  perm.showModal()
}
function selection(){
  const inputs=$('#permissions form').elements
  const matching=value=>keys.filter(k=>inputs[k].value===value)
  return {role_id:picker.value||null,allowed:matching('allow'),blocked:matching('block')}
}
function summarize(){
  const summary=$('#permSummary')
  if(editing.mode==='delete'){summary.textContent='';return}
  const inputs=$('#permissions form').elements
  const personal=editing.mode==='employee'
  const inherited=accessRoles.find(r=>r.id===picker.value)?.modules||[]
  if(personal)for(const key of keys)inputs[key].options[0].textContent='Inherit · '+(inherited.includes(key)?'Allowed':'Blocked')
  const modules=personal?permitted(selection()):keys.filter(key=>inputs[key].checked)
  summary.textContent='Access when active · '+['Home',...modules.map(key=>catalog[key])].join(', ')
}
$('#permissions form').onchange=summarize
$('#permissions form').onsubmit=async e=>{
  e.preventDefault()
  const {mode,row}=editing, current=generation
  const name=$('#roleName').value.trim()
  if(mode==='role'&&(!name||/^(no role|admin|administrator)$/i.test(name))){
    $('#permError').textContent='Choose a non-empty role name other than Admin, Administrator or No role.'
    return
  }
  $('#permError').textContent=''
  $('#permCancel').disabled=$('#permSave').disabled=true
  try{
    if(mode==='employee'){
      await cloud.access('assignments?on_conflict=user_id','POST',{user_id:row.user_id,...selection()},'resolution=merge-duplicates,return=representation')
    }else if(mode==='delete'){
      await cloud.access('roles?id=eq.'+row.id,'DELETE')
    }else{
      const modules=keys.filter(k=>e.target.elements[k].checked)
      await cloud.access(row.id?'roles?id=eq.'+row.id:'roles',row.id?'PATCH':'POST',{name,modules})
    }
    if(current!==generation)return
    perm.close()
    loadStaff(mode==='employee'?'Access saved.':mode==='delete'?'Role deleted.':'Role saved.')
  }catch(err){
    if(current===generation)$('#permError').textContent=err.message
  }finally{$('#permCancel').disabled=$('#permSave').disabled=false}
}

const view=$('#moduleView')
view.querySelector('button').onclick=()=>view.close()
view.onclose=()=>{openModule=null}
async function loadModules(current,requested=null){
  const version=++moduleVersion
  const list=$('#metrics'), message=$('#moduleNotice')
  try{
    const rows=await cloud.access('modules?select=module_key,title,metric,amount')
    if(current!==generation||version!==moduleVersion)return
    rows.sort((a,b)=>keys.indexOf(a.module_key)-keys.indexOf(b.module_key))
    message.textContent=rows.length?'':'No modules assigned. Contact your administrator for access.'
    const target=requested||openModule
    if(target&&!rows.some(row=>row.module_key===target)){
      view.close()
      message.textContent='Access changed. This module is unavailable.'
    }
    list.replaceChildren()
    for(const row of rows){
      const amount=(row.module_key==='sales'?'₹':'')+Number(row.amount).toLocaleString('en-IN')
      const card=node('button',null,'moduleCard')
      card.append(node('span',row.title+' →'),node('strong',amount),node('small',row.metric))
      card.onclick=()=>loadModules(current,row.module_key)
      list.append(card)
      if(row.module_key===target){
        openModule=target
        view.querySelector('h2').textContent=row.title
        view.querySelector('p').textContent=row.metric+' · '+amount+'. Transaction entry is not available yet.'
        if(!view.open)view.showModal()
      }
    }
  }catch(err){
    if(current!==generation||version!==moduleVersion)return
    view.close()
    list.replaceChildren()
    message.textContent=err.message
  }
}
