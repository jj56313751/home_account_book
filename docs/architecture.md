# 架构设计

## 整体架构图

```
                    ┌───────────────────────┐
                    │   用户交互层            │
                    │  ┌───────┐ ┌───────┐  │
                    │  │  扫码 │ │  拍照 │  │
                    │  └───┬───┘ └───┬───┘  │
                    │      │    ┌────┴───┐   │
                    │      │    │  语音  │   │
                    │      │    └───┬────┘   │
                    └──────┼────────┼────────┘
                           │        │
                    ┌──────┴────────┴──────┐
                    │  Taro 前端 (React)     │
                    │  pages/*.tsx           │
                    │    ↓                  │
                    │  services/*.ts         │
                    │  (item/family/ai...)   │
                    │    ↓                  │
                    │  utils/cloud/*.ts      │
                    │    ↓                  │
                    │  Taro.cloud.callFunction│
                    └─────────┬────────────┘
                              │ HTTPS
              ┌───────────────┴───────────────┐
              │     微信云开发 (CloudBase)     │
              │                                │
              │  ┌──────────────────────────┐  │
              │  │  云函数层 (Node.js)        │  │
              │  │                           │  │
              │  │  认证/家庭管理             │  │
              │  │  ├─ authLogin             │  │
              │  │  ├─ familyCreate/Join/... │  │
              │  │  └─ familyMigrate         │  │
              │  │                           │  │
              │  │  AI 配置                  │  │
              │  │  ├─ aiConfigGet/Update    │  │
              │  │  └─ aiConfigTest          │  │
              │  │                           │  │
              │  │  台账业务                 │  │
              │  │  ├─ addItem/discard/adjust│  │
              │  │  ├─ listItems/listMeta    │  │
              │  │  ├─ parseVoice/parseImage│  │
              │  │  └─ lookupBarcode         │  │
              │  └────────────┬─────────────┘  │
              │               │               │
              │  ┌────────────┴─────────────┐  │
              │  │   云数据库 (MongoDB)       │  │
              │  │                           │  │
              │  │  认证域                    │  │
              │  │  ├─ users                 │  │
              │  │  ├─ families              │  │
              │  │  ├─ family_members         │  │
              │  │  └─ family_ai_config      │  │
              │  │                           │  │
              │  │  业务域 (带 family_id)      │  │
              │  │  ├─ items                 │  │
              │  │  ├─ transactions          │  │
              │  │  ├─ reminders             │  │
              │  │  ├─ locations              │  │
              │  │  └─ categories            │  │
              │  └───────────────────────────┘  │
              │                                │
              │  ┌───────────────────────────┐  │
              │  │   云存储 (COS)             │  │
              │  │  物品图片 / 拍照原图        │  │
              │  └───────────────────────────┘  │
              │                                │
              │  ┌───────────────────────────┐  │
              │  │  定时触发器 sendReminder    │  │
              │  │  (每天 09:00)              │  │
              │  └───────────────────────────┘  │
              └────────────────────────────────┘
```

## 家庭管理模块架构

```
用户 A (owner)                    用户 B (member)
      │                                │
      │ authLogin                      │ authLogin
      │─────────────────────────────►  │
      │◄──────────────────────────────│ 返回 family + role
      │                                │
      │ familyCreate                   │ familyJoin(invite_code)
      │──────────────► families        │──────────────► family_members
      │◄────────────── owner           │◄────────────── member
      │                                │
      │ familyInvite                   │
      │──────────────► 生成 invite_code│
      │◄────────────── 返回邀请码      │
      │                                │
      │ 分享邀请码 ──────────────────► 用户 B
      │                                │
      │                                │ 看到同一个 family_id 下的
      │                                │ items/transactions/reminders
      │                                │
      │ aiConfigUpdate (仅 owner)      │ aiConfigGet (只读)
      │──────────────► family_ai_config│──────────────► 返回掩码
      │◄────────────── 配置成功        │◄────────────── 配置信息
```

**数据隔离机制**：

所有业务云函数（addItem / listItems / listReminders 等）在入口处通过 `lib.requireFamily(db, cloud)` 或 `lib.getAuthContext(db, cloud)` 获取当前用户的 `family_id`，然后所有数据库操作都带 `family_id` 过滤条件。这样即使前端被篡改，也无法越权访问其他家庭的数据。

## AI 配置模块架构

