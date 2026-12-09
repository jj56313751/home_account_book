// cloudfunctions/aiConfigUpdate/index.js
// 更新家庭 AI 配置（仅 owner，API Key 加密存储）

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const lib = require('./lib')

exports.main = async (event) => {
  const auth = await lib.requireFamily(db, cloud)
  if (auth.error) return auth.error

  if (auth.role !== 'owner') {
    return lib.fail(403, '仅家庭管理员可修改 AI 配置')
  }

  const payload = event || {}
  const provider = String(payload.provider || '').trim()
  const baseUrl = String(payload.base_url || '').trim()
  const modelName = String(payload.model_name || '').trim()
  const apiKey = String(payload.api_key || '').trim()
  const extraConfig = payload.extra_config && typeof payload.extra_config === 'object'
    ? payload.extra_config
    : {}

  if (!provider) return lib.fail(400, '请选择服务商')
  if (!baseUrl) return lib.fail(400, '请填写 API Base URL')
  if (!modelName) return lib.fail(400, '请填写默认模型名称')

  try {
    const existing = await lib.getFamilyAiConfig(db, auth.family._id)
    if (!apiKey && !existing) {
      return lib.fail(400, '请填写 API Key')
    }

    const now = new Date().toISOString()
    const data = {
      provider,
      base_url: baseUrl,
      model_name: modelName,
      extra_config: extraConfig,
      configured_by: auth.user._id,
      updated_at: now
    }
    if (apiKey) {
      data.api_key = lib.encryptApiKey(apiKey)
    }

    let apiKeyMask = ''
    if (apiKey) {
      apiKeyMask = lib.maskApiKey(apiKey)
    } else if (existing) {
      apiKeyMask = lib.maskApiKey(lib.decryptApiKey(existing.api_key))
    }

    if (existing) {
      await db.collection('family_ai_config').doc(existing._id).update({ data })
    } else {
      await db.collection('family_ai_config').add({
        data: Object.assign({ family_id: auth.family._id, created_at: now }, data)
      })
    }

    return lib.ok({
      configured: true,
      provider,
      base_url: baseUrl,
      model_name: modelName,
      api_key_mask: apiKeyMask,
      extra_config: extraConfig,
      updated_at: now
    })
  } catch (err) {
    console.error('[aiConfigUpdate] 保存失败:', err)
    return lib.fail(-1, err.message || '保存 AI 配置失败')
  }
}
