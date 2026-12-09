// cloudfunctions/discardItem/index.js
// 丢弃物品：更新 items.status + 写 transactions(discard)

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command
const lib = require('./lib')

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const now = new Date()
  const { itemId, quantity, reason } = event || {}

  // 登录态 + 家庭归属校验
  const auth = await lib.requireFamily(db, cloud)
  if (auth.error) return auth.error
  const familyId = auth.family._id
  const userId = auth.user._id

  if (!itemId) {
    return { code: 400, message: '缺少 itemId' }
  }

  try {
    // 查物品
    const itemRes = await db.collection('items').doc(itemId).get().catch(() => null)
    if (!itemRes || !itemRes.data) {
      return { code: 404, message: '物品不存在' }
    }

    const item = itemRes.data
    // 跨家庭越权校验
    if (item.family_id !== familyId) {
      return { code: 404, message: '物品不存在' }
    }
    if (item.status === 'discarded') {
      return { code: 400, message: '物品已被丢弃' }
    }

    // 丢弃数量（默认全部）
    const discardQty = quantity ? Math.min(Number(quantity), item.quantity) : item.quantity
    const isFullDiscard = !quantity || quantity >= item.quantity

    // 更新 items
    let updateData = {}
    if (isFullDiscard) {
      updateData = {
        status: 'discarded',
        quantity: 0,
        updatedAt: now.toISOString()
      }
    } else {
      updateData = {
        quantity: _.inc(-discardQty),
        updatedAt: now.toISOString()
      }
    }
    await db.collection('items').doc(itemId).update({ data: updateData })

    // 写流水
    const txData = {
      type: 'discard',
      itemId,
      itemSnapshot: { ...item },
      quantity: discardQty,
      reason: reason || '',
      family_id: familyId,
      operatorOpenid: OPENID,
      operator_user_id: userId,
      createdAt: now.toISOString()
    }
    await db.collection('transactions').add({ data: txData })

    return {
      code: 0,
      message: 'ok',
      data: { item: { ...item, ...updateData, _id: itemId }, transaction: txData }
    }
  } catch (err) {
    console.error('discardItem failed:', err)
    return { code: -1, message: err.message || 'discardItem failed' }
  }
}
