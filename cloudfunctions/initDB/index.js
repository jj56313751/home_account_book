// cloudfunctions/initDB/index.js
// 首次部署时执行：初始化位置树 + 品类默认保质期

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const DEFAULT_LOCATIONS = [
  { name: '家里', path: ['家里'], parentId: null, sort: 1 },
  { name: '厨房', path: ['家里', '厨房'], parentId: null, sort: 2 },
  { name: '冰箱上层', path: ['家里', '厨房', '冰箱上层'], parentId: null, sort: 3 },
  { name: '冰箱下层', path: ['家里', '厨房', '冰箱下层'], parentId: null, sort: 4 },
  { name: '冷冻室', path: ['家里', '厨房', '冷冻室'], parentId: null, sort: 5 },
  { name: '橱柜', path: ['家里', '厨房', '橱柜'], parentId: null, sort: 6 },
  { name: '阳台', path: ['家里', '阳台'], parentId: null, sort: 7 },
  { name: '客厅', path: ['家里', '客厅'], parentId: null, sort: 8 }
]

const DEFAULT_CATEGORIES = [
  { name: '绿叶菜', defaultShelfLifeDays: 3, icon: '🥬' },
  { name: '根茎菜', defaultShelfLifeDays: 14, icon: '🥕' },
  { name: '肉类', defaultShelfLifeDays: 2, icon: '🥩' },
  { name: '冷冻肉', defaultShelfLifeDays: 180, icon: '🍖' },
  { name: '海鲜', defaultShelfLifeDays: 2, icon: '🦐' },
  { name: '奶蛋', defaultShelfLifeDays: 14, icon: '🥚' },
  { name: '罐头', defaultShelfLifeDays: 730, icon: '🥫' },
  { name: '米面', defaultShelfLifeDays: 365, icon: '🍚' },
  { name: '零食', defaultShelfLifeDays: 90, icon: '🍪' },
  { name: '调料', defaultShelfLifeDays: 365, icon: '🧂' },
  { name: '饮品', defaultShelfLifeDays: 30, icon: '🥤' },
  { name: '水果', defaultShelfLifeDays: 7, icon: '🍎' },
  { name: '其他', defaultShelfLifeDays: 30, icon: '📦' }
]

// 新增集合：登录/家庭/AI 配置
const REQUIRED_COLLECTIONS = ['users', 'families', 'family_members', 'family_ai_config']

exports.main = async (event, context) => {
  const { force } = event || {}
  let locationsCreated = 0
  let categoriesCreated = 0

  try {
    // 集合不存在时自动创建，已存在则忽略
    for (const name of REQUIRED_COLLECTIONS) {
      try {
        await db.createCollection(name)
      } catch (e) {
        console.log(`[initDB] 集合 ${name} 已存在，跳过创建`)
      }
    }

    // 位置
    for (const loc of DEFAULT_LOCATIONS) {
      const existing = await db.collection('locations')
        .where({ path: loc.path })
        .limit(1)
        .get()

      if (existing.data.length === 0 || force) {
        await db.collection('locations').add({ data: loc })
        locationsCreated++
      }
    }

    // 品类
    for (const cat of DEFAULT_CATEGORIES) {
      const existing = await db.collection('categories')
        .where({ name: cat.name })
        .limit(1)
        .get()

      if (existing.data.length === 0 || force) {
        await db.collection('categories').add({ data: cat })
        categoriesCreated++
      }
    }

    return {
      code: 0,
      message: 'ok',
      data: { locationsCreated, categoriesCreated }
    }
  } catch (err) {
    console.error('initDB failed:', err)
    return {
      code: -1,
      message: err.message || 'initDB failed'
    }
  }
}
