// cloudfunctions/aiConfigTest/index.js
// 测试家庭 AI 配置连通性（仅 owner）

const cloud = require('wx-server-sdk')
const axios = require('axios')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const lib = require('./lib')

function extractErrorMessage(err) {
  if (err && err.response && err.response.data) {
    const data = err.response.data
    if (typeof data === 'string') return data
    if (data.error && data.error.message) return data.error.message
    if (data.message) return data.message
  }
  return (err && err.message) || '连接失败'
}

exports.main = async (event) => {
  const auth = await lib.requireFamily(db, cloud)
  if (auth.error) return auth.error

  if (auth.role !== 'owner') {
    return lib.fail(403, '仅家庭管理员可测试 AI 配置')
  }

  const payload = event || {}

  try {
    const existing = await lib.getFamilyAiConfig(db, auth.family._id)

    const provider = String(payload.provider || (existing && existing.provider) || '').trim()
    const baseUrl = String(payload.base_url || (existing && existing.base_url) || '').trim()
    const modelName = String(payload.model_name || (existing && existing.model_name) || '').trim()
    const inputKey = String(payload.api_key || '').trim()

    let apiKey = inputKey
    if (!apiKey && existing) {
      apiKey = lib.decryptApiKey(existing.api_key)
    }

    if (!baseUrl) return lib.fail(400, '请填写 API Base URL')
    if (!modelName) return lib.fail(400, '请填写默认模型名称')
    if (!apiKey) return lib.fail(400, '请填写 API Key')

    const url = lib.resolveChatUrl(baseUrl)
    console.log('[aiConfigTest] 发起测试:', JSON.stringify({
      provider,
      url,
      model: modelName,
      api_key: lib.maskApiKey(apiKey)
    }))

    const res = await axios.post(
      url,
      {
        model: modelName,
        messages: [{ role: 'user', content: '你好，请只回复 OK' }],
        max_tokens: 8
      },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        timeout: 15000
      }
    )

    return lib.ok({
      success: true,
      message: '连接成功',
      model: modelName,
      status: res.status
    })
  } catch (err) {
    const message = extractErrorMessage(err)
    console.error('[aiConfigTest] 测试失败:', message)
    return lib.ok({ success: false, message })
  }
}
