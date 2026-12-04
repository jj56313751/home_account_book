import type {
  Item,
  Transaction,
  Location,
  Category,
  Reminder,
  AddItemInput,
  DiscardItemInput,
  AdjustItemInput,
  ListItemsFilter
} from '@/models/item'

/**
 * 云函数通用响应结构
 */
export interface CloudFunctionResponse<T = unknown> {
  code: number
  message: string
  data?: T
}

// ============ getUserInfo（已有） ============
export interface GetUserInfoInput {
  includeUserInfo?: boolean
}
export interface GetUserInfoOutput {
  openid: string
  appid?: string
  unionid?: string
  env?: string
  userInfo?: { nickName: string; avatarUrl: string; gender?: number }
}

// ============ initDB ============
export interface InitDBInput {
  force?: boolean
}
export interface InitDBOutput {
  locationsCreated: number
  categoriesCreated: number
}

// ============ addItem ============
export interface AddItemInputWrapped extends AddItemInput {}
export interface AddItemOutput {
  item: Item
  transaction: Transaction
  reminder?: Reminder
}

// ============ discardItem ============
export interface DiscardItemInputWrapped extends DiscardItemInput {}
export interface DiscardItemOutput {
  item: Item
  transaction: Transaction
}

// ============ adjustItem ============
export interface AdjustItemInputWrapped extends AdjustItemInput {}
export interface AdjustItemOutput {
  item: Item
  transaction?: Transaction
}

// ============ listItems ============
export interface ListItemsInput extends ListItemsFilter {}
export interface ListItemsOutput {
  items: Item[]
  total: number
  pageSize: number
  pageNum: number
}

// ============ listMeta （合并 locations + categories） ============
export interface ListMetaInput {}
export interface ListMetaOutput {
  locations: Location[]
  categories: Category[]
}

// ============ parseVoice ============
export interface ParseVoiceInput {
  /** 语音转好的文本（由前端 ASR 后传入） */
  text: string
}
export type ParseVoiceIntent = 'add' | 'discard'
export interface ParseVoiceItem {
  name: string
  quantity: number
  unit: string
  locationPath?: string[]
  /** 保质期天数（可为空表示未识别） */
  shelfLifeDays?: number
  expireAt?: string
  category?: string
}
export interface ParseVoiceOutput {
  intent: ParseVoiceIntent
  item?: ParseVoiceItem
  reason?: string
  /** 原始识别文本 */
  rawText: string
  /** 未识别字段列表，便于前端提示用户补充 */
  missingFields: string[]
}

// ============ parseImage ============
export interface ParseImageInput {
  /** 云存储 fileID */
  fileID: string
}
export interface ParseImageOutput {
  item: {
    name: string
    category?: string
    quantity?: number
    unit?: string
    expireAt?: string
    shelfLifeDays?: number
  }
  confidence: number
}

// ============ lookupBarcode ============
export interface LookupBarcodeInput {
  barcode: string
}
export interface LookupBarcodeOutput {
  found: boolean
  name?: string
  category?: string
  defaultShelfLifeDays?: number
  brand?: string
  image?: string
  /** 识别来源：mock / 开放商品库 / 用户历史 */
  source: 'mock' | 'public-api' | 'history' | 'none'
}

// ============ sendReminder ============
export interface SendReminderInput {
  /** 手动触发，不传则定时扫描 */
  dryRun?: boolean
}
export interface SendReminderOutput {
  scanned: number
  sent: number
  failed: number
}

// ============ listTransactions ============
export interface ListTransactionsInput {
  itemId?: string
  type?: 'add' | 'discard' | 'adjust'
  limit?: number
}
export interface ListTransactionsOutput {
  transactions: Transaction[]
}

// ============ listReminders ============
export interface ListRemindersInput {
  status?: 'pending' | 'sent' | 'disabled'
}
export interface ListRemindersOutput {
  reminders: Reminder[]
}

/**
 * callFunction 通用类型
 */
export type CallFunctionDef<
  TInput extends Record<string, unknown> = Record<string, unknown>,
  TOutput = unknown
> = (input: TInput) => Promise<CloudFunctionResponse<TOutput>>
