// cloudfunctions/parseVoice/index.js
// 语音指令解析：接收前端 ASR 后的纯文本 → 规则引擎 + 模拟 LLM → 输出结构化结果
// TODO: 替换为真实 LLM API，Prompt 设计见 docs/ai-integration.md

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

// ---------- 规则引擎（MVP 阶段足够覆盖大多数场景） ----------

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

/**
 * 模拟 LLM（真实 LLM 返回的 JSON 格式）
 * 后续替换成 axios 调用智谱/通义千问即可，保持输入输出不变
 */
function mockLLMParse(text) {
  // 把规则引擎结果包成 LLM 风格
  return parseByRules(text)
}

function detectMissingFields(parsed) {
  const missing = []
  if (!parsed.item || !parsed.item.name) missing.push('name')
  if (!parsed.item.quantity) missing.push('quantity')
  if (!parsed.item.locationPath || parsed.item.locationPath.length === 0) missing.push('location')
  return missing
}

exports.main = async (event) => {
  const { text } = event || {}
  if (!text) return { code: 400, message: '缺少 text 参数' }

  try {
    // MVP 先用规则引擎（通过 mockLLMParse 统一入口）
    // 真实 LLM 接入：await callRealLLM(text)
    const result = mockLLMParse(text)

    if (!result || !result.item) {
      return { code: 422, message: '无法解析指令', data: { rawText: text, missingFields: ['all'] } }
    }

    const missingFields = detectMissingFields(result)

    return {
      code: 0,
      message: 'ok',
      data: {
        intent: result.intent,
        item: result.item,
        reason: result.intent === 'discard' ? result.item.name : undefined,
        rawText: text,
        missingFields
      }
    }
  } catch (err) {
    console.error('parseVoice failed:', err)
    return { code: -1, message: err.message || 'parseVoice failed' }
  }
}
