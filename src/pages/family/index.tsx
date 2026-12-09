import { useState } from 'react'
import { View, Text, Input, Button } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { createFamily, joinFamily, migrateFamilyData } from '@/services/familyService'
import { getSession, updateSessionFamily, clearSession } from '@/utils/auth'
import './index.scss'

export default function FamilySelect() {
  const [familyName, setFamilyName] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [creating, setCreating] = useState(false)
  const [joining, setJoining] = useState(false)

  useDidShow(() => {
    const session = getSession()
    if (!session) {
      Taro.reLaunch({ url: '/pages/login/index' })
      return
    }
    if (session.family) {
      Taro.reLaunch({ url: '/pages/index/index' })
    }
  })

  const handleCreate = async () => {
    if (!familyName.trim()) {
      Taro.showToast({ title: '请填写家庭名称', icon: 'none' })
      return
    }
    setCreating(true)
    const res = await createFamily({ name: familyName.trim() })
    if (res.code === 0 && res.data) {
      updateSessionFamily(res.data.family, res.data.role)
      // 创建后尝试迁移历史数据（无历史数据时返回 0）
      const migrateRes = await migrateFamilyData()
      if (migrateRes.code === 0 && migrateRes.data) {
        const total = migrateRes.data.items + migrateRes.data.transactions + migrateRes.data.reminders
        if (total > 0) {
          Taro.showToast({ title: `已迁移 ${total} 条历史数据`, icon: 'none', duration: 1500 })
        }
      }
      setTimeout(() => Taro.reLaunch({ url: '/pages/index/index' }), 600)
    } else {
      Taro.showToast({ title: res.message || '创建家庭失败', icon: 'none' })
    }
    setCreating(false)
  }

  const handleJoin = async () => {
    if (!inviteCode.trim()) {
      Taro.showToast({ title: '请输入邀请码', icon: 'none' })
      return
    }
    setJoining(true)
    const res = await joinFamily({ inviteCode: inviteCode.trim() })
    if (res.code === 0 && res.data) {
      updateSessionFamily(res.data.family, res.data.role)
      Taro.showToast({ title: '加入成功', icon: 'success' })
      setTimeout(() => Taro.reLaunch({ url: '/pages/index/index' }), 600)
    } else {
      Taro.showToast({ title: res.message || '加入失败', icon: 'none' })
    }
    setJoining(false)
  }

  const handleLogout = async () => {
    const confirm = await Taro.showModal({ title: '退出登录', content: '确定退出当前账号吗？' })
    if (!confirm.confirm) return
    clearSession()
    Taro.reLaunch({ url: '/pages/login/index' })
  }

  return (
    <View className='family-select'>
      <View className='header'>
        <Text className='title'>选择家庭</Text>
        <Text className='sub'>创建一个新家庭，或输入家人的邀请码加入</Text>
      </View>

      <View className='card'>
        <Text className='card-title'>创建家庭</Text>
        <Text className='card-tip'>你将自动成为家庭管理员（owner）</Text>
        <Input
          className='input'
          value={familyName}
          maxlength={20}
          placeholder='例如：我的家'
          onInput={e => setFamilyName(e.detail.value)}
        />
        <Button className='btn primary' loading={creating} onClick={handleCreate}>创建家庭</Button>
      </View>

      <View className='card'>
        <Text className='card-title'>加入家庭</Text>
        <Text className='card-tip'>向家庭管理员索取邀请码</Text>
        <Input
          className='input'
          value={inviteCode}
          maxlength={12}
          placeholder='请输入邀请码'
          onInput={e => setInviteCode(e.detail.value)}
        />
        <Button className='btn secondary' loading={joining} onClick={handleJoin}>加入家庭</Button>
      </View>

      <Text className='logout-link' onClick={handleLogout}>退出登录</Text>
    </View>
  )
}
