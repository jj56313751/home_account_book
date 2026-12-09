import { useState, useRef } from 'react'
import { View, Text, Button, Textarea } from '@tarojs/components'
import Taro, { useReady, useDidShow } from '@tarojs/taro'
import { parseVoiceText, parseVoiceAudio } from '@/services/aiService'
import { createItem } from '@/services/itemService'
import { guardAuth } from '@/utils/auth'
import './index.scss'

export default function Voice() {
  useDidShow(() => { guardAuth({ requireFamily: true }) })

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
      const tempFilePath = res?.tempFilePath
      const duration = res?.duration || 0
      const fileSize = res?.fileSize || 0
      console.log('[voice] 录音完成:', duration, 'ms,', fileSize, 'bytes')

      if (!tempFilePath || duration < 800 || (fileSize > 0 && fileSize < 1000)) {
        Taro.showToast({ title: '录音时间太短，请重试', icon: 'none' })
        return
      }

      setParsing(true)
      try {
        // 录音上传到云存储，由云函数调用腾讯云 ASR + DeepSeek 解析
        const uploadRes = await Taro.cloud.uploadFile({
          cloudPath: `voice/${Date.now()}.mp3`,
          filePath: tempFilePath
        })
        const result = await parseVoiceAudio(uploadRes.fileID)
        if (result.code === 0 && result.data) {
          setText(result.data.rawText || '')
          setParsed(result.data)
          Taro.showToast({ title: '识别成功', icon: 'success' })
        } else if (result.code === 402) {
          Taro.showModal({
            title: '请先配置大模型',
            content: result.message || '请家庭管理员先配置大模型 API Key',
            showCancel: false
          })
        } else {
          Taro.showToast({ title: result.message || '解析失败', icon: 'none' })
        }
      } catch (err: any) {
        console.error('voice asr failed', err)
        Taro.showToast({ title: (err && err.message) || '识别失败，请重试', icon: 'none' })
      } finally {
        setParsing(false)
      }
    })

    managerRef.current.onError((err: any) => {
      console.error('record error', err)
      setRecording(false)
      Taro.showToast({ title: '录音出错，请重试', icon: 'none' })
    })
  })

  const toggleRecord = () => {
    if (!managerRef.current) {
      Taro.showToast({ title: '录音未就绪', icon: 'none' })
      return
    }
    if (recording) {
      managerRef.current.stop()
    } else {
      setParsed(null)
      setText('')
      managerRef.current.start({
        duration: 60000,
        sampleRate: 16000,
        numberOfChannels: 1,
        encodeBitRate: 48000,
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
    } else if (res.code === 402) {
      Taro.showModal({
        title: '请先配置大模型',
        content: res.message || '请家庭管理员先配置大模型 API Key',
        showCancel: false
      })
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
        Taro.showToast({ title: '入库成功', icon: 'success' })
        setTimeout(() => Taro.navigateBack(), 800)
      } else {
        Taro.showToast({ title: res.message || '入库失败', icon: 'none' })
      }
    } else if (parsed.intent === 'discard') {
      setSaving(false)
      Taro.showToast({ title: '丢弃请在物品详情页操作', icon: 'none' })
    }
  }

  return (
    <View className='voice'>
      <Text className='tip'>
        {recording ? '录音中... 再次点击结束' : '点击按钮说话，或直接在下方输入指令'}
      </Text>

      <View className={`mic-btn ${recording ? 'recording' : ''}`} onClick={toggleRecord}>
        录音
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
          style={{ marginTop: 16, height: 72, lineHeight: '72px', background: '#667eea', color: '#fff', borderRadius: 36 }}
          loading={parsing}
          disabled={!text.trim()}
          onClick={doParse}
        >解析指令</Button>
      </View>

      {parsed && (
        <View className='preview'>
          <Text className={`intent-tag ${parsed.intent}`}>
            {parsed.intent === 'add' ? '入库' : '丢弃'}
          </Text>
          <View className='row'><Text className='k'>物品</Text><Text className='v'>{parsed.item?.name || '-'}</Text></View>
          <View className='row'><Text className='k'>数量</Text><Text className='v'>{parsed.item?.quantity || '-'} {parsed.item?.unit || ''}</Text></View>
          <View className='row'><Text className='k'>位置</Text><Text className='v'>{parsed.item?.locationPath?.join(' > ') || '未识别'}</Text></View>
          {parsed.item?.shelfLifeDays && (
            <View className='row'><Text className='k'>保质期</Text><Text className='v'>{parsed.item.shelfLifeDays} 天</Text></View>
          )}
          {parsed.missingFields.length > 0 && (
            <View className='missing'>
              未识别字段：{parsed.missingFields.join('、')}，建议在扫码/手动页面补充
            </View>
          )}
          <Button
            className='btn-confirm'
            loading={saving}
            onClick={doConfirm}
            disabled={parsed.intent === 'discard'}
          >确认入库</Button>
        </View>
      )}
    </View>
  )
}
