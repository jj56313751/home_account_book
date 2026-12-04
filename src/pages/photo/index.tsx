import { useState } from 'react'
import { View, Text, Image, Button, Input } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { createItem } from '@/services/itemService'
import './index.scss'

export default function Photo() {
  const [imagePath, setImagePath] = useState('')
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)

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
    } catch (err: any) {
      Taro.showToast({ title: '上传失败（可跳过）', icon: 'none' })
      console.error(err)
    }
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
