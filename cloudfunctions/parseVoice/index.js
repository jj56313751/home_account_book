// cloudfunctions/parseVoice/index.js
// 语音指令解析：录音 fileID 或文本 → 腾讯云 ASR → DeepSeek LLM → 结构化结果
// ASR：腾讯云一句话识别 SentenceRecognition（错误信息明确，便于定位）
// LLM：读取当前家庭配置的大模型（family_ai_config），密钥加密存储
// ASR 环境变量：TENCENT_SECRET_ID、TENCENT_SECRET_KEY
// AI 密钥解密环境变量：AI_CONFIG_SECRET

const cloud = require('wx-server-sdk')
const axios = require('axios')
const tencentcloud = require('tencentcloud-sdk-nodejs-asr')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const lib = require('./lib')

const AsrClient = tencentcloud.asr.v20190614.Client

// ---------- 规则引擎（保留原有逻辑，LLM 不可用时兜底） ----------

/**
 * 尝试从文本中提取结构化信息
 */
function parseByRules(text) {
  if (!text) return null
  const t = text.trim()

  // 意图判断
  const discardWords = ['丢', '扔', '不要', '坏了', '过期', '吃光了']
  const addWords = ['买', '加', '入', '存', '放']
  let intent = 'add'
  if (discardWords.some(w => t.includes(w))) intent = 'discard'
  else if (addWords.some(w => t.includes(w))) intent = 'add'

  // 数量 + 单位
  const qtyMatch = t.match(/(\d+)([个包瓶盒袋斤千克公斤克毫升升份盒])/)
  const quantity = qtyMatch ? Number(qtyMatch[1]) : 1
  const unit = qtyMatch ? qtyMatch[2] : '个'

  // 保质期：两周 / 3天 / 一个月 / 1年
  const shelfMatch = t.match(/(保质期|放|能放|保质)(\d+)([天周年])/) ||
                    t.match(/(\d+)([天周年])*(?:内|后)/)
  let shelfLifeDays = undefined
  if (shelfMatch) {
    const n = Number(shelfMatch[2] || shelfMatch[1])
    const u = shelfMatch[3] || shelfMatch[2]
    if (u === '天') shelfLifeDays = n
    else if (u === '周') shelfLifeDays = n * 7
    else if (u === '年') shelfLifeDays = n * 365
    else if (u === '月') shelfLifeDays = n * 30
  }

  // 位置
  const locationMap = {
    '冰箱': ['家里', '厨房', '冰箱上层'],
    '冷冻': ['家里', '厨房', '冷冻室'],
    '橱柜': ['家里', '厨房', '橱柜'],
    '厨房': ['家里', '厨房'],
    '阳台': ['家里', '阳台'],
    '客厅': ['家里', '客厅']
  }
  let locationPath = undefined
  for (const [kw, path] of Object.entries(locationMap)) {
    if (t.includes(kw)) {
      locationPath = path
      break
    }
  }

  // 物品名：去掉数量单位/保质期/位置关键词，剩下的就是物品名（粗糙但够用）
  let name = t
    .replace(/^\s*\d+[个包瓶盒袋斤千克公斤克毫升升份盒]?/, '')
    .replace(/(保质期|放|能放|保质)\d+[天周年月]*/g, '')
    .replace(/\d+[天周年月]*(?:内|后)/g, '')
    .replace(/(买了|买|加|入|存|放进|放到|丢了|扔了|扔掉|丢掉|不要|坏了|过期|吃光了)/g, '')
    .replace(/(冰箱上层|冰箱下层|冰箱|冷冻室|橱柜|厨房|阳台|客厅|家里)/g, '')
    .replace(/[，。！？、\s]/g, '')
    .trim()

  // 常见物品词典（模糊匹配）
  const itemDict = [
    '鸡蛋', '牛奶', '面包', '苹果', '香蕉', '西红柿', '番茄', '土豆', '胡萝卜',
    '黄瓜', '青菜', '白菜', '猪肉', '牛肉', '鸡肉', '鱼', '虾', '大米', '面',
    '酱油', '醋', '盐', '糖', '油', '可乐', '水', '啤酒', '饼干', '巧克力',
    '罐头', '泡面', '方便面', '火腿肠', '肉肠', '酸奶', '奶酪', '黄油'
  ]
  for (const item of itemDict) {
    if (t.includes(item)) {
      name = item
      break
    }
  }

  // 兜底：如果还没提取到名字，用整句
  if (!name) name = t.replace(/\s/g, '')

  return {
    intent,
    item: {
      name,
      quantity,
      unit,
      locationPath,
      shelfLifeDays
    }
  }
}

// ---------- ASR ----------

let asrClient = null

function getAsrClient() {
  if (!asrClient) {
    asrClient = new AsrClient({
      credential: {
        secretId: process.env.TENCENT_SECRET_ID,
        secretKey: process.env.TENCENT_SECRET_KEY
      },
      region: '',
      profile: {
        httpProfile: { endpoint: 'asr.tencentcloudapi.com' }
      }
    })
  }
  return asrClient
}

