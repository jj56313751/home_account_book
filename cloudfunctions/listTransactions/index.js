// cloudfunctions/listTransactions/index.js

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const lib = require('./lib')

exports.main = async (event) => {
  const { itemId, type, limit = 50 } = event || {}

  // 登录态 + 家庭归属校验
  const auth = await lib.requireFamily(db, cloud)
  if (auth.error) return auth.error

  try {
    const where = { family_id: auth.family._id }
    if (itemId) where.itemId = itemId
    if (type) where.type = type

    const res = await db.collection('transactions')
      .where(where)
      .orderBy('createdAt', 'desc')
      .limit(limit)
      .get()

    return { code: 0, message: 'ok', data: { transactions: res.data } }
  } catch (err) {
    return { code: -1, message: err.message || 'listTransactions failed' }
  }
}
