# 数据库集合设计

## users — 用户表（新增）

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `_id` | string | — | |
| `openid` | string | 唯一 | 微信 openid |
| `nickname` | string | | 微信昵称 |
| `avatar` | string | | 微信头像 URL |
| `created_at` | string | | ISO 时间戳 |
| `updated_at` | string | | ISO 时间戳 |

**索引建议**

```
db.collection('users').createIndex({ openid: 1 }, { unique: true })
```

---

## families — 家庭表（新增）

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `_id` | string | — | |
| `name` | string | | 家庭名称，默认 "我的家" |
| `owner_id` | string | ✅ | 创建者 user._id |
| `invite_code` | string | 唯一 | 6-8 位邀请码 |
| `invite_expires_at` | string | | 邀请码过期时间 |
| `created_at` | string | | |
| `updated_at` | string | | |

**索引建议**

```
db.collection('families').createIndex({ invite_code: 1 }, { unique: true })
db.collection('families').createIndex({ owner_id: 1 })
```

---

## family_members — 家庭成员（已升级）

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `_id` | string | — | |
| `family_id` | string | ✅ | 关联 families._id |
| `user_id` | string | ✅ | 关联 users._id |
| `role` | string | ✅ | `owner` / `member` |
| `joined_at` | string | | |

**注意**：每个用户在一个家庭中只有一条记录；owner 不能退出家庭，只能通过 removeMember 移除 member。

**索引建议**

```
db.collection('family_members').createIndex({ family_id: 1 })
db.collection('family_members').createIndex({ user_id: 1 }, { unique: true })
```

---

## family_ai_config — 家庭 AI 配置（新增）

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `_id` | string | — | |
| `family_id` | string | ✅ | 关联 families._id（一个家庭只有一份配置） |
| `provider` | string | ✅ | 服务商：`openai-compatible` / `zhipu` / `qwen` 等 |
| `base_url` | string | ✅ | API Base URL |
| `model_name` | string | ✅ | 默认模型名称 |
| `api_key` | string | | **AES 加密存储**，读取时返回掩码 |
| `extra_config` | object | | 可选的服务商特有参数 |
| `configured_by` | string | | 配置者 user._id |
| `created_at` | string | | |
| `updated_at` | string | | |

**安全说明**：API Key 由 `cloudfunctions/lib.js` 的 `encryptApiKey` / `decryptApiKey` 处理，使用 AES-256-CBC 对称加密。密钥存于云函数环境变量 `AI_CONFIG_SECRET_KEY`。

**索引建议**

```
db.collection('family_ai_config').createIndex({ family_id: 1 }, { unique: true })
```

---

## items — 物品台账主表（已升级，新增 family_id）

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `_id` | string | — | 云数据库自动生成 |
| `family_id` | string | ✅ | **所属家庭**，用于数据隔离 |
| `name` | string | ✅ | 物品名称，如 "鸡蛋" |
| `category` | string | | 品类名称，关联 categories.name |
| `barcode` | string | | 条码 |
| `quantity` | number | ✅ | 数量 |
| `unit` | string | ✅ | 单位（个/包/g/ml...） |
| `locationPath` | string[] | ✅ | 位置路径，如 `['家里', '厨房', '冰箱上层']` |
| `expireAt` | string | | ISO 日期字符串，过期时间 |
| `defaultShelfLife` | number | | 冗余：品类默认保质期天数 |
| `image` | string | | 云存储 fileID |
| `ownerOpenid` | string | | 创建者 openid（兼容旧数据） |
| `status` | string | ✅ | `active` / `discarded` |
| `createdAt` | string | | ISO 时间戳 |
| `updatedAt` | string | | ISO 时间戳 |

**索引建议**

```
db.collection('items').createIndex({ family_id: 1, status: 1, createdAt: -1 })
db.collection('items').createIndex({ family_id: 1, expireAt: 1 })
db.collection('items').createIndex({ family_id: 1, barcode: 1 })
db.collection('items').createIndex({ family_id: 1, locationPath: 1 })
```

---

