import Taro from '@tarojs/taro'

/**
 * 本地登录态（openid 由云函数根据微信身份校验，本地仅做页面跳转判断）
 */
export interface AuthUser {
  _id: string
  openid: string
  nickname?: string
  avatar?: string
}

export interface AuthFamily {
  _id: string
  name: string
  owner_id?: string
  invite_code?: string
  invite_expires_at?: string
}

export type AuthRole = 'owner' | 'member'

export interface AuthSession {
  user: AuthUser
  family: AuthFamily | null
  role: AuthRole | null
}

const SESSION_KEY = 'home_account_session'

/** 读取本地登录态 */
export function getSession(): AuthSession | null {
  try {
    const data = Taro.getStorageSync(SESSION_KEY)
    if (data && data.user) return data as AuthSession
    return null
  } catch (err) {
    return null
  }
}

/** 保存登录态 */
export function setSession(session: AuthSession) {
  Taro.setStorageSync(SESSION_KEY, session)
}

/** 清除登录态 */
export function clearSession() {
  try {
    Taro.removeStorageSync(SESSION_KEY)
  } catch (err) {
    console.error('[auth] 清除登录态失败:', err)
  }
}

/** 更新家庭信息 */
export function updateSessionFamily(family: AuthFamily | null, role: AuthRole | null) {
  const session = getSession()
  if (!session) return
  setSession({ ...session, family, role })
}

function isOnLoginPage() {
  const pages = Taro.getCurrentPages()
  const current = pages[pages.length - 1]
  const route = current && (current as any).route ? String((current as any).route) : ''
  return route.indexOf('pages/login/index') >= 0
}

/** 跳转登录页 */
export function redirectToLogin() {
  if (isOnLoginPage()) return
  clearSession()
  Taro.reLaunch({ url: '/pages/login/index' })
}

/** 跳转选择家庭页 */
export function redirectToFamilySelect() {
  Taro.reLaunch({ url: '/pages/family/index' })
}

/**
 * 页面级登录守卫
 * requireFamily 默认 true：必须已加入家庭
 */
export function guardAuth(options?: { requireFamily?: boolean }): AuthSession | null {
  const session = getSession()
  if (!session) {
    redirectToLogin()
    return null
  }
  if (options?.requireFamily !== false && !session.family) {
    redirectToFamilySelect()
    return null
  }
  return session
}
