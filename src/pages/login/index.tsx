import { useEffect, useState } from 'react'
import { View, Text, Input, Button } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { login } from '@/services/familyService'
import { getSession, setSession } from '@/utils/auth'
import './index.scss'

export default function Login() {
  const [nickname, setNickname] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    // 已登录则直接进入后续页面
    const session = getSession()
    if (session) {
      Taro.reLaunch({ url: session.family ? '/pages/index/index' : '/pages/family/index' })
    }
  }, [])

  const handleLogin = async () => {
    setLoading(true)
    try {
      // 微信登录，云函数通过调用上下文获取 openid
      await Taro.login()
      const res = await login({ nickname: nickname.trim() || undefined })
      if (res.code === 0 && res.data) {
        setSession({
          user: res.data.user,
          family: res.data.family,
          role: res.data.role
        })
        Taro.reLaunch({ url: res.data.family ? '/pages/index/index' : '/pages/family/index' })
      } else {
        Taro.showToast({ title: res.message || '登录失败', icon: 'none' })
      }
    } catch (err: any) {
      Taro.showToast({ title: err?.message || '登录失败，请重试', icon: 'none' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <View className='login'>
      <View className='brand'>
        <Text className='logo'>家</Text>
        <Text className='app-name'>家庭台账</Text>
        <Text className='slogan'>和家人一起，把家里的物品管得明明白白</Text>
      </View>

      <View className='login-card'>
        <Text className='card-title'>微信登录</Text>
        <Text className='card-tip'>登录后可创建家庭或加入家人的家庭，共享物资台账</Text>

        <View className='field'>
          <Text className='label'>昵称（选填）</Text>
          <Input
            className='input'
            value={nickname}
            maxlength={20}
            placeholder='例如：小明'
            onInput={e => setNickname(e.detail.value)}
          />
        </View>

        <Button className='btn-login' loading={loading} onClick={handleLogin}>
          微信授权登录
        </Button>
      </View>
    </View>
  )
}
