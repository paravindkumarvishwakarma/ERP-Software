// Only public project identifiers belong here. Blank values keep Pages in demo mode.
const projectRef = 'yydhkunsabntblfgraqd'
const publishableKey = 'sb_publishable_N89bOvziI-sEx7L71DrupQ_HEOyGBvo'

function employeeClient(ref, key, send = fetch) {
  if (!/^[a-z0-9]{20}$/.test(ref) || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return null
  const base = 'https://' + ref + '.supabase.co'
  let token = null
  async function call(path, method, data, bearer) {
    const headers = { apikey: key }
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
    const response = await call('/rest/v1/employees?select=display_name&active=eq.true', 'GET', undefined, token)
    if (!response.ok) throw Error('Unable to verify access. Please sign in again.')
    const rows = await response.json()
    if (rows.length !== 1 || !rows[0].display_name) throw Error('Access is inactive. Contact your administrator.')
    return rows[0].display_name
  }
  async function logout() {
    const current = token
    token = null
    if (!current) return
    const response = await call('/auth/v1/logout?scope=local', 'POST', undefined, current)
    if (!response.ok && response.status !== 401) throw Error('Could not confirm remote sign-out.')
  }
  async function login(email, password) {
    const response = await call('/auth/v1/token?grant_type=password','POST',
      { email:email.trim(), password })
    if (response.status === 429) throw Error('Too many attempts. Please try again later.')
    if (!response.ok) throw Error('Sign-in failed. Check your email and password.')
    const session = await response.json()
    token = session.access_token
    try {
      const name = await profile()
      return { name, expires:session.expires_in || 3600 }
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
  return {login, logout, profile, changePassword}
}

const employees = location.protocol === 'https:' ? employeeClient(projectRef,publishableKey) : null
