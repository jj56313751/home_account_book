import { useState, useEffect, useCallback } from 'react'
import { View, Text, Button } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { fetchReminders, requestSubscribe } from '@/services/reminderService'
import type { Reminder } from '@/models/item'
import './index.scss'

const EXPIRE_TEMPLATE_ID = 'PLACEHOLDER_TEMPLATE_ID' // TODO: 替换为真实订阅消息模板 ID

export default function Reminders() {
  const [reminders, setReminders] = useState<Reminder[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    const res = await fetchReminders()
    if (res.code === 0 && res.data) setReminders(res.data.reminders)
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

  const getBadgeClass = (r: Reminder) => {
    if (r.status === 'sent') return 'sent'
    if (r.type === 'expired') return 'expired'
    return 'soon'
  }
  const getBadgeText = (r: Reminder) => {
    if (r.status === 'sent') return '已发送'
    if (r.type === 'expired') return '已过期'
    return '即将到期'
  }

  return (
    <View className='reminders'>
      <Button className='notify-btn' onClick={handleSubscribe}>🔔 开启过期提醒推送</Button>

      {loading ? (
        <View className='empty'>加载中...</View>
      ) : reminders.length === 0 ? (
        <View className='empty'>🎉 暂无提醒</View>
      ) : reminders.map(r => (
        <View
          key={r._id}
          className='reminder-card'
          onClick={() => r.itemId && Taro.navigateTo({ url: `/pages/detail/index?id=${r.itemId}` })}
        >
          <View className='left'>
            <Text className='name'>{r.itemName}</Text>
            <Text className='meta'>{r.notifyAt?.slice(0, 10)} 到期</Text>
          </View>
          <Text className={`badge ${getBadgeClass(r)}`}>{getBadgeText(r)}</Text>
        </View>
      ))}
    </View>
  )
}
