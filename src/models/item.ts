/**
 * 物品状态
 */
export type ItemStatus = 'active' | 'discarded'

/**
 * 标准单位
 */
export type Unit = '个' | '包' | '瓶' | '盒' | '袋' | '斤' | 'kg' | 'g' | 'ml' | 'L' | '份' | '其他'

/**
 * 物品台账主记录
 */
export interface Item {
  _id?: string
  /** 物品名称 */
  name: string
  /** 品类名称 */
  category?: string
  /** 条码 */
  barcode?: string
  /** 数量 */
  quantity: number
  /** 单位 */
  unit: Unit | string
  /** 位置路径，如 ['家里', '厨房', '冰箱上层'] */
  locationPath: string[]
  /** 过期日期（ISO 字符串） */
  expireAt?: string
  /** 关联的默认保质期天数（冗余，便于查询） */
  defaultShelfLife?: number
  /** 物品图片（云存储 fileID） */
  image?: string
  /** 所有者 openid */
  ownerOpenid?: string
  /** 状态 */
  status: ItemStatus
  createdAt?: string
  updatedAt?: string
}

/**
 * 流水类型
 */
export type TransactionType = 'add' | 'discard' | 'adjust'

/**
 * 流水记录
 */
export interface Transaction {
  _id?: string
  type: TransactionType
  itemId?: string
  /** 入库时保存的物品快照 */
  itemSnapshot?: Partial<Item>
  /** 数量变更（add:+n / discard/adjust 对应值） */
  quantity?: number
  /** 丢弃原因 / 备注 */
  reason?: string
  /** 操作者 openid */
  operatorOpenid?: string
  createdAt?: string
}

/**
 * 位置节点
 */
export interface Location {
  _id?: string
  name: string
  parentId?: string | null
  /** 从根到该节点的路径，如 ['家里', '厨房', '冰箱上层'] */
  path: string[]
  sort?: number
}

/**
 * 品类 + 默认保质期
 */
export interface Category {
  _id?: string
  name: string
  /** 默认保质期天数 */
  defaultShelfLifeDays: number
  icon?: string
}

/**
 * 家庭成员
 */
export type FamilyRole = 'owner' | 'member'
export interface FamilyMember {
  _id?: string
  openid: string
  nickname?: string
  avatar?: string
  role: FamilyRole
  joinedAt?: string
}

/**
 * 提醒记录
 */
export type ReminderType = 'expire-soon' | 'expired'
export type ReminderStatus = 'pending' | 'sent' | 'disabled'
export interface Reminder {
  _id?: string
  itemId: string
  itemName: string
  itemImage?: string
  type: ReminderType
  /** 计划通知时间 */
  notifyAt: string
  /** 触发时的过期日期 */
  expireAt?: string
  status: ReminderStatus
  /** 发送成功后记录 */
  sentAt?: string
  createdAt?: string
}

// ============ 业务参数 ============

/**
 * 入库请求参数（云函数 addItem 使用）
 */
export interface AddItemInput {
  name: string
  category?: string
  barcode?: string
  quantity: number
  unit: string
  locationPath: string[]
  /** 过期日期二选一：expireAt 或 shelfLifeDays */
  expireAt?: string
  shelfLifeDays?: number
  image?: string
  reason?: string
}

/**
 * 丢弃请求参数
 */
export interface DiscardItemInput {
  itemId: string
  quantity?: number // 默认全丢
  reason?: string
}

/**
 * 调整请求参数
 */
export interface AdjustItemInput {
  itemId: string
  quantity?: number
  unit?: string
  locationPath?: string[]
  expireAt?: string
  name?: string
  reason?: string
}

/**
 * 物品查询过滤器
 */
export interface ListItemsFilter {
  keyword?: string
  category?: string
  locationPathPrefix?: string[]
  /** 过期状态过滤 */
  expireStatus?: 'all' | 'active' | 'expiring-soon' | 'expired'
  /** 最近 N 天内 */
  createdWithinDays?: number
  pageSize?: number
  pageNum?: number
}
