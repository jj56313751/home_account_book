// cloudfunctions/sendReminder/index.js
// 定时触发器：扫描临期/过期物品 → 发送订阅消息 → 更新 reminders 状态
// 触发规则建议：每天 09:00 cron: 0 0 9 * * * *

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event) => {
  const { dryRun } = event || {}
  const now = new Date()

  let scanned = 0
  let sent = 0
  let failed = 0

  try {
    // 拉取待发送且已到时间的提醒
    const pendingRes = await db.collection('reminders')
      .where({
        status: 'pending',
        notifyAt: _.lte(now.toISOString())
      })
      .limit(50)
      .get()

    scanned = pendingRes.data.length

    for (const r of pendingRes.data) {
      try {
        if (dryRun) {
          console.log('[dryRun] would send reminder:', r)
          sent++
          continue
        }

        // 按家庭维度通知所有成员；未迁移的历史提醒回退到物品创建者
        let openids = []
        if (r.family_id) {
          const members = await db.collection('family_members')
            .where({ family_id: r.family_id })
            .limit(100)
            .get()
          const userIds = members.data.map(m => m.user_id).filter(Boolean)
          if (userIds.length) {
            const users = await db.collection('users')
              .where({ _id: _.in(userIds) })
              .limit(100)
              .get()
            openids = users.data.map(u => u.openid).filter(Boolean)
          }
        } else if (r.itemId) {
          const item = await db.collection('items').doc(r.itemId).get().catch(() => null)
          if (item && item.data && item.data.ownerOpenid) {
            openids.push(item.data.ownerOpenid)
          }
        }

        for (const openid of openids) {
          await cloud.openapi.subscribeMessage.send({
            touser: openid,
            templateId: process.env.EXPIRE_TEMPLATE_ID || 'EXPIRE_TEMPLATE_ID_PLACEHOLDER',
            page: `pages/detail/index?id=${r.itemId}`,
            data: {
              thing1: { value: r.itemName || '物品' },
              date2: { value: (r.expireAt || r.notifyAt).slice(0, 10) },
              thing3: { value: r.type === 'expired' ? '已过期' : '即将临期' }
            }
          })
        }

        // 更新为已发送
        await db.collection('reminders').doc(r._id).update({
          data: { status: 'sent', sentAt: now.toISOString() }
        })
        sent++
      } catch (err) {
        console.error('send reminder failed for', r._id, err)
        failed++
      }
    }

    return { code: 0, message: 'ok', data: { scanned, sent, failed } }
  } catch (err) {
    console.error('sendReminder failed:', err)
    return { code: -1, message: err.message, data: { scanned, sent, failed } }
  }
}
