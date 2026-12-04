# 数据库集合设计

## items — 物品台账主表

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `_id` | string | — | 云数据库自动生成 |
| `name` | string | ✅ | 物品名称，如 "鸡蛋" |
| `category` | string | | 品类名称，关联 categories.name |
| `barcode` | string | | 条码 |
| `quantity` | number | ✅ | 数量 |
| `unit` | string | ✅ | 单位（个/包/g/ml...） |
| `locationPath` | string[] | ✅ | 位置路径，如 `['家里', '厨房', '冰箱上层']` |
| `expireAt` | string | | ISO 日期字符串，过期时间 |
| `defaultShelfLife` | number | | 冗余：品类默认保质期天数 |
| `image` | string | | 云存储 fileID |
| `ownerOpenid` | string | | 创建者 openid |
| `status` | string | ✅ | `active` / `discarded` |
| `createdAt` | string | | ISO 时间戳 |
| `updatedAt` | string | | ISO 时间戳 |

**索引建议**

```
db.collection('items').createIndex({ status: 1, createdAt: -1 })
db.collection('items').createIndex({ ownerOpenid: 1, status: 1 })
db.collection('items').createIndex({ expireAt: 1 })
db.collection('items').createIndex({ barcode: 1 })
db.collection('items').createIndex({ locationPath: 1 })   // 数组字段索引
```

---

## transactions — 流水表

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `_id` | string | — | |
| `type` | string | ✅ | `add` / `discard` / `adjust` |
| `itemId` | string | | 关联 items._id |
| `itemSnapshot` | object | | 入库时的物品快照（重要！防止后续修改丢失历史） |
| `quantity` | number | | 数量变更值 |
| `reason` | string | | 丢弃原因 / 调整说明 |
| `operatorOpenid` | string | | 操作者 |
| `createdAt` | string | | |

**索引建议**

```
db.collection('transactions').createIndex({ itemId: 1, createdAt: -1 })
db.collection('transactions').createIndex({ createdAt: -1 })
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

## reminders — 临期提醒记录

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `_id` | string | — | |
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
db.collection('reminders').createIndex({ status: 1, notifyAt: 1 })
db.collection('reminders').createIndex({ itemId: 1 })
```

---

## family_members — 家庭成员（多人共用）

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `_id` | string | — | |
| `openid` | string | ✅ | |
| `nickname` | string | | |
| `avatar` | string | | |
| `role` | string | ✅ | `owner` / `member` |
| `joinedAt` | string | | |

**多人共用**：多人扫码打开小程序 → 都能看到完整台账 → owner 可授权权限 → 操作记录都带 operatorOpenid。

---

## 集合关系图

```
categories ──(defaultShelfLifeDays)──► items ◄──(locationPath[])── locations
                                          │
                                          ├──(1:N)──► transactions
                                          │               ├── itemSnapshot（快照解耦）
                                          │               └── operatorOpenid
                                          │
                                          └──(1:N)──► reminders
                                                         ├── status: pending/sent
                                                         └── sendReminder 定时扫描
```

---

## 性能提示

1. **不要在前端拉全表**：`listItems` 默认 pageSize=20，最大 100
2. **`locationPath` 用数组而非字符串**：`_.all(['家里'])` 能快速匹配"家里 > 任何子位置"
3. **`expireAt` 用 ISO 字符串直接排序**：MongoDB 按字符串排序 ISO 日期等价于按时间排序
4. **流水只追加不删除**：长期使用后按时间归档到冷存储或单独的 collection
5. **reminders 清理**：`sent` 状态超过 30 天可批量删除
