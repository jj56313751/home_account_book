import { useState, useEffect, useCallback } from 'react'
import { View, Text, Button } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { fetchItems } from '@/services/itemService'
import { requestSubscribe } from '@/services/reminderService'
import type { Item } from '@/models/item'
import './index.scss'

const EXPIRE_TEMPLATE_ID = 'PLACEHOLDER_TEMPLATE_ID' // TODO: 替换为真实订阅消息模板 ID

// 距离过期的天数（向上取整，负数表示已过期）
function getExpireDays(expireAt?: string) {
  if (!expireAt) return 0
  return Math.ceil((new Date(expireAt).getTime() - Date.now()) / 86400000)
}

// 按本地时区格式化日期，避免直接截取 ISO 字符串导致东八区日期偏移
function formatDate(expireAt?: string) {
  if (!expireAt) return '-'
  const d = new Date(expireAt)
  if (Number.isNaN(d.getTime())) return expireAt.slice(0, 10)
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

export default function Reminders() {
  const [items, setItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    // 按物品维度查询临期（3 天内）和已过期，避免同一条入库记录在 reminders 里对应两条记录
    const [soonRes, expiredRes] = await Promise.all([
      fetchItems({ expireStatus: 'expiring-soon', pageSize: 50 }),
      fetchItems({ expireStatus: 'expired', pageSize: 50 })
    ])
    const soon = soonRes.code === 0 && soonRes.data ? soonRes.data.items : []
    const expired = expiredRes.code === 0 && expiredRes.data ? expiredRes.data.items : []

    // 按物品 _id 去重，保证一个物品只展示一行
    const unique = Array.from(
      new Map([...soon, ...expired].map(i => [i._id as string, i] as [string, Item])).values()
    )
    unique.sort((a, b) => {
      const da = getExpireDays(a.expireAt)
      const db = getExpireDays(b.expireAt)
      const aExpired = da < 0
      const bExpired = db < 0
      // 已过期的排在前面
      if (aExpired !== bExpired) return aExpired ? -1 : 1
      // 已过期：最近过期的优先；临期：越快到期越靠前
      return aExpired ? db - da : da - db
    })
    setItems(unique)
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])
  useDidShow(() => { load() })

  const handleSubscribe = async () => {
    if (EXPIRE_TEMPLATE_ID === 'PLACEHOLDER_TEMPLATE_ID') {
      Taro.showToast({ title: '请先配置订阅消息模板', icon: 'none' })
      return
    }
    try {
      await requestSubscribe([EXPIRE_TEMPLATE_ID])
      Taro.showToast({ title: '订阅成功', icon: 'success' })
    } catch {
      Taro.showToast({ title: '未授权', icon: 'none' })
    }
  }

  // 依据真实到期日计算徽标状态
  const getBadge = (item: Item) => {
    const days = getExpireDays(item.expireAt)
    if (days < 0) return { cls: 'expired', text: '已过期' }
    if (days === 0) return { cls: 'soon', text: '今天到期' }
    return { cls: 'soon', text: `${days} 天后到期` }
  }

  return (
    <View className='reminders'>
      <Button className='notify-btn' onClick={handleSubscribe}>开启过期提醒推送</Button>

      {loading ? (
        <View className='empty'>加载中...</View>
      ) : items.length === 0 ? (
        <View className='empty'>暂无提醒</View>
      ) : items.map(item => {
        const badge = getBadge(item)
        return (
          <View
            key={item._id}
            className='reminder-card'
            onClick={() => item._id && Taro.navigateTo({ url: `/pages/detail/index?id=${item._id}` })}
          >
            <View className='left'>
              <Text className='name'>{item.name}</Text>
              <Text className='meta'>{formatDate(item.expireAt)} 到期</Text>
            </View>
            <Text className={`badge ${badge.cls}`}>{badge.text}</Text>
          </View>
        )
      })}
    </View>
  )
}
