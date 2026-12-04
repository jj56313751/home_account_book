import { useState, useRef } from 'react'
import { View, Text, Button, Textarea } from '@tarojs/components'
import Taro, { useReady } from '@tarojs/taro'
import { parseVoiceText } from '@/services/aiService'
import { createItem, removeItem } from '@/services/itemService'
import './index.scss'

export default function Voice() {
  const [recording, setRecording] = useState(false)
  const [text, setText] = useState('')
  const [parsed, setParsed] = useState<any>(null)
  const [parsing, setParsing] = useState(false)
  const [saving, setSaving] = useState(false)
  const managerRef = useRef<any>(null)

  useReady(() => {
    managerRef.current = Taro.getRecorderManager()
    managerRef.current.onStop(async (res: any) => {
      setRecording(false)
      Taro.showToast({ title: '语音已结束，请粘贴文本', icon: 'none' })
      console.log('record file:', res?.tempFilePath)
    })
    managerRef.current.onError((err: any) => {
      console.error('record error', err)
      setRecording(false)
    })
  })

  const toggleRecord = () => {
    if (recording) {
      managerRef.current?.stop()
    } else {
      managerRef.current?.start({
        duration: 60000,
        sampleRate: 44100,
        numberOfChannels: 1,
        encodeBitRate: 192000,
        format: 'mp3'
      })
      setRecording(true)
    }
  }

  const doParse = async () => {
    if (!text.trim()) return Taro.showToast({ title: '请输入指令文本', icon: 'none' })
    setParsing(true)
    const res = await parseVoiceText(text.trim())
    setParsing(false)
    if (res.code === 0 && res.data) {
      setParsed(res.data)
      Taro.showToast({ title: '解析成功', icon: 'success' })
    } else {
      Taro.showToast({ title: res.message || '解析失败', icon: 'none' })
    }
  }

  const doConfirm = async () => {
    if (!parsed?.item) return
    setSaving(true)
    const locationPath = parsed.item.locationPath || ['家里']

    if (parsed.intent === 'add') {
      const res = await createItem({
        name: parsed.item.name,
        quantity: parsed.item.quantity || 1,
        unit: parsed.item.unit || '个',
        locationPath,
        shelfLifeDays: parsed.item.shelfLifeDays,
        reason: text
      })
      setSaving(false)
      if (res.code === 0) {
        Taro.showToast({ title: '✅ 入库成功', icon: 'success' })
        setTimeout(() => Taro.navigateBack(), 800)
      } else {
        Taro.showToast({ title: res.message || '入库失败', icon: 'none' })
      }
    } else if (parsed.intent === 'discard') {
      // discard 需要 itemId，语音没识别 itemId，MVP 阶段让用户自己去详情页丢弃
      setSaving(false)
      Taro.showToast({ title: '丢弃请在物品详情页操作', icon: 'none' })
    }
  }

  return (
    <View className='voice'>
      <Text className='tip'>
        {recording ? '录音中... 再次点击结束' : '点击按钮录音，或直接在下方输入指令'}
      </Text>

      <View className={`mic-btn ${recording ? 'recording' : ''}`} onClick={toggleRecord}>
        🎙️
      </View>

      <View className='text-input'>
        <Text className='label'>指令文本（示例：买了一盒鸡蛋放冰箱，保质期两周）</Text>
        <Textarea
          className='textarea'
          value={text}
          placeholder='直接输入指令文本测试解析'
          onInput={e => setText(e.detail.value)}
          autoHeight
        />
        <Button
          style={{ marginTop: 16, height: 72, background: '#667eea', color: '#fff', borderRadius: 36 }}
          loading={parsing}
          disabled={!text.trim()}
          onClick={doParse}
        >🔍 解析指令</Button>
      </View>

      {parsed && (
        <View className='preview'>
          <Text className={`intent-tag ${parsed.intent}`}>
            {parsed.intent === 'add' ? '➕ 入库' : '🗑️ 丢弃'}
          </Text>
          <View className='row'><Text className='k'>物品</Text><Text className='v'>{parsed.item?.name || '-'}</Text></View>
          <View className='row'><Text className='k'>数量</Text><Text className='v'>{parsed.item?.quantity || '-'} {parsed.item?.unit || ''}</Text></View>
          <View className='row'><Text className='k'>位置</Text><Text className='v'>{parsed.item?.locationPath?.join(' > ') || '未识别'}</Text></View>
          {parsed.item?.shelfLifeDays && (
            <View className='row'><Text className='k'>保质期</Text><Text className='v'>{parsed.item.shelfLifeDays} 天</Text></View>
          )}
          {parsed.missingFields.length > 0 && (
            <View className='missing'>
              ⚠️ 未识别字段：{parsed.missingFields.join('、')}，建议在扫码/手动页面补充
            </View>
          )}
          <Button
            className='btn-confirm'
            loading={saving}
            onClick={doConfirm}
            disabled={parsed.intent === 'discard'}
          >✅ 确认入库</Button>
        </View>
      )}
    </View>
  )
}
