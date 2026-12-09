// cloudfunctions/lookupBarcode/index.js
// 条码查询：优先查本地 history → 查公开商品 API → 降级为 mock
// 真实 API 对接参见 docs/ai-integration.md

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const lib = require('./lib')

// Mock 条码库（常用商品）
const MOCK_BARCODES = {
  '6928805100138': { name: '农夫山泉天然水', category: '饮品', defaultShelfLifeDays: 300, brand: '农夫山泉' },
  '6928869310013': { name: '可口可乐', category: '饮品', defaultShelfLifeDays: 365, brand: '可口可乐' },
  '6901028089803': { name: '康师傅红烧牛肉面', category: '泡面', defaultShelfLifeDays: 180, brand: '康师傅' },
  '6920208888888': { name: '乐事薯片', category: '零食', defaultShelfLifeDays: 270, brand: '乐事' },
  '6901668002563': { name: '蒙牛特仑苏牛奶', category: '奶蛋', defaultShelfLifeDays: 30, brand: '蒙牛' },
  '6901236331969': { name: '伊利金典牛奶', category: '奶蛋', defaultShelfLifeDays: 30, brand: '伊利' },
  '6920000000000': { name: '双汇火腿肠', category: '肉类', defaultShelfLifeDays: 60, brand: '双汇' },
  '6901028075837': { name: '康师傅绿茶', category: '饮品', defaultShelfLifeDays: 365, brand: '康师傅' },
  '6920202888888': { name: '奥利奥饼干', category: '零食', defaultShelfLifeDays: 270, brand: '奥利奥' },
  '6920000000001': { name: '通用罐头', category: '罐头', defaultShelfLifeDays: 730, brand: '' }
}

exports.main = async (event) => {
  const { barcode } = event || {}

  // 登录态 + 家庭归属校验
  const auth = await lib.requireFamily(db, cloud)
  if (auth.error) return auth.error

  if (!barcode) return { code: 400, message: '缺少 barcode' }

  try {
    // 1. 本地 history 查询（仅当前家庭，之前录入过的同条码物品）
    const historyRes = await db.collection('items')
      .where({ barcode, family_id: auth.family._id })
      .orderBy('createdAt', 'desc')
      .limit(1)
      .get()

    if (historyRes.data.length > 0) {
      const item = historyRes.data[0]
      return {
        code: 0,
        message: 'ok',
        data: {
          found: true,
          name: item.name,
          category: item.category,
          defaultShelfLifeDays: item.defaultShelfLife,
          source: 'history'
        }
      }
    }

    // 2. Mock 条码库（MVP 阶段）
    if (MOCK_BARCODES[barcode]) {
      return {
        code: 0,
        message: 'ok',
        data: {
          found: true,
          ...MOCK_BARCODES[barcode],
          source: 'mock'
        }
      }
    }

    // 3. TODO: 真实条码 API（如开放商品库）
    // const res = await axios.get(`https://api.example.com/barcode?code=${barcode}`)

    // 4. 降级
    return {
      code: 0,
      message: 'ok',
      data: {
        found: false,
        source: 'none'
      }
    }
  } catch (err) {
    console.error('lookupBarcode failed:', err)
    return { code: -1, message: err.message, data: { found: false, source: 'none' } }
  }
}
