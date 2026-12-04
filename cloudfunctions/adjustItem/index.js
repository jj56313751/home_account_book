// cloudfunctions/adjustItem/index.js
// 调整：数量 / 位置 / 保质期 / 名称

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const now = new Date()
  const { itemId, quantity, unit, locationPath, expireAt, name, reason } = event || {}

  if (!itemId) {
    return { code: 400, message: '缺少 itemId' }
  }

  try {
    const itemRes = await db.collection('items').doc(itemId).get().catch(() => null)
    if (!itemRes || !itemRes.data) {
      return { code: 404, message: '物品不存在' }
    }

    const item = itemRes.data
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
        operatorOpenid: OPENID,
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
