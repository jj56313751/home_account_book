import { useState, useCallback } from 'react'
import { View, Text, Image, Button } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { fetchItems } from '@/services/itemService'
import { fetchAiConfig } from '@/services/familyService'
import { guardAuth } from '@/utils/auth'
import type { Item } from '@/models/item'
import './index.scss'

export default function Index() {
  const [loading, setLoading] = useState(true)
  const [items, setItems] = useState<Item[]>([])
  const [expiring, setExpiring] = useState<Item[]>([])
  const [expired, setExpired] = useState<Item[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [familyName, setFamilyName] = useState('')
  const [aiConfigured, setAiConfigured] = useState(false)

  const loadData = useCallback(async () => {
    // 未登录 / 未加入家庭时跳转对应页面
    const session = guardAuth({ requireFamily: true })
    if (!session) return
    setFamilyName(session.family?.name || '')

    setLoading(true)
    const [activeRes, expireSoonRes, expiredRes, aiRes] = await Promise.all([
      fetchItems({ pageSize: 100 }),
      fetchItems({ expireStatus: 'expiring-soon', pageSize: 20 }),
      fetchItems({ expireStatus: 'expired', pageSize: 20 }),
      fetchAiConfig()
    ])
    if (activeRes.code === 0 && activeRes.data) {
      setItems(activeRes.data.items)
      setTotalCount(activeRes.data.total)
    }
    if (expireSoonRes.code === 0 && expireSoonRes.data) setExpiring(expireSoonRes.data.items)
    if (expiredRes.code === 0 && expiredRes.data) setExpired(expiredRes.data.items)
    if (aiRes.code === 0 && aiRes.data) setAiConfigured(!!aiRes.data.configured)
    setLoading(false)
  }, [])

  useDidShow(() => { loadData() })

  const today = new Date()
  const greeting = today.getHours() < 12 ? '早上好' : today.getHours() < 18 ? '下午好' : '晚上好'

  const goTo = (url: string) => Taro.navigateTo({ url })
  const goLedger = () => Taro.switchTab?.({ url: '/pages/ledger/index' }) || goTo('/pages/ledger/index')

  // 拍照 / 语音依赖家庭 AI 配置，未配置时提示管理员
  const requireAi = (url: string) => {
    if (!aiConfigured) {
      Taro.showModal({
        title: '请先配置大模型',
        content: '请家庭管理员先配置大模型 API Key',
        showCancel: false
      })
      return
    }
    goTo(url)
  }

  return (
    <View className='home'>
      {/* Hero */}
      <View className='hero'>
        <View className='hero-top' onClick={() => goTo('/pages/familySettings/index')}>
          <Text className='family-name'>{familyName || '我的家庭'}</Text>
          <Text className='settings-link'>家庭设置 →</Text>
        </View>
        <Text className='greeting'>{greeting} 👋</Text>
        <Text className='title'>家里还有 {totalCount} 件物品</Text>
      </View>

      {/* 三个快捷按钮 */}
      <View className='quick-actions'>
        <View className='action-card scan' onClick={() => goTo('/pages/scan/index')}>
          <Text className='icon'>📷</Text>
          <Text className='label'>扫码</Text>
        </View>
        <View className='action-card photo' onClick={() => requireAi('/pages/photo/index')}>
          <Text className='icon'>🖼️</Text>
          <Text className='label'>拍照</Text>
        </View>
        <View className='action-card voice' onClick={() => requireAi('/pages/voice/index')}>
          <Text className='icon'>🎙️</Text>
          <Text className='label'>语音</Text>
        </View>
      </View>

      {/* 临期提醒 */}
      <View className='section'>
        <View className='section-header'>
          <Text className='title'>⚠️ 临期提醒</Text>
          <Text className='more' onClick={() => goTo('/pages/reminders/index')}>全部 →</Text>
        </View>
        {loading ? (
          <View className='empty'>加载中...</View>
        ) : expiring.length > 0 ? (
          <View className='reminder-banner' onClick={() => goTo('/pages/reminders/index')}>
            <Text className='emoji'>⏰</Text>
            <View className='content'>
              <Text className='main'>{expiring[0].name} 即将到期</Text>
              <Text className='sub'>{expiring.length + (expired.length > 0 ? ` + ${expired.length} 已过期` : '')} 件需要处理</Text>
            </View>
          </View>
        ) : expired.length > 0 ? (
          <View className='reminder-banner' onClick={() => goTo('/pages/reminders/index')}>
            <Text className='emoji'>❌</Text>
            <View className='content'>
              <Text className='main'>{expired.length} 件已过期</Text>
              <Text className='sub'>点击查看详情</Text>
            </View>
          </View>
        ) : (
          <View className='empty'>🎉 一切安好，没有临期物品</View>
        )}
      </View>

      {/* 最近物品（可点击进入台账） */}
      <View className='section'>
        <View className='section-header'>
          <Text className='title'>📦 最近入库</Text>
          <Text className='more' onClick={goLedger}>台账 →</Text>
        </View>
        {loading ? (
          <View className='empty'>加载中...</View>
        ) : items.length === 0 ? (
          <View className='empty'>还没有物品，扫码或语音快速添加吧～</View>
        ) : (
          <View style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {items.slice(0, 5).map(item => (
              <ItemRow key={item._id} item={item} onClick={() => goTo(`/pages/detail/index?id=${item._id}`)} />
            ))}
          </View>
        )}
      </View>

      <View className='spacer' />
    </View>
  )
}

function ItemRow({ item, onClick }: { item: Item; onClick: () => void }) {
  const expireDays = item.expireAt
    ? Math.ceil((new Date(item.expireAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    : null
  const expireLabel = expireDays === null
    ? '无保质期'
    : expireDays < 0
      ? `已过期 ${-expireDays} 天`
      : expireDays === 0 ? '今天到期' : `${expireDays} 天后到期`
  const expireColor = expireDays !== null && expireDays < 3 ? '#e74c3c' : '#999'

  return (
    <View
      style={{
        background: '#fff', borderRadius: 14, padding: '16px 20px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
      }}
      onClick={onClick}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 28, fontWeight: 500 }}>{item.name}</Text>
        <Text style={{ fontSize: 22, color: '#aaa', marginLeft: 12 }}>{item.quantity} {item.unit}</Text>
        <View style={{ fontSize: 22, color: '#888', marginTop: 4 }}>
          📍 {item.locationPath?.join(' > ') || '未指定位置'}
        </View>
      </View>
      <Text style={{ fontSize: 22, color: expireColor }}>{expireLabel}</Text>
    </View>
  )
}
