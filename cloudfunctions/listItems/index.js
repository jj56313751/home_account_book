// cloudfunctions/listItems/index.js
// 查询台账：支持关键词/位置前缀/品类/过期状态过滤 + 分页

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command
const lib = require('./lib')

const PAGE_SIZE_MAX = 100

exports.main = async (event, context) => {
  const filter = event || {}
  const pageSize = Math.min(filter.pageSize || 20, PAGE_SIZE_MAX)
  const pageNum = filter.pageNum || 1
  const skip = (pageNum - 1) * pageSize

  // 登录态 + 家庭归属校验，强制按家庭隔离
  const auth = await lib.requireFamily(db, cloud)
  if (auth.error) return auth.error

  try {
    const where = {
      family_id: auth.family._id,
      status: _.neq('discarded')
    }

    // 关键词
    if (filter.keyword) {
      where.name = db.RegExp({
        regexp: filter.keyword,
        options: 'i'
      })
    }

    // 品类
    if (filter.category) {
      where.category = filter.category
    }

    // 位置前缀
    if (filter.locationPathPrefix && filter.locationPathPrefix.length > 0) {
      // locationPath 以传入数组为前缀
      where.locationPath = _.all(filter.locationPathPrefix)
    }

    // 过期状态
    const now = new Date()
    if (filter.expireStatus === 'active') {
      where.expireAt = _.or(_.exists(false), _.gt(now.toISOString()))
    } else if (filter.expireStatus === 'expiring-soon') {
      const soon = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000)
      where.expireAt = _.and(_.gte(now.toISOString()), _.lte(soon.toISOString()))
    } else if (filter.expireStatus === 'expired') {
      where.expireAt = _.lt(now.toISOString())
    }

    // 时间范围
    if (filter.createdWithinDays) {
      const start = new Date()
      start.setDate(start.getDate() - filter.createdWithinDays)
      where.createdAt = _.gte(start.toISOString())
    }

    // count
    const countRes = await db.collection('items').where(where).count()
    const total = countRes.total

    // 分页查询
    const items = await db.collection('items')
      .where(where)
      .orderBy('createdAt', 'desc')
      .skip(skip)
      .limit(pageSize)
      .get()

    return {
      code: 0,
      message: 'ok',
      data: {
        items: items.data,
        total,
        pageSize,
        pageNum
      }
    }
  } catch (err) {
    console.error('listItems failed:', err)
    return { code: -1, message: err.message || 'listItems failed' }
  }
}
