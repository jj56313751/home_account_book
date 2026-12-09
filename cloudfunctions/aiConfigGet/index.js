// cloudfunctions/aiConfigGet/index.js
// 获取家庭 AI 配置（API Key 仅返回掩码）

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const lib = require('./lib')

exports.main = async () => {
  const auth = await lib.requireFamily(db, cloud)
  if (auth.error) return auth.error

  try {
    const record = await lib.getFamilyAiConfig(db, auth.family._id)
    const canEdit = auth.role === 'owner'

    if (!record) {
      return lib.ok({ configured: false, can_edit: canEdit })
    }

    let apiKeyMask = ''
    try {
      apiKeyMask = lib.maskApiKey(lib.decryptApiKey(record.api_key))
    } catch (err) {
      console.error('[aiConfigGet] API Key 解密失败:', err.message)
      apiKeyMask = '****'
    }

    return lib.ok({
      configured: true,
      can_edit: canEdit,
      provider: record.provider,
      base_url: record.base_url,
      model_name: record.model_name,
      api_key_mask: apiKeyMask,
      extra_config: record.extra_config || {},
      updated_at: record.updated_at
    })
  } catch (err) {
    console.error('[aiConfigGet] 读取失败:', err)
    return lib.fail(-1, err.message || '读取 AI 配置失败')
  }
}
