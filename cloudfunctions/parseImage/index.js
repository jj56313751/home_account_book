// cloudfunctions/parseImage/index.js
// 拍照识别：读取家庭 AI 配置，调用多模态大模型识别物品

const cloud = require('wx-server-sdk')
const axios = require('axios')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const lib = require('./lib')

function detectMime(fileID) {
  const lower = String(fileID || '').toLowerCase()
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.gif')) return 'image/gif'
  return 'image/jpeg'
}

function buildImagePrompt() {
  return `你是家庭物资台账助手，请识别图片中的物品，并只返回严格的 JSON 对象，不要 markdown，不要解释。
JSON 格式：
{
  "name": "物品名称",
  "category": "品类（如 蔬菜/水果/肉类/饮品/零食/调料/其他）",
  "quantity": 数字,
  "unit": "个/包/瓶/盒/袋/斤/g/ml",
  "shelfLifeDays": 数字或null
}
规则：数量默认 1；看不出保质期时 shelfLifeDays 返回 null。`
}

function normalizeResult(raw) {
  const item = (raw && raw.item) || raw || {}
  const days = Number(item.shelfLifeDays)
  const quantity = Number(item.quantity)
  return {
    name: typeof item.name === 'string' ? item.name.trim() : '',
    category: typeof item.category === 'string' ? item.category.trim() : '',
    quantity: quantity > 0 ? quantity : 1,
    unit: typeof item.unit === 'string' && item.unit.trim() ? item.unit.trim() : '个',
    shelfLifeDays: Number.isFinite(days) && days > 0 ? days : undefined
  }
}

exports.main = async (event) => {
  const { fileID } = event || {}
  if (!fileID) {
    return lib.fail(400, '缺少图片 fileID')
  }

  // 登录态 + 家庭归属校验
  const auth = await lib.requireFamily(db, cloud)
  if (auth.error) return auth.error

  // 读取家庭维度的大模型配置
  const aiRecord = await lib.getFamilyAiConfig(db, auth.family._id)
  if (!aiRecord) {
    return lib.fail(402, '请家庭管理员先配置大模型 API Key')
  }

  let aiConf
  try {
    aiConf = lib.buildAiClientConfig(aiRecord)
  } catch (err) {
    return lib.fail(500, err.message || '读取大模型配置失败')
  }

  try {
    const dl = await cloud.downloadFile({ fileID })
    const buffer = Buffer.isBuffer(dl.fileContent)
      ? dl.fileContent
      : Buffer.from(dl.fileContent || [])
    if (!buffer.length) {
      return lib.fail(400, '图片文件为空')
    }
    if (buffer.length > 10 * 1024 * 1024) {
      return lib.fail(400, '图片超过 10MB，请压缩后重试')
    }

    const dataUrl = `data:${detectMime(fileID)};base64,${buffer.toString('base64')}`
    const extra = aiConf.extraConfig || {}
    const payload = {
      model: aiConf.model,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: buildImagePrompt() },
            { type: 'image_url', image_url: { url: dataUrl } }
          ]
        }
      ],
      temperature: typeof extra.temperature === 'number' ? extra.temperature : 0.1,
      response_format: { type: 'json_object' }
    }
    if (extra.max_tokens) payload.max_tokens = Number(extra.max_tokens)

    console.log('[parseImage] 请求模型:', JSON.stringify({ model: aiConf.model, provider: aiConf.provider, size: buffer.length }))

    // 调试日志：记录识别请求入参（base64 图片体积过大，仅记录元信息）
    console.log('[parseImage] 识别请求入参:', JSON.stringify({
      model: aiConf.model,
      provider: aiConf.provider,
      mime: detectMime(fileID),
      imageBytes: buffer.length,
      temperature: payload.temperature,
      maxTokens: payload.max_tokens || null,
      prompt: buildImagePrompt()
    }))

    const startAt = Date.now()
    const res = await axios.post(aiConf.url, payload, {
      headers: {
        Authorization: `Bearer ${aiConf.apiKey}`,
        'Content-Type': 'application/json'
      },
      timeout: 30000
    })

    // 调试日志：记录模型原始响应（含耗时和 token 用量）
    const rawContent = res.data &&
      res.data.choices &&
      res.data.choices[0] &&
      res.data.choices[0].message &&
      res.data.choices[0].message.content
    console.log('[parseImage] 模型原始响应:', JSON.stringify({
      status: res.status,
      elapsedMs: Date.now() - startAt,
      content: rawContent || null,
      usage: (res.data && res.data.usage) || null
    }))

    const content = res.data &&
      res.data.choices &&
      res.data.choices[0] &&
      res.data.choices[0].message &&
      res.data.choices[0].message.content
    if (!content) {
      return lib.fail(500, '大模型返回内容为空')
    }

    const parsed = typeof content === 'string' ? JSON.parse(content) : content
    const item = normalizeResult(parsed)
    if (!item.name) {
      return lib.fail(422, '未能识别出物品，请手动填写')
    }

    // 调试日志：记录归一化后的识别结果
    console.log('[parseImage] 归一化输出:', JSON.stringify(item))

    return lib.ok({ item, confidence: 0.8 })
  } catch (err) {
    console.error('[parseImage] 识别失败:', err.message)
    return lib.fail(-1, err.message || '图片识别失败')
  }
}
