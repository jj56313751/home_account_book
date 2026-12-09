// cloudfunctions/familyMembers/index.js
// 当前家庭成员列表

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command
const lib = require('./lib')

exports.main = async () => {
  const auth = await lib.requireFamily(db, cloud)
  if (auth.error) return auth.error

  try {
    const memberRes = await db.collection('family_members')
      .where({ family_id: auth.family._id })
      .orderBy('joined_at', 'asc')
      .limit(100)
      .get()

    const members = memberRes.data
    const userIds = members.map(m => m.user_id).filter(Boolean)
    let userMap = {}
    if (userIds.length) {
      const userRes = await db.collection('users')
        .where({ _id: _.in(userIds) })
        .limit(100)
        .get()
      userMap = userRes.data.reduce((acc, u) => {
        acc[u._id] = u
        return acc
      }, {})
    }

    const list = members.map(m => {
      const u = userMap[m.user_id] || {}
      return {
        _id: m._id,
        user_id: m.user_id,
        nickname: u.nickname || '微信用户',
        avatar: u.avatar || '',
        role: m.role,
        joined_at: m.joined_at
      }
    })

    return lib.ok({ members: list })
  } catch (err) {
    console.error('[familyMembers] 查询失败:', err)
    return lib.fail(-1, err.message || '查询成员失败')
  }
}
