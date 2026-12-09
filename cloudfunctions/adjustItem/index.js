// cloudfunctions/adjustItem/index.js
// 调整：数量 / 位置 / 保质期 / 名称

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command
const lib = require('./lib')

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const now = new Date()
  const { itemId, quantity, unit, locationPath, expireAt, name, reason } = event || {}

  // 登录态 + 家庭归属校验
  const auth = await lib.requireFamily(db, cloud)
  if (auth.error) return auth.error
  const familyId = auth.family._id
  const userId = auth.user._id

  if (!itemId) {
    return { code: 400, message: '缺少 itemId' }
  }

  try {
    const itemRes = await db.collection('items').doc(itemId).get().catch(() => null)
    if (!itemRes || !itemRes.data) {
      return { code: 404, message: '物品不存在' }
    }

    const item = itemRes.data
    // 跨家庭越权校验
    if (item.family_id !== familyId) {
      return { code: 404, message: '物品不存在' }
    }
    const updateData = { updatedAt: now.toISOString() }
    const snapshot = { ...item }
    let changed = false

    if (quantity !== undefined) {
      updateData.quantity = Number(quantity)
      changed = true
    }
    if (unit) {
      updateData.unit = unit
      changed = true
    }
    if (locationPath && Array.isArray(locationPath)) {
      updateData.locationPath = locationPath
      changed = true
    }
    if (expireAt !== undefined) {
      updateData.expireAt = expireAt || ''
      changed = true
    }
    if (name) {
      updateData.name = name
      changed = true
    }

    await db.collection('items').doc(itemId).update({ data: updateData })

    // 写流水（仅当有变更时）
    let transaction = null
    if (changed) {
      const txData = {
        type: 'adjust',
        itemId,
        itemSnapshot: snapshot,
        reason: reason || Object.keys(updateData).join(','),
        family_id: familyId,
        operatorOpenid: OPENID,
        operator_user_id: userId,
        createdAt: now.toISOString()
      }
      await db.collection('transactions').add({ data: txData })
      transaction = txData
    }

    return {
      code: 0,
      message: 'ok',
      data: { item: { ...item, ...updateData, _id: itemId }, transaction }
    }
  } catch (err) {
    console.error('adjustItem failed:', err)
    return { code: -1, message: err.message || 'adjustItem failed' }
  }
}
