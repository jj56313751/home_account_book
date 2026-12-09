import { useState } from 'react'
import { View, Text, Input, Button, Picker } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import {
  fetchFamilyCurrent, fetchFamilyMembers, refreshInvite,
  removeFamilyMember, leaveFamily, fetchAiConfig, saveAiConfig, testAiConfig
} from '@/services/familyService'
import type { FamilyInfo, FamilyMemberItem, FamilyRoleType } from '@/utils/cloud/types'
import { getSession, guardAuth, clearSession, updateSessionFamily } from '@/utils/auth'
import './index.scss'

const PROVIDERS = [
  { label: '通义千问（Qwen）', value: 'qwen' },
  { label: '豆包（Doubao）', value: 'doubao' },
  { label: 'OpenAI 兼容', value: 'openai' }
]

export default function FamilySettings() {
  const [family, setFamily] = useState<FamilyInfo | null>(null)
  const [role, setRole] = useState<FamilyRoleType | null>(null)
  const [members, setMembers] = useState<FamilyMemberItem[]>([])

  const [inviteCode, setInviteCode] = useState('')
  const [inviteExpires, setInviteExpires] = useState('')
  const [refreshing, setRefreshing] = useState(false)

  const [configured, setConfigured] = useState(false)
  const [providerValue, setProviderValue] = useState('')
  const [providerIdx, setProviderIdx] = useState(0)
  const [baseUrl, setBaseUrl] = useState('')
  const [modelName, setModelName] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [apiKeyMask, setApiKeyMask] = useState('')
  const [temperature, setTemperature] = useState('0.1')
  const [maxTokens, setMaxTokens] = useState('')
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)

  const loadData = async () => {
    const session = guardAuth({ requireFamily: true })
    if (!session) return

    const [currentRes, membersRes, aiRes] = await Promise.all([
      fetchFamilyCurrent(),
      fetchFamilyMembers(),
      fetchAiConfig()
    ])

    if (currentRes.code === 0 && currentRes.data) {
      setFamily(currentRes.data.family)
      setRole(currentRes.data.role)
      updateSessionFamily(currentRes.data.family, currentRes.data.role)
      setInviteCode(currentRes.data.family?.invite_code || '')
      setInviteExpires(currentRes.data.family?.invite_expires_at || '')
    }

    if (membersRes.code === 0 && membersRes.data) {
      setMembers(membersRes.data.members)
    }

    if (aiRes.code === 0 && aiRes.data) {
      const ai = aiRes.data
      setConfigured(!!ai.configured)
      setApiKeyMask(ai.api_key_mask || '')
      if (ai.configured) {
        setProviderValue(ai.provider || '')
        const idx = PROVIDERS.findIndex(p => p.value === ai.provider)
        setProviderIdx(idx >= 0 ? idx : 2)
        setBaseUrl(ai.base_url || '')
        setModelName(ai.model_name || '')
        const extra = (ai.extra_config || {}) as Record<string, unknown>
        if (typeof extra.temperature === 'number') setTemperature(String(extra.temperature))
        if (extra.max_tokens) setMaxTokens(String(extra.max_tokens))
      }
    }
  }

  useDidShow(() => { loadData() })

  const handleCopyInvite = () => {
    if (!inviteCode) return
    Taro.setClipboardData({ data: inviteCode })
  }

  const handleRefreshInvite = async () => {
    setRefreshing(true)
    const res = await refreshInvite({ expireDays: 7 })
    if (res.code === 0 && res.data) {
      setInviteCode(res.data.invite_code)
      setInviteExpires(res.data.invite_expires_at)
      Taro.showToast({ title: '邀请码已刷新', icon: 'success' })
    } else {
      Taro.showToast({ title: res.message || '刷新失败', icon: 'none' })
    }
    setRefreshing(false)
  }

  const handleRemoveMember = async (member: FamilyMemberItem) => {
    const confirm = await Taro.showModal({
      title: '移除成员',
      content: `确定将「${member.nickname || '该成员'}」移出家庭吗？`,
      confirmText: '移除',
      confirmColor: '#e74c3c'
    })
    if (!confirm.confirm) return

    const res = await removeFamilyMember({ memberId: member._id })
    if (res.code === 0) {
      Taro.showToast({ title: '已移除', icon: 'success' })
      loadData()
    } else {
      Taro.showToast({ title: res.message || '移除失败', icon: 'none' })
    }
  }

  const buildAiInput = () => {
    const extra: Record<string, unknown> = {}
    if (temperature.trim()) extra.temperature = Number(temperature)
    if (maxTokens.trim()) extra.max_tokens = Number(maxTokens)
    return {
      provider: PROVIDERS[providerIdx].value,
      base_url: baseUrl.trim(),
      model_name: modelName.trim(),
      api_key: apiKey.trim() || undefined,
      extra_config: extra
    }
  }

  const handleSaveAi = async () => {
    if (!baseUrl.trim()) return Taro.showToast({ title: '请填写 API Base URL', icon: 'none' })
    if (!modelName.trim()) return Taro.showToast({ title: '请填写模型名称', icon: 'none' })

    setSaving(true)
    const res = await saveAiConfig(buildAiInput())
    setSaving(false)
    if (res.code === 0 && res.data) {
      setConfigured(true)
      setApiKey('')
      setApiKeyMask(res.data.api_key_mask || '')
      Taro.showToast({ title: '保存成功', icon: 'success' })
    } else {
      Taro.showToast({ title: res.message || '保存失败', icon: 'none' })
    }
  }

  const handleTestAi = async () => {
    if (!baseUrl.trim()) return Taro.showToast({ title: '请填写 API Base URL', icon: 'none' })
    if (!modelName.trim()) return Taro.showToast({ title: '请填写模型名称', icon: 'none' })

    setTesting(true)
    const res = await testAiConfig(buildAiInput())
    setTesting(false)
    if (res.code === 0 && res.data) {
      Taro.showModal({
        title: res.data.success ? '连接成功' : '连接失败',
        content: res.data.message || '未知结果',
        showCancel: false
      })
    } else {
      Taro.showToast({ title: res.message || '测试失败', icon: 'none' })
    }
  }

  const handleLeaveFamily = async () => {
    const confirm = await Taro.showModal({
      title: '退出家庭',
      content: '退出后将无法查看该家庭的物资台账，确定退出吗？',
      confirmText: '退出',
      confirmColor: '#e74c3c'
    })
    if (!confirm.confirm) return

    const res = await leaveFamily()
    if (res.code === 0) {
      updateSessionFamily(null, null)
      Taro.reLaunch({ url: '/pages/family/index' })
    } else {
      Taro.showToast({ title: res.message || '退出失败', icon: 'none' })
    }
  }

  const handleLogout = async () => {
    const confirm = await Taro.showModal({ title: '退出登录', content: '确定退出当前账号吗？' })
    if (!confirm.confirm) return
    clearSession()
    Taro.reLaunch({ url: '/pages/login/index' })
  }

  const session = getSession()
  const isOwner = role === 'owner'

  return (
    <View className='family-settings'>
      <View className='card'>
        <View className='card-header'>
          <Text className='card-title'>家庭信息</Text>
          <Text className='role-tag'>{isOwner ? '管理员' : '成员'}</Text>
        </View>
        <View className='kv'><Text className='k'>家庭名称</Text><Text className='v'>{family?.name || '-'}</Text></View>
        <View className='kv'><Text className='k'>我的昵称</Text><Text className='v'>{session?.user?.nickname || '微信用户'}</Text></View>
      </View>

      <View className='card'>
        <View className='card-header'>
          <Text className='card-title'>家庭成员</Text>
          <Text className='member-count'>{members.length} 人</Text>
        </View>
        {members.map(m => (
          <View className='member-row' key={m._id}>
            <View className='member-info'>
              <Text className='member-name'>{m.nickname || '微信用户'}</Text>
              <Text className='member-role'>{m.role === 'owner' ? '管理员' : '成员'}</Text>
            </View>
            {isOwner && m.role !== 'owner' && (
              <Text className='member-action' onClick={() => handleRemoveMember(m)}>移除</Text>
            )}
          </View>
        ))}
      </View>

      <View className='card'>
        <View className='card-header'>
          <Text className='card-title'>邀请码</Text>
          {isOwner && (
            <Text className='link' onClick={handleRefreshInvite}>{refreshing ? '刷新中...' : '刷新'}</Text>
          )}
        </View>
        <View className='invite-box' onClick={handleCopyInvite}>
          <Text className='invite-code'>{inviteCode || '-'}</Text>
          <Text className='invite-tip'>{inviteCode ? '点击复制' : '暂无邀请码'}</Text>
        </View>
        <Text className='expire-tip'>
          {inviteExpires ? `有效期至 ${inviteExpires.slice(0, 10)}` : '邀请码无有效期信息'}
        </Text>
      </View>

      <View className='card'>
        <View className='card-header'>
          <Text className='card-title'>大模型 API 配置</Text>
          <Text className={`status-tag ${configured ? 'on' : 'off'}`}>
            {configured ? '已配置' : '未配置'}
          </Text>
        </View>

        {isOwner ? (
          <>
            <View className='field'>
              <Text className='label'>服务商</Text>
              <Picker
                mode='selector'
                range={PROVIDERS.map(p => p.label)}
                value={providerIdx}
                onChange={e => setProviderIdx(Number(e.detail.value))}
              >
                <View className='picker-value'>{PROVIDERS[providerIdx].label}</View>
              </Picker>
            </View>

            <View className='field'>
              <Text className='label'>API Base URL</Text>
              <Input
                className='input'
                value={baseUrl}
                placeholder='例如：https://dashscope.aliyuncs.com/compatible-mode/v1'
                onInput={e => setBaseUrl(e.detail.value)}
              />
            </View>

            <View className='field'>
              <Text className='label'>API Key</Text>
              <Input
                className='input'
                value={apiKey}
                password
                placeholder={configured ? `已配置：${apiKeyMask}，如需修改请输入新 Key` : '请输入 API Key'}
                onInput={e => setApiKey(e.detail.value)}
              />
            </View>

            <View className='field'>
              <Text className='label'>默认模型名称</Text>
              <Input
                className='input'
                value={modelName}
                placeholder='例如：qwen-plus / gpt-4o-mini'
                onInput={e => setModelName(e.detail.value)}
              />
            </View>

            <View className='row'>
              <View className='field half'>
                <Text className='label'>temperature</Text>
                <Input className='input' type='digit' value={temperature} onInput={e => setTemperature(e.detail.value)} />
              </View>
              <View className='field half'>
                <Text className='label'>max_tokens（选填）</Text>
                <Input className='input' type='number' value={maxTokens} onInput={e => setMaxTokens(e.detail.value)} />
              </View>
            </View>

            <View className='btn-row'>
              <Button className='btn ghost' loading={testing} onClick={handleTestAi}>测试连接</Button>
              <Button className='btn primary' loading={saving} onClick={handleSaveAi}>保存配置</Button>
            </View>
          </>
        ) : (
          <View className='member-ai'>
            <View className='kv'>
              <Text className='k'>服务商</Text>
              <Text className='v'>{configured ? (PROVIDERS.find(p => p.value === providerValue)?.label || providerValue || '-') : '-'}</Text>
            </View>
            <View className='kv'><Text className='k'>API Key</Text><Text className='v'>{configured ? apiKeyMask || '****' : '未配置'}</Text></View>
            <Text className='member-tip'>仅家庭管理员可修改大模型配置</Text>
          </View>
        )}
      </View>

      <View className='footer-actions'>
        {!isOwner && (
          <Button className='btn danger' onClick={handleLeaveFamily}>退出家庭</Button>
        )}
        <Button className='btn plain' onClick={handleLogout}>退出登录</Button>
      </View>
    </View>
  )
}
