import Taro from '@tarojs/taro'
import type {
  CloudFunctionResponse,
  // getUserInfo
  GetUserInfoInput,
  GetUserInfoOutput,
  // initDB
  InitDBInput,
  InitDBOutput,
  // addItem
  AddItemInputWrapped,
  AddItemOutput,
  // discardItem
  DiscardItemInputWrapped,
  DiscardItemOutput,
  // adjustItem
  AdjustItemInputWrapped,
  AdjustItemOutput,
  // listItems
  ListItemsInput,
  ListItemsOutput,
  // listMeta
  ListMetaInput,
  ListMetaOutput,
  // parseVoice
  ParseVoiceInput,
  ParseVoiceOutput,
  // parseImage
  ParseImageInput,
  ParseImageOutput,
  // lookupBarcode
  LookupBarcodeInput,
  LookupBarcodeOutput,
  // sendReminder
  SendReminderInput,
  SendReminderOutput,
  // listTransactions
  ListTransactionsInput,
  ListTransactionsOutput,
  // listReminders
  ListRemindersInput,
  ListRemindersOutput,
  // 登录 / 家庭
  AuthLoginInput,
  AuthLoginOutput,
  FamilyCurrentOutput,
  FamilyCreateInput,
  FamilyCreateOutput,
  FamilyJoinInput,
  FamilyJoinOutput,
  FamilyMembersOutput,
  FamilyInviteInput,
  FamilyInviteOutput,
  FamilyRemoveMemberInput,
  FamilyMigrateOutput,
  // AI 配置
  AiConfigInput,
  AiConfigOutput,
  AiConfigTestOutput
} from './types'
import { redirectToLogin, redirectToFamilySelect, updateSessionFamily } from '../auth'

/**
 * 通用云函数调用封装
 */
export async function callCloudFunction<
  TInput extends object = Record<string, unknown>,
  TOutput = unknown
>(
  name: string,
  data?: TInput
): Promise<CloudFunctionResponse<TOutput>> {
  if (process.env.TARO_ENV !== 'weapp') {
    return {
      code: -1,
      message: '当前环境不支持云开发（仅微信小程序可用）'
    }
  }

  try {
    const res: any = await Taro.cloud.callFunction({
      name,
      data: (data ?? {}) as any
    })

    const result = (res?.result ?? {}) as CloudFunctionResponse<TOutput>

    if (!result || typeof result !== 'object') {
      return {
        code: -1,
        message: `云函数 ${name} 返回值格式异常`
      }
    }

    // 未登录：清除本地登录态并回到登录页
    if (result.code === 401) {
      redirectToLogin()
    }

    // 未归属家庭：清除家庭缓存并回到选择家庭页
    if (result.code === 403 && typeof result.message === 'string' && result.message.indexOf('还没有加入家庭') >= 0) {
      updateSessionFamily(null, null)
      redirectToFamilySelect()
    }

    return result
  } catch (err: any) {
    console.error(`[CloudBase] callFunction "${name}" 调用失败:`, err)
    return {
      code: err?.errno ?? -1,
      message: err?.errMsg ?? err?.message ?? '云函数调用未知错误'
    }
  }
}

// ================ 业务云函数快捷方法 ================

export function getUserInfo(input?: GetUserInfoInput) {
  return callCloudFunction<GetUserInfoInput, GetUserInfoOutput>('getUserInfo', input)
}

export function initDB(input?: InitDBInput) {
  return callCloudFunction<InitDBInput, InitDBOutput>('initDB', input)
}

export function addItem(input: AddItemInputWrapped) {
  return callCloudFunction<AddItemInputWrapped, AddItemOutput>('addItem', input)
}

export function discardItem(input: DiscardItemInputWrapped) {
  return callCloudFunction<DiscardItemInputWrapped, DiscardItemOutput>('discardItem', input)
}

export function adjustItem(input: AdjustItemInputWrapped) {
  return callCloudFunction<AdjustItemInputWrapped, AdjustItemOutput>('adjustItem', input)
}

export function listItems(input?: ListItemsInput) {
  return callCloudFunction<ListItemsInput, ListItemsOutput>('listItems', input)
}

export function listMeta(input?: ListMetaInput) {
  return callCloudFunction<ListMetaInput, ListMetaOutput>('listMeta', input)
}

export function parseVoice(input: ParseVoiceInput) {
  return callCloudFunction<ParseVoiceInput, ParseVoiceOutput>('parseVoice', input)
}

export function parseImage(input: ParseImageInput) {
  return callCloudFunction<ParseImageInput, ParseImageOutput>('parseImage', input)
}

export function lookupBarcode(input: LookupBarcodeInput) {
  return callCloudFunction<LookupBarcodeInput, LookupBarcodeOutput>('lookupBarcode', input)
}

export function sendReminder(input?: SendReminderInput) {
  return callCloudFunction<SendReminderInput, SendReminderOutput>('sendReminder', input)
}

export function listTransactions(input?: ListTransactionsInput) {
  return callCloudFunction<ListTransactionsInput, ListTransactionsOutput>('listTransactions', input)
}

export function listReminders(input?: ListRemindersInput) {
  return callCloudFunction<ListRemindersInput, ListRemindersOutput>('listReminders', input)
}

// ================ 登录 / 家庭 ================

export function authLogin(input?: AuthLoginInput) {
  return callCloudFunction<AuthLoginInput, AuthLoginOutput>('authLogin', input)
}

export function familyCurrent() {
  return callCloudFunction<Record<string, never>, FamilyCurrentOutput>('familyCurrent')
}

export function familyCreate(input: FamilyCreateInput) {
  return callCloudFunction<FamilyCreateInput, FamilyCreateOutput>('familyCreate', input)
}

export function familyJoin(input: FamilyJoinInput) {
  return callCloudFunction<FamilyJoinInput, FamilyJoinOutput>('familyJoin', input)
}

export function familyMembers() {
  return callCloudFunction<Record<string, never>, FamilyMembersOutput>('familyMembers')
}

export function familyInvite(input?: FamilyInviteInput) {
  return callCloudFunction<FamilyInviteInput, FamilyInviteOutput>('familyInvite', input)
}

export function familyRemoveMember(input: FamilyRemoveMemberInput) {
  return callCloudFunction<FamilyRemoveMemberInput, { removed: boolean }>('familyRemoveMember', input)
}

export function familyLeave() {
  return callCloudFunction<Record<string, never>, { left: boolean }>('familyLeave')
}

export function familyMigrate() {
  return callCloudFunction<Record<string, never>, FamilyMigrateOutput>('familyMigrate')
}

// ================ 家庭 AI 配置 ================

export function aiConfigGet() {
  return callCloudFunction<Record<string, never>, AiConfigOutput>('aiConfigGet')
}

export function aiConfigUpdate(input: AiConfigInput) {
  return callCloudFunction<AiConfigInput, AiConfigOutput>('aiConfigUpdate', input)
}

export function aiConfigTest(input?: AiConfigInput) {
  return callCloudFunction<AiConfigInput, AiConfigTestOutput>('aiConfigTest', input)
}
