// cloudfunctions/familyRemoveMember/index.js
// 移除家庭成员（仅 owner）

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const lib = require('./lib')

exports.main = async (event) => {
  const auth = await lib.requireFamily(db, cloud)
  if (auth.error) return auth.error

  if (auth.role !== 'owner') {
    return lib.fail(403, '仅家庭管理员可操作')
  }

  const memberId = String((event && event.memberId) || '').trim()
  if (!memberId) {
    return lib.fail(400, '缺少成员 ID')
  }

  try {
    const targetRes = await db.collection('family_members').doc(memberId).get().catch(() => null)
    if (!targetRes || !targetRes.data) {
      return lib.fail(404, '成员不存在')
    }

    const target = targetRes.data
    if (target.family_id !== auth.family._id) {
      return lib.fail(403, '无权操作该成员')
    }
    if (target.role === 'owner') {
      return lib.fail(400, '不能移除家庭管理员')
    }

    await db.collection('family_members').doc(memberId).remove()
    return lib.ok({ removed: true })
  } catch (err) {
    console.error('[familyRemoveMember] 移除失败:', err)
    return lib.fail(-1, err.message || '移除成员失败')
  }
}
