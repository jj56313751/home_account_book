import { useState, useEffect, useCallback } from 'react'
import { View, Text, Button } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { fetchItems, fetchTransactions, removeItem, updateItem } from '@/services/itemService'
import type { Item, Transaction } from '@/models/item'
import './index.scss'

export default function Detail() {
  const itemId = Taro.getCurrentInstance().router?.params?.id || ''
  const [item, setItem] = useState<Item | null>(null)
  const [txs, setTxs] = useState<Transaction[]>([])
  const [loading, setLoading] = useState(true)
  const [actioning, setActioning] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const [itemsRes, txRes] = await Promise.all([
      fetchItems({ pageSize: 100 }),
      fetchTransactions({ itemId, limit: 20 })
    ])
    if (itemsRes.code === 0 && itemsRes.data) {
      const found = itemsRes.data.items.find(i => i._id === itemId)
      setItem(found || null)
    }
    if (txRes.code === 0 && txRes.data) setTxs(txRes.data.transactions)
    setLoading(false)
  }, [itemId])

  useEffect(() => { load() }, [load])
  useDidShow(() => { load() })

  const handleDiscard = async () => {
    if (!item) return
    const res = await Taro.showModal({
      title: '确认丢弃',
      content: `确定丢弃 "${item.name}" 吗？`,
      confirmText: '丢弃',
      confirmColor: '#e74c3c'
    })
    if (!res.confirm) return

    setActioning(true)
    const delRes = await removeItem({ itemId })
    setActioning(false)
    if (delRes.code === 0) {
      Taro.showToast({ title: '已丢弃', icon: 'success' })
      setTimeout(() => Taro.navigateBack(), 600)
    } else {
      Taro.showToast({ title: delRes.message || '操作失败', icon: 'none' })
    }
  }

  if (loading) return <View className='detail'><View className='empty'>加载中...</View></View>
  if (!item) return <View className='detail'><View className='empty'>物品不存在</View></View>

  const expireDays = item.expireAt
    ? Math.ceil((new Date(item.expireAt).getTime() - Date.now()) / 86400000)
    : null
  const expireLabel = expireDays === null
    ? '无保质期'
    : expireDays < 0 ? `已过期 ${-expireDays} 天` : expireDays === 0 ? '今天到期' : `${expireDays} 天后到期`

  return (
    <View className='detail'>
      <View className='card'>
        <Text className='name'>{item.name}</Text>
        <Text className='category'>{item.category}</Text>

        <View className='kv'><Text className='k'>数量</Text><Text className='v'>{item.quantity} {item.unit}</Text></View>
        <View className='kv'><Text className='k'>位置</Text><Text className='v'>{item.locationPath?.join(' > ')}</Text></View>
        <View className='kv'><Text className='k'>条码</Text><Text className='v'>{item.barcode || '-'}</Text></View>
        <View className='kv'><Text className='k'>保质期</Text><Text className='v'>{expireLabel}</Text></View>
        <View className='kv'><Text className='k'>过期日</Text><Text className='v'>{item.expireAt?.slice(0, 10) || '-'}</Text></View>
        <View className='kv'><Text className='k'>入库日</Text><Text className='v'>{item.createdAt?.slice(0, 10)}</Text></View>
        <View className='kv'><Text className='k'>状态</Text><Text className='v'>{item.status === 'active' ? '🟢 在用' : '🔴 已丢弃'}</Text></View>
      </View>

      <View className='card'>
        <Text style={{ fontSize: 30, fontWeight: 600 }}>📜 历史流水</Text>
        {txs.length === 0 ? (
          <View style={{ color: '#aaa', fontSize: 26, marginTop: 20 }}>暂无记录</View>
        ) : txs.map(tx => (
          <View className='tx-row' key={tx._id}>
            <Text className={`tx-type ${tx.type}`}>
              {tx.type === 'add' ? '➕ 入库' : tx.type === 'discard' ? '🗑️ 丢弃' : '✏️ 调整'}
            </Text>
            <Text className='tx-main'>{tx.reason || (tx.type === 'adjust' ? '调整' : '-')}</Text>
            <Text className='tx-time'>{tx.createdAt?.slice(5, 16)}</Text>
          </View>
        ))}
      </View>

      {item.status === 'active' && (
        <View className='actions'>
          <Button className='btn discard' loading={actioning} onClick={handleDiscard}>🗑️ 丢弃</Button>
        </View>
      )}
    </View>
  )
}
