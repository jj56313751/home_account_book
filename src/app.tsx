import { PropsWithChildren } from 'react'
import Taro from '@tarojs/taro'
import './app.scss'

// 云开发环境 ID（统一配置）
export const CLOUD_ENV_ID = 'cloud1-d2grsk1u83955b69a'

function App({ children }: PropsWithChildren<any>) {
  // 在小程序环境中初始化云开发
  if (process.env.TARO_ENV === 'weapp') {
    try {
      if (Taro.cloud && typeof Taro.cloud.init === 'function') {
        Taro.cloud.init({
          env: CLOUD_ENV_ID,
          traceUser: true
        })
        console.log('[CloudBase] 云开发初始化成功，环境 ID:', CLOUD_ENV_ID)
      } else {
        console.warn('[CloudBase] 当前环境不支持云开发')
      }
    } catch (err) {
      console.error('[CloudBase] 云开发初始化失败:', err)
    }
  }

  return children
}

export default App
