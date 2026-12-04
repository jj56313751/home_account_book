import { useState, useEffect, useCallback } from 'react'
import { View, Text } from '@tarojs/components'
import Taro, { useDidShow, usePullDownRefresh } from '@tarojs/taro'
import { fetchItems } from '@/services/itemService'
import type { Item } from '@/models/item'
import './index.scss'

type Filter = 'all' | 'expiring-soon' | 'expired'

export default function Ledger() {
  const [items, setItems] = useState<Item[]>([])
  const [filter, setFilter] = useState<Filter>('all')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    const res = await fetchItems({
      pageSize: 100,
      expireStatus: filter === 'all' ? undefined : filter
    })
    if (res.code === 0 && res.data) setItems(res.data.items)
    setLoading(false)
  }, [filter])

  useEffect(() => { load() }, [load])
  useDidShow(() => { load() })
  usePullDownRefresh(async () => { await load(); Taro.stopPullDownRefresh() })

  const getExpireStatus = (item: Item) => {
    if (!item.expireAt) return { label: '无保质期', cls: '' }
    const days = Math.ceil((new Date(item.expireAt).getTime() - Date.now()) / 86400000)
    if (days < 0) return { label: `已过期 ${-days} 天`, cls: 'danger' }
    if (days === 0) return { label: '今天到期', cls: 'danger' }
    if (days <= 3) return { label: `${days} 天后到期`, cls: 'warn' }
    return { label: `${days} 天后到期`, cls: 'ok' }
  }

  return (
    <View className='ledger'>
      <View className='filter-bar'>
        <View className={`filter-tag ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>全部</View>
        <View className={`filter-tag ${filter === 'expiring-soon' ? 'active' : ''}`} onClick={() => setFilter('expiring-soon')}>临期</View>
        <View className={`filter-tag ${filter === 'expired' ? 'active' : ''}`} onClick={() => setFilter('expired')}>已过期</View>
      </View>

      {loading ? (
        <View className='empty'>加载中...</View>
      ) : items.length === 0 ? (
        <View className='empty'>📦 空空如也，快去添加物品吧～</View>
      ) : (
        items.map(item => {
          const es = getExpireStatus(item)
          return (
            <View
              key={item._id}
              className='item-card'
              onClick={() => Taro.navigateTo({ url: `/pages/detail/index?id=${item._id}` })}
            >
              <View className='left'>
                <Text className='name'>{item.name}</Text>
                <Text className='meta'>{item.category}</Text>
                <Text className='location'>📍 {item.locationPath?.join(' > ')}</Text>
                <Text className={`expire ${es.cls}`}>{es.label}</Text>
              </View>
              <View className='right'>
                <Text className='qty'>{item.quantity}</Text>
                <Text className='unit'>{item.unit}</Text>
              </View>
            </View>
          )
        })
      )}
    </View>
  )
}
