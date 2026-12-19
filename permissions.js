const catalog={sales:'Sales',orders:'Orders',inventory:'Inventory',invoices:'Invoices'}
const keys=Object.keys(catalog), perm=$('#permissions'), picker=$('#roleChoice')
let accessRoles=[], grants=[], editing=null, moduleVersion=0, openModule=null
const ops=['view','add','edit','delete']
const opTitle=op=>op[0].toUpperCase()+op.slice(1)
const mutations=keys.flatMap(key=>ops.slice(1).map(op=>key+'.'+op))
function effective(role,grant,key,op){
  const view=(grant?.allowed.includes(key)||role?.modules.includes(key))&&!grant?.blocked.includes(key)
  if(!view||op==='view')return !!view
  const code=key+'.'+op
  return !!(grant?.allow_actions.includes(code)||role?.actions.includes(code))&&!grant?.block_actions.includes(code)
}

function permitted(grant){
  const role=accessRoles.find(r=>r.id===grant?.role_id)
  return keys.filter(key=>effective(role,grant,key,'view'))
}
function showRoles(roles,log=false,logins=false){
  const selected=logins?'login':log?'log':roles?'roles':'people'
  for(const section of ['people','roles','log','login']){
    $('#'+section+'Page').hidden=section!==selected
    $('#'+section+'Tab').setAttribute('aria-pressed',String(section===selected))
  }
  if(logins)loadLogins()
  else if(log)loadHistory()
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
  closeRecordEditor()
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
    for(const key of role.modules){
      const rights=ops.filter(op=>effective(role,null,key,op)).map(opTitle)
      chips.append(node('span',catalog[key]+' · '+rights.join(', ')))
    }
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
  perm.classList.toggle('wide',!deleting)
  if(!deleting){
    choices.append(node('p',personal?'Role follows the assigned role. Allow and Block override it. View is required for all other actions.':'Select View to enable the other actions for a module.'))
    const header=node('div',null,'rightsRow rightsHeader')
    header.append(node('span','Module'),...ops.map(op=>node('span',opTitle(op))))
    choices.append(header)
    for(const key of keys){
      const line=node('div',null,'rightsRow')
      line.append(node('b',catalog[key]))
      for(const op of ops){
        const base=op==='view', code=base?key:key+'.'+op
        const input=node(personal?'select':'input')
        input.name=code
        input.setAttribute('aria-label',catalog[key]+' '+opTitle(op))
        if(personal){
          input.add(new Option('Role','inherit'))
          input.add(new Option('Allow','allow'))
          input.add(new Option('Block','block'))
          const yes=base?existing?.allowed:existing?.allow_actions
          const no=base?existing?.blocked:existing?.block_actions
          input.value=yes?.includes(code)?'allow':no?.includes(code)?'block':'inherit'
        }else{
          input.type='checkbox'
          input.checked=!!(base?row.modules:row.actions)?.includes(code)
        }
        line.append(input)
      }
      choices.append(line)
    }
  }
  $('#permSave').textContent=personal?'Save access':deleting?'Delete role':'Save role'
  $('#permError').textContent=''
  summarize()
  perm.showModal()
}
function selection(){
  const inputs=$('#permissions form').elements
  const matching=(items,value)=>items.filter(k=>inputs[k].value===value)
  return {role_id:picker.value||null,allowed:matching(keys,'allow'),blocked:matching(keys,'block'),
    allow_actions:matching(mutations,'allow'),block_actions:matching(mutations,'block')}
}
function summarize(){
  const summary=$('#permSummary')
  if(editing.mode==='delete'){summary.textContent='';return}
  const inputs=$('#permissions form').elements
  const personal=editing.mode==='employee'
  const role=accessRoles.find(r=>r.id===picker.value)
  const grant=personal?selection():null
  const result=[]
  for(const key of keys){
    const visible=personal?effective(role,grant,key,'view'):inputs[key].checked
    const rights=[]
    for(const op of ops){
      const code=op==='view'?key:key+'.'+op
      const input=inputs[code]
      input.disabled=op!=='view'&&!visible
      if(personal){
        const inherited=op==='view'?role?.modules.includes(key):role?.actions.includes(code)
        input.options[0].textContent=inherited?'Role ✓':'Role –'
        input.dataset.state=input.value
      }else if(input.disabled)input.checked=false
      if(personal?effective(role,grant,key,op):input.checked)rights.push(opTitle(op))
    }
    if(visible)result.push(catalog[key]+' · '+rights.join(', '))
  }
  summary.textContent=result.length?result.join('\n'):'Home only'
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
      const actions=mutations.filter(k=>e.target.elements[k].checked)
      await cloud.access(row.id?'roles?id=eq.'+row.id:'roles',row.id?'PATCH':'POST',{name,modules,actions})
    }
    if(current!==generation)return
    perm.close()
    loadStaff(mode==='employee'?'Access saved.':mode==='delete'?'Role deleted.':'Role saved.')
  }catch(err){
    if(current===generation)$('#permError').textContent=err.message
  }finally{$('#permCancel').disabled=$('#permSave').disabled=false}
}

const view=$('#moduleView')
$('#backHome').onclick=()=>view.close()
view.onclose=()=>{openModule=null;closeRecordEditor()}
async function loadModules(current,requested=null){
  const version=++moduleVersion
  const list=$('#metrics'), message=$('#moduleNotice')
  try{
    const rows=await cloud.access('overview?select=*')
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
        view.querySelector('p').textContent=row.metric+' · '+amount
        showRecords(row,!!requested)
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
