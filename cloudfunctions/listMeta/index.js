// cloudfunctions/listMeta/index.js
// 一次性返回：位置树 + 品类列表 + 最近提醒（首页轻量数据）

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const lib = require('./lib')

exports.main = async () => {
  // 登录态校验（位置/品类为全局字典，无需按家庭过滤）
  const auth = await lib.getAuthContext(db, cloud)
  if (auth.error) return auth.error

  try {
    const [locRes, catRes] = await Promise.all([
      db.collection('locations').orderBy('sort', 'asc').get(),
      db.collection('categories').orderBy('defaultShelfLifeDays', 'asc').get()
    ])

    return {
      code: 0,
      message: 'ok',
      data: {
        locations: locRes.data,
        categories: catRes.data
      }
    }
  } catch (err) {
    console.error('listMeta failed:', err)
    return { code: -1, message: err.message || 'listMeta failed' }
  }
}
