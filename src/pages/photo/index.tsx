import { useState } from 'react'
import { View, Text, Image, Button, Input } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { createItem } from '@/services/itemService'
import { recognizeImage } from '@/services/aiService'
import { guardAuth } from '@/utils/auth'
import './index.scss'

export default function Photo() {
  const [imagePath, setImagePath] = useState('')
  const [uploading, setUploading] = useState(false)
  const [recognizing, setRecognizing] = useState(false)
  const [saving, setSaving] = useState(false)

  useDidShow(() => { guardAuth({ requireFamily: true }) })

  const [name, setName] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [unit, setUnit] = useState('个')
  const [shelfLifeDays, setShelfLifeDays] = useState('')
  const [fileID, setFileID] = useState('')

  const doCapture = () => {
    Taro.chooseImage({
      count: 1,
      sourceType: ['camera', 'album'],
      success: (res) => {
        setImagePath(res.tempFilePaths[0])
        uploadImage(res.tempFilePaths[0])
      }
    })
  }

  const uploadImage = async (path: string) => {
    setUploading(true)
    try {
      const res = await Taro.cloud.uploadFile({
        cloudPath: `items/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`,
        filePath: path
      })
      setFileID(res.fileID)
      Taro.showToast({ title: '上传成功', icon: 'success' })

      // 调用家庭配置的大模型识别物品
      setRecognizing(true)
      const aiRes = await recognizeImage(res.fileID)
      if (aiRes.code === 0 && aiRes.data) {
        const item = aiRes.data.item
        if (item.name) setName(item.name)
        if (item.quantity) setQuantity(String(item.quantity))
        if (item.unit) setUnit(item.unit)
        if (item.shelfLifeDays) setShelfLifeDays(String(item.shelfLifeDays))
        Taro.showToast({ title: '识别成功', icon: 'success' })
      } else if (aiRes.code === 402) {
        Taro.showModal({
          title: '请先配置大模型',
          content: aiRes.message || '请家庭管理员先配置大模型 API Key',
          showCancel: false
        })
      } else {
        Taro.showToast({ title: aiRes.message || '识别失败，可手动填写', icon: 'none' })
      }
    } catch (err: any) {
      Taro.showToast({ title: '上传失败（可跳过）', icon: 'none' })
      console.error(err)
    }
    setRecognizing(false)
    setUploading(false)
  }

  const doSave = async () => {
    if (!name) return Taro.showToast({ title: '请填写物品名称', icon: 'none' })
    setSaving(true)
    const res = await createItem({
      name,
      quantity: Number(quantity),
      unit,
      locationPath: ['家里', '厨房'],
      shelfLifeDays: shelfLifeDays ? Number(shelfLifeDays) : undefined,
      image: fileID || undefined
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
    <View className='photo'>
      {imagePath ? (
        <>
          <Image className='preview-img' src={imagePath} mode='aspectFit' />
          {uploading && <Text style={{ textAlign: 'center', color: '#666', display: 'block', marginTop: 16 }}>图片上传中...</Text>}
          {recognizing && <Text style={{ textAlign: 'center', color: '#667eea', display: 'block', marginTop: 16 }}>AI 识别中...</Text>}
          <View className='form-card'>
            <View className='row'>
              <View className='field'>
                <Text className='label'>物品名称</Text>
                <Input className='input' value={name} placeholder='如：鸡蛋' onInput={e => setName(e.detail.value)} />
              </View>
            </View>
            <View className='row'>
              <View className='field'>
                <Text className='label'>数量</Text>
                <Input className='input' type='number' value={quantity} onInput={e => setQuantity(e.detail.value)} />
              </View>
              <View className='field'>
                <Text className='label'>单位</Text>
                <Input className='input' value={unit} onInput={e => setUnit(e.detail.value)} />
              </View>
            </View>
            <View className='row'>
              <View className='field'>
                <Text className='label'>保质期（天）</Text>
                <Input className='input' type='number' value={shelfLifeDays} onInput={e => setShelfLifeDays(e.detail.value)} />
              </View>
            </View>
            <Button className='btn-confirm' loading={saving} onClick={doSave}>✅ 确认入库</Button>
          </View>
        </>
      ) : (
        <View className='btn-take' onClick={doCapture}>
          <Text className='icon'>📸</Text>
          <Text className='text'>拍照或从相册选择</Text>
        </View>
      )}
    </View>
  )
}
