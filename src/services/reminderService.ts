import Taro from '@tarojs/taro'
import { listReminders, sendReminder } from '@/utils/cloud'
import type { Reminder } from '@/models/item'

export async function fetchReminders(status?: 'pending' | 'sent' | 'disabled') {
  return listReminders({ status })
}

export async function triggerReminderDryRun() {
  return sendReminder({ dryRun: true })
}

/**
 * 请求订阅消息授权（需先在微信管理后台配置模板 ID）
 */
export function requestSubscribe(tmplIds: string[]) {
  return new Promise<Record<string, 'accept' | 'reject' | 'ban' | 'filter' | 'silent'>>((resolve, reject) => {
    Taro.requestSubscribeMessage({
      tmplIds,
      success: resolve as any,
      fail: reject
    })
  })
}

export type { Reminder }
