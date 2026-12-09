// cloudfunctions/familyJoin/index.js
// 通过邀请码加入家庭

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const lib = require('./lib')

exports.main = async (event) => {
  const auth = await lib.getAuthContext(db, cloud)
  if (auth.error) return auth.error

  if (auth.membership) {
    return lib.fail(409, '你已加入家庭，如需加入新家庭，请先退出当前家庭')
  }

  const inviteCode = String((event && event.inviteCode) || '').trim().toUpperCase()
  if (!inviteCode) {
    return lib.fail(400, '请输入邀请码')
  }

  try {
    const famRes = await db.collection('families').where({ invite_code: inviteCode }).limit(1).get()
    if (!famRes.data.length) {
      return lib.fail(400, '邀请码无效或已过期，请联系管理员')
    }

    const family = famRes.data[0]
    if (family.invite_expires_at && new Date(family.invite_expires_at).getTime() < Date.now()) {
      return lib.fail(400, '邀请码无效或已过期，请联系管理员')
    }

    const now = new Date().toISOString()
    await db.collection('family_members').add({
      data: {
        family_id: family._id,
        user_id: auth.user._id,
        role: 'member',
        joined_at: now
      }
    })

    return lib.ok({ family, role: 'member' })
  } catch (err) {
    console.error('[familyJoin] 加入家庭失败:', err)
    return lib.fail(-1, err.message || '加入家庭失败')
  }
}
