# 云函数 API 定义

所有云函数返回统一格式：

```typescript
interface CloudFunctionResponse<T> {
  code: number       // 0 = 成功
  message: string
  data?: T
}
```

---

## getUserInfo — 获取当前用户信息

| 项 | 值 |
|----|----|
| 触发 | 前端主动调用 |
| 用途 | 测试云开发连通性 |

**入参**

```typescript
interface GetUserInfoInput {
  includeUserInfo?: boolean   // 是否返回微信用户信息
}
```

**出参**

```typescript
interface GetUserInfoOutput {
  openid: string
  appid?: string
  unionid?: string
  env?: string
  userInfo?: { nickName: string; avatarUrl: string; gender?: number }
}
```

---

## initDB — 初始化数据库（首次运行）

| 项 | 值 |
|----|----|
| 触发 | 手动 |
| 幂等 | ✅ 已存在的数据不会重复插入 |

**入参**

```typescript
interface InitDBInput {
  force?: boolean   // true 时覆盖重建
}
```

**出参**

```typescript
interface InitDBOutput {
  locationsCreated: number
  categoriesCreated: number
}
```

---

## addItem — 入库 ⭐

| 项 | 值 |
|----|----|
| 触发 | 扫码 / 拍照 / 语音 确认入库 |
| 副作用 | 写 items + transactions(add) + reminders |

**入参**

```typescript
interface AddItemInput {
  name: string
  category?: string
  barcode?: string
  quantity: number
  unit: string
  locationPath: string[]           // ['家里', '厨房', '冰箱上层']
  expireAt?: string                // ISO 日期字符串
  shelfLifeDays?: number           // 与 expireAt 二选一
  image?: string                   // 云存储 fileID
  reason?: string
}
```

**出参**

```typescript
interface AddItemOutput {
  item: Item
  transaction: Transaction
  reminder?: Reminder
}
```

---

## discardItem — 丢弃

| 项 | 值 |
|----|----|
| 触发 | 详情页丢弃按钮 / 语音指令丢弃 |
| 副作用 | 更新 items.status + 写 transactions(discard) |

**入参**

```typescript
interface DiscardItemInput {
  itemId: string
  quantity?: number    // 默认全丢
  reason?: string
}
```

**出参**

```typescript
interface DiscardItemOutput {
  item: Item
  transaction: Transaction
}
```

---

## adjustItem — 调整

| 项 | 值 |
|----|----|
| 触发 | 手动编辑物品 |
| 副作用 | 更新 items + 写 transactions(adjust) |

**入参**

```typescript
interface AdjustItemInput {
  itemId: string
  quantity?: number
  unit?: string
  locationPath?: string[]
  expireAt?: string
  name?: string
  reason?: string
}
```

**出参**

```typescript
interface AdjustItemOutput {
  item: Item
  transaction?: Transaction   // 有变更时才返回
}
```

---

## listItems — 台账查询

**入参**

```typescript
interface ListItemsInput {
  keyword?: string                        // 关键词（匹配 name）
  category?: string
  locationPathPrefix?: string[]           // 前缀匹配
  expireStatus?: 'all' | 'active' | 'expiring-soon' | 'expired'
  createdWithinDays?: number              // 最近 N 天内创建
  pageSize?: number                       // 默认 20, 最大 100
  pageNum?: number                        // 默认 1
}
```

**出参**

```typescript
interface ListItemsOutput {
  items: Item[]
  total: number
  pageSize: number
  pageNum: number
}
```

---

## listMeta — 位置树 + 品类（首页轻量数据）

**入参**: 无
**出参**

```typescript
interface ListMetaOutput {
  locations: Location[]
  categories: Category[]
}
```

---

## parseVoice — 语音指令解析

| 项 | 值 |
|----|----|
| 触发 | 语音录入页 |
| 当前实现 | 规则引擎（MVP） |
| 后续升级 | → LLM（见 docs/ai-integration.md） |

**入参**

```typescript
interface ParseVoiceInput {
  text: string    // ASR 转好的文本
}
```

**出参**

```typescript
interface ParseVoiceOutput {
  intent: 'add' | 'discard'
  item?: {
    name: string
    quantity: number
    unit: string
    locationPath?: string[]
    shelfLifeDays?: number
    expireAt?: string
    category?: string
  }
  reason?: string          // discard 时的丢弃原因
  rawText: string          // 原始输入文本
  missingFields: string[]  // 未识别字段（给前端提示用户补充）
}
```

---

## lookupBarcode — 条码查询

**入参**

```typescript
interface LookupBarcodeInput {
  barcode: string
}
```

**出参**

```typescript
interface LookupBarcodeOutput {
  found: boolean
  name?: string
  category?: string
  defaultShelfLifeDays?: number
  brand?: string
  image?: string
  source: 'mock' | 'public-api' | 'history' | 'none'   // 识别来源
}
```

优先级：`history（用户之前录入过的同条码物品）` → `mock（内置条码库）` → `真实 API` → `none`

---

## sendReminder — 临期提醒（定时触发器）

| 项 | 值 |
|----|----|
| 触发方式 | 定时器 cron: `0 0 9 * * * *` |
| 也可手动 | `Taro.cloud.callFunction({ name: 'sendReminder', data: { dryRun: true } })` |

**出参**

```typescript
interface SendReminderOutput {
  scanned: number   // 扫描到的 pending 提醒数量
  sent: number      // 成功发送
  failed: number    // 发送失败
}
```

---

## listTransactions / listReminders — 只读查询

用于详情页历史流水、提醒列表页面。入参简单过滤，出参是对应实体数组。详见 `src/utils/cloud/types.ts`。
