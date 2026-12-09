import { useState } from 'react'
import { View, Text, Button, Input } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { scanBarcode } from '@/services/aiService'
import { createItem } from '@/services/itemService'
import { fetchMeta } from '@/services/metaService'
import type { Location, Category } from '@/models/item'
import './index.scss'

export default function Scan() {
  const [scanning, setScanning] = useState(false)
  const [barcode, setBarcode] = useState('')
  const [lookupResult, setLookupResult] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  const [name, setName] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [unit, setUnit] = useState('个')
  const [locationIdx, setLocationIdx] = useState(0)
  const [shelfLifeDays, setShelfLifeDays] = useState('')

  const [locations, setLocations] = useState<Location[]>([])
  const [categories, setCategories] = useState<Category[]>([])

  useDidShow(async () => {
    const res = await fetchMeta()
    if (res.code === 0 && res.data) {
      setLocations(res.data.locations)
      setCategories(res.data.categories)
    }
  })

  const doScan = () => {
    setScanning(true)
    Taro.scanCode({
      onlyFromCamera: false,
      scanType: ['barCode', 'qrCode'],
      success: async (res) => {
        setBarcode(res.result)
        await doLookup(res.result)
      },
      fail: () => { setScanning(false) },
      complete: () => setScanning(false)
    })
  }

  const doLookup = async (code: string) => {
    setLoading(true)
    const res = await scanBarcode(code)
    setLoading(false)
    if (res.code === 0 && res.data?.found && res.data) {
      setLookupResult(res.data)
      setName(res.data.name || '')
      if (res.data.defaultShelfLifeDays) setShelfLifeDays(String(res.data.defaultShelfLifeDays))
      const cat = categories.find(c => c.name === res.data?.category)
      if (!cat && res.data.category) {
        setCategories(prev => [...prev, { _id: 'tmp', name: (res.data?.category ?? '') as string, defaultShelfLifeDays: 30 }])
      }
      Taro.showToast({ title: '识别成功', icon: 'success' })
    } else {
      setLookupResult({ found: false })
      Taro.showToast({ title: '未识别，手动输入', icon: 'none' })
    }
  }

  const doSave = async () => {
    if (!name) return Taro.showToast({ title: '请填写物品名称', icon: 'none' })
    setSaving(true)
    const locationPath = locations[locationIdx]?.path || ['家里']
    const res = await createItem({
      name,
      barcode,
      quantity: Number(quantity),
      unit,
      locationPath,
      shelfLifeDays: shelfLifeDays ? Number(shelfLifeDays) : undefined
    })
    setSaving(false)
    if (res.code === 0) {
      Taro.showToast({ title: '入库成功', icon: 'success' })
      setTimeout(() => Taro.navigateBack(), 600)
    } else {
      Taro.showToast({ title: res.message || '入库失败', icon: 'none' })
    }
  }

  return (
    <View className='scan'>
      <View className='btn-scan' onClick={doScan}>
        <Text className='icon'>📷</Text>
        <Text className='text'>点击扫码</Text>
      </View>

      <View className='manual-input'>
        <Text className='label'>或手动输入条码</Text>
        <Input
          className='input'
          value={barcode}
          placeholder='输入条码后点"查询"'
          onInput={e => setBarcode(e.detail.value)}
        />
        <Button
          style={{ marginTop: 16, height: 72, lineHeight: '72px', background: '#667eea', color: '#fff', borderRadius: 36 }}
          loading={loading}
          disabled={!barcode}
          onClick={() => doLookup(barcode)}
        >查询</Button>
      </View>

      {lookupResult && (
        <View className='result-card'>
          <Text className='item-name'>{lookupResult.found ? lookupResult.name : '未识别物品'}</Text>
          <Text className='item-meta'>
            {lookupResult.category ? `品类：${lookupResult.category}  ` : ''}
            {lookupResult.defaultShelfLifeDays ? `默认保质期：${lookupResult.defaultShelfLifeDays} 天` : ''}
          </Text>

          <View className='form-row'>
            <View className='field'>
              <Text className='label'>数量</Text>
              <Input className='input' type='number' value={quantity} onInput={e => setQuantity(e.detail.value)} />
            </View>
            <View className='field'>
              <Text className='label'>单位</Text>
              <Input className='input' value={unit} onInput={e => setUnit(e.detail.value)} />
            </View>
          </View>

          <View className='form-row'>
            <View className='field'>
              <Text className='label'>位置</Text>
              <Input
                className='input'
                value={locations[locationIdx]?.path.join(' > ') || '家里'}
                disabled
              />
            </View>
          </View>

          <View className='form-row'>
            <View className='field'>
              <Text className='label'>保质期（天）</Text>
              <Input className='input' type='number' value={shelfLifeDays} onInput={e => setShelfLifeDays(e.detail.value)} />
            </View>
          </View>

          <Button
            className='btn-confirm'
            loading={saving}
            onClick={doSave}
          >✅ 确认入库</Button>
        </View>
      )}

      {/* 位置选择快捷按钮 */}
      {locations.length > 0 && !lookupResult && (
        <View style={{ marginTop: 24 }}>
          <Text style={{ fontSize: 26, color: '#666', marginBottom: 12, display: 'block' }}>快速选择位置（点击卡片时会自动带过来）</Text>
          <View style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            {locations.map((loc, i) => (
              <View
                key={loc._id || i}
                style={{
                  padding: '10px 20px',
                  background: i === locationIdx ? '#667eea' : '#fff',
                  color: i === locationIdx ? '#fff' : '#333',
                  borderRadius: 20,
                  fontSize: 24,
                  boxShadow: '0 2px 6px rgba(0,0,0,0.04)'
                }}
                onClick={() => setLocationIdx(i)}
              >{loc.name}</View>
            ))}
          </View>
        </View>
      )}
    </View>
  )
}
