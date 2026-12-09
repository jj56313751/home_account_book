// cloudfunctions/familyCreate/index.js
// 创建家庭：创建者成为 owner，并生成初始邀请码

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const lib = require('./lib')

exports.main = async (event) => {
  const auth = await lib.getAuthContext(db, cloud)
  if (auth.error) return auth.error

  // 一个用户同一时间只属于一个家庭
  if (auth.membership) {
    return lib.fail(409, '你已加入家庭，如需加入新家庭，请先退出当前家庭')
  }

  const name = String((event && event.name) || '').trim()
  if (!name) {
    return lib.fail(400, '请填写家庭名称')
  }

  const now = new Date()
  const nowIso = now.toISOString()
  const expireAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString()

  try {
    const inviteCode = await lib.createUniqueInviteCode(db)

    const familyData = {
      name,
      owner_id: auth.user._id,
      invite_code: inviteCode,
      invite_expires_at: expireAt,
      created_at: nowIso,
      updated_at: nowIso
    }
    const familyRes = await db.collection('families').add({ data: familyData })

    await db.collection('family_members').add({
      data: {
        family_id: familyRes._id,
        user_id: auth.user._id,
        role: 'owner',
        joined_at: nowIso
      }
    })

    return lib.ok({
      family: Object.assign({}, familyData, { _id: familyRes._id }),
      role: 'owner'
    })
  } catch (err) {
    console.error('[familyCreate] 创建家庭失败:', err)
    return lib.fail(-1, err.message || '创建家庭失败')
  }
}