/**
 * 调用腾讯云一句话识别把云存储录音转成文本
 * 音频直传（SourceType=1），避免服务端下载签名链接失败
 */
async function recognizeSpeech(fileID) {
  if (!process.env.TENCENT_SECRET_ID || !process.env.TENCENT_SECRET_KEY) {
    throw new Error('未配置 TENCENT_SECRET_ID / TENCENT_SECRET_KEY 环境变量')
  }

  const dl = await cloud.downloadFile({ fileID })
  // 兼容 Buffer / ArrayBuffer / Uint8Array，避免 toString('base64') 拿到空内容
  const audio = Buffer.isBuffer(dl.fileContent)
    ? dl.fileContent
    : Buffer.from(dl.fileContent || [])
  if (!audio.length) {
    throw new Error('录音文件为空')
  }
  if (audio.length < 1000) {
    throw new Error(`录音文件过小（${audio.length} 字节），请重新录制`)
  }
  if (audio.length > 3 * 1024 * 1024) {
    throw new Error('录音文件超过 3MB，请缩短录音时长')
  }
  const header = audio.slice(0, 4).toString('hex')
  console.log('[parseVoice] 音频大小:', audio.length, 'bytes, 头部:', header)

  try {
    const res = await getAsrClient().SentenceRecognition({
      EngSerViceType: '16k_zh',
      SourceType: 1,
      VoiceFormat: 'mp3',
      Data: audio.toString('base64'),
      DataLen: audio.length,
      UsrAudioKey: `key_${Date.now()}`
    })
    const text = res && res.Result ? res.Result.trim() : ''
    if (!text) throw new Error('ASR 未返回识别文本')
    return text
  } catch (err) {
    const code = err && err.code ? err.code : ''
    const message = err && err.message ? err.message : String(err)
    throw new Error(`ASR 调用失败${code ? ` [${code}]` : ''}: ${message}（音频 ${audio.length} 字节，头部 ${header}）`)
  }
}

// ---------- LLM ----------

/**
 * 取北京时间（UTC+8）的今天，返回年月日与当天 0 点的 UTC 毫秒数
 */
function chinaToday() {
  const now = new Date(Date.now() + 8 * 60 * 60 * 1000)
  const y = now.getUTCFullYear()
  const m = now.getUTCMonth() + 1
  const d = now.getUTCDate()
  return { y, m, d, utc: Date.UTC(y, m - 1, d) }
}

/**
 * 把模型返回的保质日期换算成距离今天的剩余天数
 * 支持 2026-12-15 / 12月15号 / 12-15 等写法
 */
function daysUntilDate(dateStr) {
  if (typeof dateStr !== 'string') return undefined
  const m = dateStr.match(/(?:(\d{4})\s*[-/年.])?\s*(\d{1,2})\s*[-/月.]\s*(\d{1,2})/)
  if (!m) return undefined
  const today = chinaToday()
  const month = Number(m[2]) - 1
  const day = Number(m[3])
  const year = m[1] ? Number(m[1]) : today.y
  let target = Date.UTC(year, month, day)
  // 未写年份且日期已过，按明年计算
  if (!m[1] && target < today.utc) {
    target = Date.UTC(year + 1, month, day)
  }
  const days = Math.round((target - today.utc) / 86400000)
  return days > 0 ? days : undefined
}

function buildPrompt(text) {
  const today = chinaToday()
  const todayStr = `${today.y}-${String(today.m).padStart(2, '0')}-${String(today.d).padStart(2, '0')}`
  return `你是一个家庭物资台账助手，请从用户指令中提取结构化信息。
必须只返回严格的 JSON 对象，不要 markdown，不要解释。
今天是 ${todayStr}（北京时间）。
JSON 格式：
{
  "intent": "add" 或 "discard",
  "item": {
    "name": "物品名称",
    "quantity": 数字,
    "unit": "个/包/瓶/盒/罐/袋/g/ml",
    "locationPath": ["家里", "厨房", "冰箱上层"] 或 [],
    "expireDate": "YYYY-MM-DD" 或 null,
    "shelfLifeDays": 数字 或 null
  }
}
规则：
1. intent 只能是 add（买、存、放、加入）或 discard（丢、扔、不要、坏了、过期、吃光）。
2. 数量默认为 1；单位归一化：1盒=1、1包=1、1瓶=1、1罐=1，1斤=500g，保留用户说出的量词（罐、瓶、袋、盒、包），未识别用"个"。
3. 位置映射：冰箱->["家里","厨房","冰箱上层"]，冷冻->["家里","厨房","冷冻室"]，橱柜->["家里","厨房","橱柜"]，厨房->["家里","厨房"]，阳台->["家里","阳台"]，客厅->["家里","客厅"]；未识别用 []。
4. 保质期识别：
   - 用户说的是具体日期（如"12月15号""到月底""下周五"）时，换算成具体日期填入 expireDate（格式 YYYY-MM-DD），shelfLifeDays 返回 null。
   - 用户说的是相对时长（如"两周""3天""一个月"）时，shelfLifeDays 返回对应天数，expireDate 返回 null。
   - 日期没写年份时，若该日期已早于今天，则按下一年计算。
   - 完全识别不到时，expireDate 和 shelfLifeDays 都返回 null。

用户指令："""${text}"""`
}