```
前端 familySettings 页面
      │
      │ aiService.getConfig()
      │──────────────► aiConfigGet 云函数
      │                ├─ requireFamily (权限校验)
      │                ├─ 查询 family_ai_config
      │                ├─ decryptApiKey → maskApiKey
      │                └─ 返回 { provider, base_url, model_name, api_key_mask }
      │◄──────────────
      │
      │ aiService.updateConfig({ provider, base_url, model_name, api_key })
      │──────────────► aiConfigUpdate 云函数
      │                ├─ 校验 role === 'owner'
      │                ├─ encryptApiKey(api_key) ← AES-256-CBC
      │                ├─ upsert family_ai_config
      │                └─ 返回掩码
      │◄──────────────
      │
      │ aiService.testConfig()
      │──────────────► aiConfigTest 云函数
      │                ├─ 读取配置 / 使用传入参数
      │                ├─ axios.post(base_url + '/chat/completions')
      │                └─ 返回 { success, message }
      │◄──────────────
```

**Key 加密链路**：

```
明文 API Key
    │
    ▼ encryptApiKey() ── AES-256-CBC + AI_CONFIG_SECRET_KEY (环境变量)
    │
    ▼ 密文存入 family_ai_config.api_key
    │
    ▼ decryptApiKey() ── 云函数内部使用时解密（调用 LLM）
    │
    ▼ maskApiKey() ── 返回前端时掩码（aiConfigGet）
```

## 语音指令全链路时序

```
用户          前端           云函数 parseVoice      (LLM 服务)
 │ "买了一盒鸡蛋放冰箱" │          │                │
 │────────────────────►│          │                │
 │                     │ ASR(可选)│                │
 │                     │ (当前MVP  │                │
 │                     │  直接传   │                │
 │                     │  文本)    │                │
 │                     │─────────►│                │
 │                     │          │ 规则引擎解析    │
 │                     │          │ ├─ 意图: add   │
 │                     │          │ ├─ 物品: 鸡蛋   │
 │                     │          │ ├─ 数量: 1     │
 │                     │          │ ├─ 位置: 冰箱   │
 │                     │          │ └─ 保质期: 无   │
 │                     │          │                │
 │                     │          │ (升级后)       │
 │                     │          │───────────────►│
 │                     │          │   HTTP POST     │
 │                     │          │───────────────►│
 │                     │          │ ◄───────────────│
 │                     │          │                │
 │                     │◄─────────│                │
 │ ◄───────────────────│ 返回结构化 JSON           │
 │                     │          │                │
 │ 预览: 鸡蛋 1个 冰箱  │          │                │
 │  [确认入库]          │          │                │
 │────────────────────►│          │                │
 │                     │ addItem  │                │
 │                     │─────────►│                │
 │                     │          │ 写 items       │
 │                     │          │ 写 transactions │
 │                     │          │ 写 reminders    │
 │                     │◄─────────│                │
 │ ◄───────────────────│ 入库成功  │                │
```

## 数据流设计

```
items (主表)
  │ 1:N
  ├──► transactions (流水)
  │      ├── type: add      ← 入库时自动生成
  │      ├── type: discard  ← 丢弃时自动生成
  │      └── type: adjust   ← 调整时自动生成
  │
  └──► reminders (提醒)
         ├── type: expire-soon  ← 入库时自动生成（提前 3 天）
         └── type: expired      ← 入库时自动生成（过期当天）

locations (字典表)  ←── item.locationPath[]  关联
categories (字典表) ←── item.category + defaultShelfLifeDays
```

## 关键设计决策

### 1. locationPath 存路径数组而非外键

```javascript
// ❌ 这样需要 JOIN 查询
{ locationId: 'loc-003' }

// ✅ 直接存路径数组，前端展示 / 后端模糊匹配都快
{ locationPath: ['家里', '厨房', '冰箱上层'] }
```

### 2. 保质期双轨

```
优先用物品自身 expireAt
  ↓
如果为空 → category.defaultShelfLifeDays + createdAt 动态计算
```

### 3. 云函数返回统一结构

```javascript
// 所有云函数都返回这个格式，前端只用一种解构模式
{
  code: 0,           // 0=成功, 其他=业务错误码
  message: 'ok',     // 人类可读消息
  data: { ... }      // 业务数据
}
```

### 4. 流水保存 itemSnapshot

入库时把当时的物品完整快照存一份到 transactions.itemSnapshot，后续物品被修改 / 删除了，历史流水还能保留当时候的样子。
