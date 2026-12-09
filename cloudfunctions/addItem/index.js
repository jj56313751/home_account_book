// cloudfunctions/addItem/index.js
// 入库：写 items + 写 transactions(add) + 自动生成临期提醒记录

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command
const lib = require('./lib')

exports.main = async (event, context) => {
  const now = new Date()
  const payload = event || {}

  // 登录态 + 家庭归属校验
  const auth = await lib.requireFamily(db, cloud)
  if (auth.error) return auth.error
  const { OPENID } = cloud.getWXContext()
  const familyId = auth.family._id
  const userId = auth.user._id

  // 必填校验
  if (!payload.name || !payload.quantity || !payload.unit || !payload.locationPath) {
    return { code: 400, message: '缺少必填字段: name / quantity / unit / locationPath' }
  }

  try {
    // 计算过期日期
    let expireAt = payload.expireAt
    if (!expireAt && payload.shelfLifeDays) {
      const d = new Date()
      d.setDate(d.getDate() + Number(payload.shelfLifeDays))
      expireAt = d.toISOString()
    }

    // 查品类获取默认保质期
    let defaultShelfLife = payload.shelfLifeDays
    if (!defaultShelfLife && payload.category) {
      const catRes = await db.collection('categories')
        .where({ name: payload.category })
        .limit(1)
        .get()
      if (catRes.data.length > 0) {
        defaultShelfLife = catRes.data[0].defaultShelfLifeDays
        // 如果还是没有 expireAt，用默认保质期算
        if (!expireAt) {
          const d = new Date()
          d.setDate(d.getDate() + defaultShelfLife)
          expireAt = d.toISOString()
        }
      }
    }

    // 1. 写 items
    const itemData = {
      name: payload.name,
      category: payload.category || '其他',
      barcode: payload.barcode || '',
      quantity: Number(payload.quantity),
      unit: payload.unit,
      locationPath: payload.locationPath,
      expireAt: expireAt || '',
      defaultShelfLife: defaultShelfLife || 0,
      image: payload.image || '',
      family_id: familyId,
      ownerOpenid: OPENID,
      operator_user_id: userId,
      status: 'active',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString()
    }

    const itemRes = await db.collection('items').add({ data: itemData })
    const itemId = itemRes._id

    // 2. 写 transactions(add)
    const txData = {
      type: 'add',
      itemId,
      itemSnapshot: { ...itemData },
      quantity: itemData.quantity,
      reason: payload.reason || '',
      family_id: familyId,
      operatorOpenid: OPENID,
      operator_user_id: userId,
      createdAt: now.toISOString()
    }
    await db.collection('transactions').add({ data: txData })

    // 3. 生成提醒记录（临期 3 天提醒 + 当天过期提醒）
    let reminder = null
    if (expireAt) {
      const expireDate = new Date(expireAt)
      const soonDate = new Date(expireDate.getTime() - 3 * 24 * 60 * 60 * 1000)

      if (soonDate > now) {
        // 临期提醒
        await db.collection('reminders').add({
          data: {
            itemId,
            itemName: itemData.name,
            itemImage: itemData.image,
            family_id: familyId,
            type: 'expire-soon',
            notifyAt: soonDate.toISOString(),
            expireAt,
            status: 'pending',
            createdAt: now.toISOString()
          }
        })
      }

      // 过期当天提醒
      await db.collection('reminders').add({
        data: {
          itemId,
          itemName: itemData.name,
          itemImage: itemData.image,
          family_id: familyId,
          type: 'expired',
          notifyAt: expireAt,
          expireAt,
          status: 'pending',
          createdAt: now.toISOString()
        }
      })
      reminder = { itemId, notifyAt: soonDate.toISOString() }
    }

    return {
      code: 0,
      message: 'ok',
      data: { item: { ...itemData, _id: itemId }, transaction: txData, reminder }
    }
  } catch (err) {
    console.error('addItem failed:', err)
    return { code: -1, message: err.message || 'addItem failed' }
  }
}