/**
 * 校验并归一化 LLM 返回结果
 */
function normalizeLLMResult(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('LLM 返回结果格式异常')
  }
  const item = raw.item || {}
  const days = Number(item.shelfLifeDays)
  // 优先用具体保质日期换算剩余天数，其次用模型给出的相对天数
  const expireDays = daysUntilDate(item.expireDate)
  return {
    intent: raw.intent === 'discard' ? 'discard' : 'add',
    item: {
      name: typeof item.name === 'string' ? item.name.trim() : '',
      quantity: Number(item.quantity) > 0 ? Number(item.quantity) : 1,
      unit: typeof item.unit === 'string' && item.unit.trim() ? item.unit.trim() : '个',
      locationPath: Array.isArray(item.locationPath)
        ? item.locationPath.filter(p => typeof p === 'string' && p.trim())
        : [],
      expireDate: typeof item.expireDate === 'string' && item.expireDate.trim() ? item.expireDate.trim() : undefined,
      shelfLifeDays: expireDays !== undefined
        ? expireDays
        : (Number.isFinite(days) && days > 0 ? days : undefined)
    }
  }
}

/**
 * 调用当前家庭配置的大模型解析用户指令
 */
async function callFamilyModel(text, aiConf) {
  const extra = aiConf.extraConfig || {}
  const payload = {
    model: aiConf.model,
    messages: [
      { role: 'system', content: '你是家庭物资台账助手，只输出 JSON 对象。' },
      { role: 'user', content: buildPrompt(text) }
    ],
    temperature: typeof extra.temperature === 'number' ? extra.temperature : 0.1,
    response_format: { type: 'json_object' }
  }
  if (extra.max_tokens) {
    payload.max_tokens = Number(extra.max_tokens)
  }

  console.log('[AI] 语音解析请求:', JSON.stringify({ text, model: aiConf.model, provider: aiConf.provider }))

  const res = await axios.post(
    aiConf.url,
    payload,
    {
      headers: {
        Authorization: `Bearer ${aiConf.apiKey}`,
        'Content-Type': 'application/json'
      },
      timeout: 20000
    }
  )

  console.log('[AI] 接口原始响应:', JSON.stringify({ status: res.status, data: res.data }))

  const content = res.data &&
    res.data.choices &&
    res.data.choices[0] &&
    res.data.choices[0].message &&
    res.data.choices[0].message.content
  if (!content) throw new Error('大模型返回内容为空')

  const result = normalizeLLMResult(JSON.parse(content))
  console.log('[AI] 归一化输出:', JSON.stringify(result))
  return result
}

function detectMissingFields(parsed) {
  const missing = []
  if (!parsed.item || !parsed.item.name) missing.push('name')
  if (!parsed.item.quantity) missing.push('quantity')
  if (!parsed.item.locationPath || parsed.item.locationPath.length === 0) missing.push('location')
  return missing
}

exports.main = async (event) => {
  const { text, fileID } = event || {}
  let rawText = typeof text === 'string' ? text.trim() : ''

  // 登录态 + 家庭归属校验
  const auth = await lib.requireFamily(db, cloud)
  if (auth.error) return auth.error

  // 读取家庭维度的大模型配置
  const aiRecord = await lib.getFamilyAiConfig(db, auth.family._id)
  if (!aiRecord) {
    return { code: 402, message: '请家庭管理员先配置大模型 API Key' }
  }
  let aiConf
  try {
    aiConf = lib.buildAiClientConfig(aiRecord)
  } catch (err) {
    return { code: 500, message: err.message || '读取大模型配置失败' }
  }

  try {
    // 没有文本时，先用腾讯云 ASR 把云存储录音转成文本
    if (!rawText && fileID) {
      rawText = await recognizeSpeech(fileID)
    }
    if (!rawText) {
      return { code: 400, message: '缺少 text 或 fileID 参数' }
    }

    // 优先用大模型解析，失败时降级到原有规则引擎
    let result
    try {
      result = await callFamilyModel(rawText, aiConf)
    } catch (llmErr) {
      console.warn('大模型解析失败，降级规则引擎:', llmErr.message)
      result = parseByRules(rawText)
    }

    if (!result || !result.item) {
      return { code: 422, message: '无法解析指令', data: { rawText, missingFields: ['all'] } }
    }

    const missingFields = detectMissingFields(result)

    return {
      code: 0,
      message: 'ok',
      data: {
        intent: result.intent,
        item: result.item,
        reason: result.intent === 'discard' ? result.item.name : undefined,
        rawText,
        missingFields
      }
    }
  } catch (err) {
    console.error('parseVoice failed:', err)
    return { code: -1, message: err.message || 'parseVoice failed' }
  }
}