## transactions — 流水表（已升级，新增 family_id）

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `_id` | string | — | |
| `family_id` | string | ✅ | **所属家庭** |
| `type` | string | ✅ | `add` / `discard` / `adjust` |
| `itemId` | string | | 关联 items._id |
| `itemSnapshot` | object | | 入库时的物品快照（重要！防止后续修改丢失历史） |
| `quantity` | number | | 数量变更值 |
| `reason` | string | | 丢弃原因 / 调整说明 |
| `operatorOpenid` | string | | 操作者 openid（兼容旧数据） |
| `operator_user_id` | string | | 操作者 users._id |
| `createdAt` | string | | |

**索引建议**

```
db.collection('transactions').createIndex({ family_id: 1, itemId: 1, createdAt: -1 })
db.collection('transactions').createIndex({ family_id: 1, createdAt: -1 })
```

---

## reminders — 临期提醒记录（已升级，新增 family_id）

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `_id` | string | — | |
| `family_id` | string | ✅ | **所属家庭** |
| `itemId` | string | ✅ | |
| `itemName` | string | ✅ | 冗余物品名（订阅消息需要） |
| `itemImage` | string | | |
| `type` | string | ✅ | `expire-soon` / `expired` |
| `notifyAt` | string | ✅ | 计划通知时间 |
| `expireAt` | string | | 实际过期时间 |
| `status` | string | ✅ | `pending` / `sent` / `disabled` |
| `sentAt` | string | | 发送成功后写入 |
| `createdAt` | string | | |

**索引建议**

```
db.collection('reminders').createIndex({ family_id: 1, status: 1, notifyAt: 1 })
db.collection('reminders').createIndex({ family_id: 1, itemId: 1 })
```

---

## locations — 位置树

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `_id` | string | — | |
| `name` | string | ✅ | "厨房" / "冰箱上层" |
| `parentId` | string | | 父节点 _id，根节点为 null |
| `path` | string[] | ✅ | 从根到当前的完整路径 |
| `sort` | number | | 同级排序 |

**预置数据**：家里 → 厨房 → (冰箱上层 / 冰箱下层 / 冷冻室 / 橱柜) + 阳台 + 客厅

---

## categories — 品类 + 默认保质期

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `_id` | string | — | |
| `name` | string | ✅ | 品类名（唯一） |
| `defaultShelfLifeDays` | number | ✅ | 默认保质期天数 |
| `icon` | string | | emoji 或图标 URL |

**预置数据**：

| 品类 | 默认保质期 |
|------|-----------|
| 绿叶菜 | 3 天 |
| 根茎菜 | 14 天 |
| 肉类 | 2 天 |
| 冷冻肉 | 180 天 |
| 海鲜 | 2 天 |
| 奶蛋 | 14 天 |
| 罐头 | 730 天 |
| 米面 | 365 天 |
| 零食 | 90 天 |
| 调料 | 365 天 |
| 饮品 | 30 天 |
| 水果 | 7 天 |
| 其他 | 30 天 |

---

## 集合关系图

```
users ──(openid)──► family_members ──(family_id)──► families
                       │                              │
                       │ (user_id)                    │ (1:1)
                       ▼                              ▼
                   family_members              family_ai_config
                       │                         (API Key AES 加密)
                       │
                       │ 按 family_id 过滤
                       ▼
categories ──(defaultShelfLifeDays)──► items ◄──(locationPath[])── locations
                                          │
                                          │ (family_id 隔离)
                                          ├──(1:N)──► transactions
                                          │               ├── itemSnapshot（快照解耦）
                                          │               └── operator_user_id
                                          │
                                          └──(1:N)──► reminders
                                                         ├── status: pending/sent
                                                         └── sendReminder 定时扫描
```

**数据隔离**：items / transactions / reminders 均带 `family_id`，云函数层强制按当前家庭过滤，确保不同家庭数据互不干扰。

---

## 性能提示

1. **不要在前端拉全表**：`listItems` 默认 pageSize=20，最大 100
2. **`locationPath` 用数组而非字符串**：`_.all(['家里'])` 能快速匹配"家里 > 任何子位置"
3. **`expireAt` 用 ISO 字符串直接排序**：MongoDB 按字符串排序 ISO 日期等价于按时间排序
4. **流水只追加不删除**：长期使用后按时间归档到冷存储或单独的 collection
5. **reminders 清理**：`sent` 状态超过 30 天可批量删除
6. **所有业务查询带 family_id**：利用复合索引 `{ family_id, ... }` 避免全表扫描
