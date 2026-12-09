// cloudfunctions/familyMigrate/index.js
// 一次性迁移历史数据：把当前管理员创建且没有 family_id 的物品/流水/提醒绑定到当前家庭

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command
const lib = require('./lib')

exports.main = async () => {
  const auth = await lib.requireFamily(db, cloud)
  if (auth.error) return auth.error

  if (auth.role !== 'owner') {
    return lib.fail(403, '仅家庭管理员可操作')
  }

  const familyId = auth.family._id
  const userId = auth.user._id
  const openid = auth.openid

  try {
    // 1. 物品：当前 openid 创建且未绑定家庭
    const itemWhere = { ownerOpenid: openid, family_id: _.exists(false) }
    const itemCount = await db.collection('items').where(itemWhere).count()
    if (itemCount.total > 0) {
      await db.collection('items').where(itemWhere).update({ data: { family_id: familyId } })
    }

    // 2. 流水：当前 openid 操作且未绑定家庭
    const txWhere = { operatorOpenid: openid, family_id: _.exists(false) }
    const txCount = await db.collection('transactions').where(txWhere).count()
    if (txCount.total > 0) {
      await db.collection('transactions').where(txWhere).update({
        data: { family_id: familyId, operator_user_id: userId }
      })
    }

    // 3. 提醒：按已迁移物品的 itemId 分批补 family_id
    const migratedItems = await db.collection('items')
      .where({ ownerOpenid: openid, family_id: familyId })
      .field({ _id: true })
      .limit(1000)
      .get()

    const itemIds = migratedItems.data.map(i => i._id)
    let reminderUpdated = 0
    for (let i = 0; i < itemIds.length; i += 100) {
      const chunk = itemIds.slice(i, i + 100)
      const res = await db.collection('reminders')
        .where({ itemId: _.in(chunk), family_id: _.exists(false) })
        .update({ data: { family_id: familyId } })
      reminderUpdated += (res.stats && res.stats.updated) || 0
    }

    return lib.ok({
      items: itemCount.total,
      transactions: txCount.total,
      reminders: reminderUpdated
    })
  } catch (err) {
    console.error('[familyMigrate] 迁移失败:', err)
    return lib.fail(-1, err.message || '迁移历史数据失败')
  }
}
