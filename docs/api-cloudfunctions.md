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

## authLogin — 微信登录

| 项 | 值 |
|----|----|
| 触发 | 前端主动调用（应用启动时） |
| 用途 | 以调用方 openid 创建/更新 users 记录，查询所属家庭并返回 |

**入参**

```typescript
interface AuthLoginInput {
  nickname?: string     // 微信昵称（可选）
  avatar?: string       // 微信头像 URL（可选）
}
```

**出参**

```typescript
interface AuthLoginOutput {
  user: {
    _id: string
    openid: string
    nickname: string
    avatar: string
    created_at: string
    updated_at: string
  }
  family: {
    _id: string
    name: string
    invite_code?: string
    invite_expires_at?: string
    created_at: string
  } | null
  role: 'owner' | 'member' | null
}
```

---

## familyCreate — 创建家庭

| 项 | 值 |
|----|----|
| 触发 | 用户首次使用或想新建家庭 |
| 幂等 | 同一用户只能属于一个家庭 |

**入参**

```typescript
interface FamilyCreateInput {
  name?: string    // 家庭名称，默认 "我的家"
}
```

**出参**

```typescript
interface FamilyCreateOutput {
  family: {
    _id: string
    name: string
    owner_id: string
    invite_code: string
    invite_expires_at: string
    created_at: string
  }
  role: 'owner'
}
```

---

## familyJoin — 邀请码加入家庭

**入参**

```typescript
interface FamilyJoinInput {
  invite_code: string     // 6-8 位邀请码
}
```

**出参**

```typescript
interface FamilyJoinOutput {
  family: {
    _id: string
    name: string
    invite_code: string
  }
  role: 'member'
}
```

**校验**：邀请码必须存在且未过期；用户不能重复加入同一家庭。

---

## familyCurrent — 获取当前家庭信息

| 项 | 值 |
|----|----|
| 触发 | 页面初始化 / 权限判断 |
| 依赖 | 必须先调用 authLogin |

**入参**：无

**出参**

```typescript
interface FamilyCurrentOutput {
  user: { _id: string; openid: string; nickname: string; avatar: string }
  family: { _id: string; name: string } | null
  role: 'owner' | 'member' | null
}
```

---

## familyInvite — 生成/刷新邀请码

| 项 | 值 |
|----|----|
| 权限 | 仅 owner |
| 说明 | 刷新后旧邀请码立即失效 |

**入参**

```typescript
interface FamilyInviteInput {
  expireDays?: number    // 有效天数，默认 7
}
```

**出参**

```typescript
interface FamilyInviteOutput {
  invite_code: string
  invite_expires_at: string
}
```

---

## familyMembers — 家庭成员列表

**入参**：无

**出参**

```typescript
interface FamilyMembersOutput {
  members: Array<{
    _id: string
    user_id: string
    nickname: string
    avatar: string
    role: 'owner' | 'member'
    joined_at: string
  }>
}
```

---

## familyLeave — 退出家庭

| 项 | 值 |
|----|----|
| 权限 | member 可用，owner 不能退出（避免家庭无管理员） |

**入参**：无

**出参**

```typescript
interface FamilyLeaveOutput {
  left: boolean
}
```

---

## familyRemoveMember — 移除成员

| 项 | 值 |
|----|----|
| 权限 | 仅 owner |

**入参**

```typescript
interface FamilyRemoveMemberInput {
  memberId: string    // family_members 集合的 _id
}
```

**出参**

```typescript
interface FamilyRemoveMemberOutput {
  removed: boolean
}
```

**校验**：不能移除 owner；不能移除其他家庭的成员。

---

## familyMigrate — 旧数据迁移

| 项 | 值 |
|----|----|
| 用途 | 将当前用户名下未绑定 family_id 的 items/transactions/reminders 批量迁移到当前家庭 |
| 场景 | 用户先录入了物品，后创建/加入家庭 |

**入参**：无

**出参**

```typescript
interface FamilyMigrateOutput {
  itemsMigrated: number
  transactionsMigrated: number
  remindersMigrated: number
}
```

---

## aiConfigGet — 获取家庭 AI 配置

| 项 | 值 |
|----|----|
| 权限 | 家庭成员均可读 |
| 安全 | API Key 返回掩码（如 sk-abc****xyz） |

**入参**：无

**出参**

```typescript
interface AiConfigGetOutput {
  configured: boolean
  can_edit: boolean              // 当前用户是否可编辑（owner = true）
  provider?: string              // 服务商：openai-compatible / zhipu / qwen 等
  base_url?: string              // API Base URL
  model_name?: string            // 默认模型名
  api_key_mask?: string          // 掩码
  extra_config?: Record<string, any>
  updated_at?: string
}
```

---

## aiConfigUpdate — 更新家庭 AI 配置

| 项 | 值 |
|----|----|
| 权限 | 仅 owner |
| 安全 | API Key **AES 加密**存储（调用 cloudfunctions/lib 的 encryptApiKey） |

**入参**

```typescript
interface AiConfigUpdateInput {
  provider: string               // 必填，服务商标识
  base_url: string               // 必填，API Base URL
  model_name: string             // 必填，模型名
  api_key?: string               // 首次配置必填；更新时留空则保持不变
  extra_config?: Record<string, any>
}
```

**出参**

```typescript
interface AiConfigUpdateOutput {
  configured: true
  provider: string
  base_url: string
  model_name: string
  api_key_mask: string
  extra_config: Record<string, any>
  updated_at: string
}
```

---

## aiConfigTest — 测试 AI 连通性

| 项 | 值 |
|----|----|
| 权限 | 仅 owner |
| 说明 | 发起一次 chat completion 请求验证配置是否正确 |

**入参**

```typescript
interface AiConfigTestInput {
  // 不传则使用已保存的配置；传入则临时测试
  provider?: string
  base_url?: string
  model_name?: string
  api_key?: string
}
```

**出参**

```typescript
interface AiConfigTestOutput {
  success: boolean
  message: string      // "连接成功" 或错误原因
  model?: string
  status?: number      // HTTP 状态码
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
