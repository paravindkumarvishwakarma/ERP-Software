// Only public project identifiers belong here. Blank values keep Pages in demo mode.
const projectRef = 'yydhkunsabntblfgraqd'
const publishableKey = 'sb_publishable_N89bOvziI-sEx7L71DrupQ_HEOyGBvo'

function employeeClient(ref, key, send = fetch) {
  if (!/^[a-z0-9]{20}$/.test(ref) || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return null
  const base = 'https://' + ref + '.supabase.co'
  let token = null
  let tracked = false
  async function call(path, method, data, bearer, prefer) {
    const headers = { apikey: key }
    if (prefer) headers.Prefer=prefer
    if (bearer) headers.Authorization = 'Bearer ' + bearer
    if (data) headers['Content-Type'] = 'application/json'
    try {
      return await send(base + path, {
        method, headers, body: JSON.stringify(data), cache:'no-store',
        credentials:'omit', redirect:'error', signal:AbortSignal.timeout(12000)
      })
    } catch {
      throw Error('Cannot reach employee sign-in. Check your connection and try again.')
    }
  }
  async function profile() {
    if (!token) throw Error('Please sign in again.')
    const response = await call('/rest/v1/employees?select=display_name,is_admin&active=eq.true', 'GET', undefined, token)
    if (!response.ok) throw Error('Unable to verify access. Please sign in again.')
    const rows = await response.json()
    if (rows.length !== 1 || !rows[0].display_name) throw Error('Access is inactive. Contact your administrator.')
    return {name:rows[0].display_name,admin:rows[0].is_admin===true}
  }
  async function logout() {
    const current = token
    const logEnd = tracked
    tracked = false
    token = null
    if (!current) return
    const response = await call('/auth/v1/logout?scope=local', 'POST', undefined, current)
    if (!response.ok && response.status !== 401) throw Error('Could not confirm remote sign-out.')
    if(response.ok && logEnd){
      // Auth has removed the session. Its signed, unexpired token still
      // identifies this exact login for the database confirmation check.
      try{
        const logged=await call('/rest/v1/rpc/erp_log_logout','POST',{},current)
        if(!logged.ok||await logged.json()!==true)return false
      }catch{return false}
    }
    return true
  }
  async function login(email, password) {
    const response = await call('/auth/v1/token?grant_type=password','POST',
      { email:email.trim(), password })
    if (response.status === 429) throw Error('Too many attempts. Please try again later.')
    if (!response.ok) throw Error('Sign-in failed. Check your email and password.')
    const session = await response.json()
    token = session.access_token
    try {
      const account = await profile()
      const result=await call('/rest/v1/rpc/erp_log_login','POST',{},token)
      if(!result.ok||await result.json()!==true)throw Error('Could not verify the login session. Please sign in again.')
      tracked=true
      return { ...account, expires:session.expires_in || 3600 }
    } catch (error) {
      await logout().catch(()=>{})
      throw error
    }
  }
  async function changePassword(password) {
    await profile()
    const response = await call('/auth/v1/user','PUT',{password},token)
    if (!response.ok) throw Error('Password update failed. Try a different password or sign in again.')
  }
  async function manage(data){
    if(!token) throw Error('Please sign in again.')
    const response=await call('/functions/v1/manage-employees','POST',data,token)
    const result=await response.json()
    if(!response.ok) throw Error(result.error||'Could not complete the request. Please sign in again.')
    return result
  }
  async function access(path,method='GET',data,prefer='return=representation'){
    if(!token)throw Error('Please sign in again.')
    const response=await call('/rest/v1/erp_'+path,method,data,token,method==='GET'?undefined:prefer)
    if(!response.ok){
      if(path.startsWith('records'))throw Error('Unable to save the record. Check the values and your current permissions.')
      if(response.status===409)throw Error(method==='DELETE'?'Reassign employees before deleting this role.':'That role name is already in use.')
      if(path.startsWith('logins?'))throw Error('Unable to load login history. Refresh or sign in again.')
      throw Error('Could not '+(method==='GET'?'read':'save')+(path.startsWith('activity?')?' activity history.':' permissions.')+' Check your access and try again.')
    }
    const rows=await response.json()
    if(method!=='GET'&&rows.length!==1)throw Error('Nothing changed. Check your access and refresh the list.')
    return rows
  }
  return {login, logout, profile, changePassword, manage, access}
}

const employees = location.protocol === 'https:' ? employeeClient(projectRef,publishableKey) : null
