// cloudfunctions/familyInvite/index.js
// 生成 / 刷新家庭邀请码（仅 owner）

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

  const expireDays = Number((event && event.expireDays) || 7)
  const days = expireDays > 0 ? expireDays : 7
  const now = new Date()
  const nowIso = now.toISOString()
  const expireAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString()

  try {
    // 刷新会覆盖旧邀请码，旧码立即失效
    const inviteCode = await lib.createUniqueInviteCode(db)
    await db.collection('families').doc(auth.family._id).update({
      data: {
        invite_code: inviteCode,
        invite_expires_at: expireAt,
        updated_at: nowIso
      }
    })

    return lib.ok({ invite_code: inviteCode, invite_expires_at: expireAt })
  } catch (err) {
    console.error('[familyInvite] 生成邀请码失败:', err)
    return lib.fail(-1, err.message || '生成邀请码失败')
  }
}
