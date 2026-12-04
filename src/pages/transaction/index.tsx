import { useState, useEffect, useCallback } from 'react'
import { View, Text } from '@tarojs/components'
import { fetchTransactions } from '@/services/itemService'
import type { Transaction } from '@/models/item'
import './index.scss'

export default function TransactionPage() {
  const [txs, setTxs] = useState<Transaction[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    const res = await fetchTransactions({ limit: 100 })
    if (res.code === 0 && res.data) setTxs(res.data.transactions)
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const getBadgeClass = (t: Transaction['type']) => t || 'adjust'
  const getBadgeText = (t: Transaction['type']) =>
    t === 'add' ? '➕ 入库' : t === 'discard' ? '🗑️ 丢弃' : '✏️ 调整'

  return (
    <View className='tx'>
      {loading ? (
        <View className='empty'>加载中...</View>
      ) : txs.length === 0 ? (
        <View className='empty'>暂无流水记录</View>
      ) : txs.map(t => (
        <View className='tx-card' key={t._id}>
          <View className='left'>
            <Text className={`type-badge ${getBadgeClass(t.type)}`}>{getBadgeText(t.type)}</Text>
            <Text className='item-name'>{t.itemSnapshot?.name || '-'}</Text>
            {t.reason && <Text className='reason'>{t.reason}</Text>}
          </View>
          <Text className='time'>{t.createdAt?.slice(5, 16)}</Text>
        </View>
      ))}
    </View>
  )
}
