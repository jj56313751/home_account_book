// cloudfunctions/getUserInfo/index.js
// 获取微信用户 OpenID 示例云函数
// 部署前请先在微信云开发控制台创建环境，并在开发者工具中上传此云函数

const cloud = require('wx-server-sdk')

// 云函数入口函数
exports.main = async (event, context) => {
  // cloud.callFunction 会自动将调用方的身份信息注入到 event.userInfo
  const { OPENID, APPID, UNIONID, ENV } = cloud.getWXContext()

  // 统一响应格式
  const response = {
    code: 0,
    message: 'success',
    data: {
      openid: OPENID,
      appid: APPID,
      unionid: UNIONID || undefined,
      env: ENV
    }
  }

  // 如果请求中指定了 includeUserInfo，可从云数据库查询更多用户信息
  // 这里只做基础返回，实际业务中可扩展
  console.log('[getUserInfo] 云函数被调用', { OPENID, APPID, ENV })

  return response
}
