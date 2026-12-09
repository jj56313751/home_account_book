// cloudfunctions/familyLeave/index.js
// 普通成员退出家庭（owner 不允许直接退出，避免家庭无管理员）

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const lib = require('./lib')

exports.main = async () => {
  const auth = await lib.getAuthContext(db, cloud)
  if (auth.error) return auth.error

  if (!auth.membership) {
    return lib.fail(400, '你还没有加入家庭')
  }
  if (auth.membership.role === 'owner') {
    return lib.fail(400, '家庭管理员不能退出家庭')
  }

  try {
    await db.collection('family_members').doc(auth.membership._id).remove()
    return lib.ok({ left: true })
  } catch (err) {
    console.error('[familyLeave] 退出家庭失败:', err)
    return lib.fail(-1, err.message || '退出家庭失败')
  }
}
