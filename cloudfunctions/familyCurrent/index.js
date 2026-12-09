// cloudfunctions/familyCurrent/index.js
// 获取当前登录用户与家庭信息

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const lib = require('./lib')

exports.main = async () => {
  const auth = await lib.getAuthContext(db, cloud)
  if (auth.error) return auth.error

  return lib.ok({
    user: auth.user,
    family: auth.family,
    role: auth.role
  })
}
