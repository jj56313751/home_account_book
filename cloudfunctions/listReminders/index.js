// cloudfunctions/listReminders/index.js

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event) => {
  const { status } = event || {}
  try {
    const where = {}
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
