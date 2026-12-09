// cloudfunctions/listReminders/index.js

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const lib = require('./lib')

exports.main = async (event) => {
  const { status } = event || {}

  // 登录态 + 家庭归属校验
  const auth = await lib.requireFamily(db, cloud)
  if (auth.error) return auth.error

  try {
    const where = { family_id: auth.family._id }
    if (status) where.status = status

    const res = await db.collection('reminders')
      .where(where)
      .orderBy('notifyAt', 'asc')
      .limit(100)
      .get()

    return { code: 0, message: 'ok', data: { reminders: res.data } }
  } catch (err) {
    return { code: -1, message: err.message || 'listReminders failed' }
  }
}
