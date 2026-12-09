// lib.js - 云函数公共工具：登录态、家庭上下文、AI 配置加解密
// 说明：该文件会被复制到每个需要登录校验的云函数目录下（微信云函数按目录独立部署）
const crypto = require('crypto')

// 统一成功返回
function ok(data) {
  return { code: 0, message: 'ok', data }
}

// 统一失败返回
function fail(code, message) {
  return { code, message }
}

// 读取当前微信身份 + 用户 + 家庭上下文
// 返回：{ openid, user, membership, family, role } 或 { error }
async function getAuthContext(db, cloud) {
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) {
    return { error: fail(401, '未登录，请先登录') }
  }

  const userRes = await db.collection('users').where({ openid: OPENID }).limit(1).get()
  if (!userRes.data.length) {
    return { error: fail(401, '未登录，请先登录') }
  }
  const user = userRes.data[0]

  const memberRes = await db.collection('family_members').where({ user_id: user._id }).limit(1).get()
  const membership = memberRes.data.length ? memberRes.data[0] : null

  let family = null
  if (membership) {
    const famRes = await db.collection('families').doc(membership.family_id).get().catch(() => null)
    if (famRes && famRes.data) {
      family = Object.assign({}, famRes.data, { _id: membership.family_id })
    }
  }

  return {
    openid: OPENID,
    user,
    membership,
    family,
    role: membership ? membership.role : null
  }
}

// 要求已登录且已加入家庭
async function requireFamily(db, cloud) {
  const ctx = await getAuthContext(db, cloud)
  if (ctx.error) return ctx
  if (!ctx.family) {
    return { error: fail(403, '你还没有加入家庭，请先创建或加入家庭') }
  }
  return ctx
}

// 从环境变量派生 AES-256 密钥
function getSecretKey() {
  const secret = process.env.AI_CONFIG_SECRET
  if (!secret) {
    throw new Error('云函数未配置 AI_CONFIG_SECRET 环境变量，无法加解密 API Key')
  }
  return crypto.createHash('sha256').update(secret).digest()
}

// 加密 API Key（AES-256-GCM，禁止明文落库）
function encryptApiKey(plain) {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', getSecretKey(), iv)
  const encrypted = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`
}

// 解密 API Key
function decryptApiKey(encoded) {
  const parts = String(encoded || '').split(':')
  if (parts.length !== 3) {
    throw new Error('API Key 密文格式异常')
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', getSecretKey(), Buffer.from(parts[0], 'base64'))
  decipher.setAuthTag(Buffer.from(parts[1], 'base64'))
  const decrypted = Buffer.concat([decipher.update(Buffer.from(parts[2], 'base64')), decipher.final()])
  return decrypted.toString('utf8')
}

// 掩码显示 API Key，例如 sk-****abcd
function maskApiKey(key) {
  const s = String(key || '')
  if (!s) return ''
  if (s.length <= 8) return `${s.slice(0, 2)}****`
  return `${s.slice(0, 3)}****${s.slice(-4)}`
}

// 规范化 chat/completions 地址
function resolveChatUrl(baseUrl) {
  const url = String(baseUrl || '').trim().replace(/\/+$/, '')
  if (!url) return ''
  return /\/chat\/completions$/.test(url) ? url : `${url}/chat/completions`
}

// 读取家庭 AI 配置原始记录
async function getFamilyAiConfig(db, familyId) {
  const res = await db.collection('family_ai_config').where({ family_id: familyId }).limit(1).get()
  return res.data.length ? res.data[0] : null
}

// 转成调用大模型所需的明文配置
function buildAiClientConfig(record) {
  return {
    provider: record.provider,
    url: resolveChatUrl(record.base_url),
    apiKey: decryptApiKey(record.api_key),
    model: record.model_name,
    extraConfig: record.extra_config || {}
  }
}

// 生成不重复的邀请码
const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function randomInviteCode(length) {
  const len = length || 6
  let code = ''
  for (let i = 0; i < len; i++) {
    code += INVITE_ALPHABET[crypto.randomInt(INVITE_ALPHABET.length)]
  }
  return code
}

async function createUniqueInviteCode(db) {
  for (let i = 0; i < 5; i++) {
    const code = randomInviteCode()
    const res = await db.collection('families').where({ invite_code: code }).limit(1).get()
    if (!res.data.length) return code
  }
  throw new Error('生成邀请码失败，请重试')
}

module.exports = {
  ok,
  fail,
  getAuthContext,
  requireFamily,
  encryptApiKey,
  decryptApiKey,
  maskApiKey,
  resolveChatUrl,
  getFamilyAiConfig,
  buildAiClientConfig,
  randomInviteCode,
  createUniqueInviteCode
}
