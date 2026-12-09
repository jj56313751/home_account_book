// cloudfunctions/authLogin/index.js
// 微信登录：以调用方 openid 为准，创建/更新 users 记录，并返回家庭信息

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const lib = require('./lib')

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) {
    return lib.fail(401, '登录失败：无法获取微信身份')
  }

  const { nickname, avatar } = event || {}
  const now = new Date().toISOString()

  try {
    const userRes = await db.collection('users').where({ openid: OPENID }).limit(1).get()
    let user

    if (userRes.data.length) {
      user = userRes.data[0]
      const updateData = { updated_at: now }
      if (nickname) updateData.nickname = nickname
      if (avatar) updateData.avatar = avatar
      await db.collection('users').doc(user._id).update({ data: updateData })
      user = Object.assign({}, user, updateData)
    } else {
      const userData = {
        openid: OPENID,
        nickname: nickname || '微信用户',
        avatar: avatar || '',
        created_at: now,
        updated_at: now
      }
      const addRes = await db.collection('users').add({ data: userData })
      user = Object.assign({}, userData, { _id: addRes._id })
    }

    // 查询用户所属家庭
    const memberRes = await db.collection('family_members').where({ user_id: user._id }).limit(1).get()
    let family = null
    let role = null
    if (memberRes.data.length) {
      const membership = memberRes.data[0]
      role = membership.role
      const famRes = await db.collection('families').doc(membership.family_id).get().catch(() => null)
      if (famRes && famRes.data) {
        family = Object.assign({}, famRes.data, { _id: membership.family_id })
      }
    }

    return lib.ok({ user, family, role })
  } catch (err) {
    console.error('[authLogin] 登录失败:', err)
    return lib.fail(-1, err.message || '登录失败')
  }
}
