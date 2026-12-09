# 家庭智能物资台账

> 一个基于 **Taro + React + TypeScript + 微信云开发** 的家庭物资智能管理小程序。
> 语音 / 扫码 / 拍照 三种录入方式，AI 自动结构化物品信息，支持家庭成员多人共用，临期自动提醒。

---

## 核心特性

- **语音录入**：对着小程序说 "买了一盒鸡蛋放冰箱，保质期两周"，自动解析成入库表单
- **扫码入库**：条码识别 + 公开商品库自动匹配商品信息
- **拍照建档**：上传图片自动识别物品（多模态 LLM，后续接入）
- **台账管理**：位置树（家里 > 厨房 > 冰箱上层）+ 品类 + 保质期
- **临期提醒**：到期前 3 天自动推送订阅消息
- **流水追溯**：每一次入库 / 丢弃 / 调整都有完整记录
- **家庭共用**：支持家庭成员多人共用，邀请码快速加入，操作记录带操作者
- **AI 可配置**：家庭管理员可自主接入 LLM（智谱/通义千问/GPT 兼容 API），API Key 加密存储

## 🛠 技术栈

| 层 | 技术 |
|----|------|
| 前端 | Taro 4.3.3 + React 18 + TypeScript + Sass |
| 后端 | 微信云开发（云函数 + 云数据库 + 云存储） |
| AI | 规则引擎（MVP）→ LLM（智谱/通义千问，可切换）|
| 构建 | Webpack 5 |

## 目录结构

```
home_account_book/
├── config/                       # Taro 构建配置
│   ├── index.ts                  # 核心：outputRoot + copy cloudfunctions
│   ├── dev.ts
│   └── prod.ts
├── cloudfunctions/                # 云函数（与 dist 平级，不进 src）
│   ├── initDB/                   # 首次部署初始化位置树、品类和新集合
│   ├── authLogin/                # 微信登录，创建 users 返回家庭信息
│   ├── familyCreate/             # 创建家庭（生成邀请码）
│   ├── familyJoin/               # 邀请码加入家庭
│   ├── familyCurrent/            # 获取当前用户与家庭信息
│   ├── familyInvite/             # 生成/刷新邀请码（仅 owner）
│   ├── familyMembers/            # 家庭成员列表
│   ├── familyLeave/              # 退出家庭（member）
│   ├── familyRemoveMember/       # 移除成员（仅 owner）
│   ├── familyMigrate/            # 旧数据迁移到家庭
│   ├── aiConfigGet/              # 获取家庭 AI 配置（Key 掩码）
│   ├── aiConfigUpdate/           # 更新 AI 配置（Key 加密存储）
│   ├── aiConfigTest/             # 测试 AI 连通性
│   ├── addItem/                  # 入库（写 items + transactions + reminders）
│   ├── discardItem/              # 丢弃
│   ├── adjustItem/               # 调整数量/位置/保质期
│   ├── listItems/                # 台账查询（分页 + 过滤）
│   ├── listMeta/                 # 位置树 + 品类（首页轻量数据）
│   ├── listTransactions/         # 流水列表
│   ├── listReminders/            # 提醒列表
│   ├── parseVoice/               # 语音指令解析（规则引擎，可切换 LLM）
│   ├── parseImage/               # 拍照图像识别（多模态 LLM）
│   ├── lookupBarcode/            # 条码查询
│   ├── getUserInfo/              # 测试云开发连通性
│   └── sendReminder/             # 定时触发器（每天 09:00 扫描临期）
├── src/                          # Taro 源码（编译到 dist/）
│   ├── app.tsx                   # Taro.cloud.init + 家庭/登录状态管理
│   ├── app.config.ts
│   ├── models/                   # TypeScript 数据模型
│   ├── services/                 # 业务服务层（调用云函数）
│   │   ├── itemService.ts        # 台账 CRUD
│   │   ├── metaService.ts        # 位置/品类字典
│   │   ├── reminderService.ts    # 临期提醒
│   │   ├── familyService.ts      # 家庭管理
│   │   └── aiService.ts          # AI 配置
│   ├── utils/cloud/              # 类型安全的云函数调用封装
│   └── pages/                    # 11 个页面
│       ├── login/                # 登录（微信授权）
│       ├── family/               # 创建/加入家庭
│       ├── familySettings/       # 家庭设置（邀请码/成员/AI）
│       ├── index/                # 首页（快捷按钮 + 临期提醒 + 最近入库）
│       ├── scan/                 # 扫码入库
│       ├── voice/                # 语音录入
│       ├── photo/                # 拍照入库
│       ├── ledger/               # 台账列表（可按临期过滤）
│       ├── detail/               # 物品详情 + 历史流水 + 丢弃
│       ├── reminders/            # 临期提醒列表
│       └── transaction/          # 流水历史
├── dist/                         # Taro 编译产物（copy 插件自动同步 cloudfunctions）
├── project.config.json           # miniprogramRoot=dist/ + cloudfunctionRoot=cloudfunctions/
├── README.md
└── docs/
    ├── architecture.md           # 架构图 + 交互链路
    ├── api-cloudfunctions.md      # 各云函数入参出参
    ├── database-schema.md        # 集合字段说明 + 索引建议
    └── ai-integration.md         # Mock → 真实 LLM 切换指南
```

## 🚀 快速开始

### 前置条件

- [ ] Node.js ≥ 18
- [ ] 微信开发者工具
- [ ] 已开通微信云开发，并创建环境（环境 ID 类似 `cloud1-xxxxxxx`）
- [ ] 小程序 AppID

### 1. 安装依赖

```bash
npm install
```

### 2. 修改配置

```bash
# project.config.json — 替换 appid 为你自己的
# src/app.tsx — 替换 CLOUD_ENV_ID 为你的云环境 ID
```

### 3. 首次部署云函数

在微信开发者工具中打开项目根目录，**右键每个云函数 → 上传并部署：云端安装依赖**。

首次需要上传：
1. `initDB`（运行一次，初始化位置树和品类）
2. 其他业务云函数（按需上传）

### 4. 编译运行

```bash
# 开发模式（带 watch）
npm run dev:weapp

# 生产构建
npm run build:weapp
```

在微信开发者工具中打开编译后的项目（根目录即可，`project.config.json` 已经配好 `miniprogramRoot: "dist/"`）。

### 5. 初始化数据库

小程序首次打开会调用 `getUserInfo` 测试云开发连通性。之后手动调用 `initDB` 云函数初始化基础数据：

- 方法 1：在小程序内临时加一个按钮 `Taro.cloud.callFunction({ name: 'initDB' })`
- 方法 2：云开发控制台 → 云函数 → 测试

## 云数据库集合

| 集合 | 用途 |
|------|------|
| `users` | 用户表（微信 openid + 昵称头像） |
| `families` | 家庭表（名称、邀请码、过期时间） |
| `family_members` | 家庭成员（角色 owner/member） |
| `family_ai_config` | 家庭 AI 配置（provider/API Key 加密存储） |
| `items` | 物品台账主表（关联 family_id） |
| `transactions` | 流水（入库/丢弃/调整，关联 family_id） |
| `locations` | 位置树（家里/厨房/冰箱上层...） |
| `categories` | 品类 + 默认保质期 |
| `reminders` | 临期提醒记录 |

> 详细字段说明见 [docs/database-schema.md](docs/database-schema.md)

## 云函数清单

### 认证与家庭管理

| 云函数 | 触发方式 | 职责 |
|--------|---------|------|
| `authLogin` | 前端 | 微信登录，创建/更新 users，返回家庭信息和角色 |
| `familyCreate` | 前端 | 创建家庭，生成唯一邀请码，创建者自动为 owner |
| `familyJoin` | 前端 | 通过邀请码加入家庭（member 角色） |
| `familyCurrent` | 前端 | 获取当前登录用户 + 家庭 + 角色 |
| `familyInvite` | 前端 | 生成/刷新家庭邀请码（仅 owner，默认 7 天有效） |
| `familyMembers` | 前端 | 查询家庭成员列表（昵称、头像、角色、加入时间） |
| `familyLeave` | 前端 | member 主动退出家庭 |
| `familyRemoveMember` | 前端 | owner 移除指定 member |
| `familyMigrate` | 前端 | 将当前用户无主的 items/transactions/reminders 迁移到家庭 |

### AI 配置

| 云函数 | 触发方式 | 职责 |
|--------|---------|------|
| `aiConfigGet` | 前端 | 获取家庭 AI 配置（API Key 返回掩码） |
| `aiConfigUpdate` | 前端 | 更新 AI 配置（API Key 加密存储，仅 owner） |
| `aiConfigTest` | 前端 | 测试 AI 连通性（发起一次 chat 请求验证） |

### 核心业务

| 云函数 | 触发方式 | 职责 |
|--------|---------|------|
| `initDB` | 手动 | 初始化位置树 + 品类 + 创建新集合 |
| `addItem` | 前端 | 入库 -> 写 items + transactions + reminders |
| `discardItem` | 前端 | 丢弃 |
| `adjustItem` | 前端 | 调整数量/位置/保质期 |
| `listItems` | 前端 | 台账分页查询（支持位置/品类/临期过滤） |
| `listMeta` | 前端 | 位置树 + 品类列表（一次请求） |
| `listTransactions` | 前端 | 流水历史 |
| `listReminders` | 前端 | 提醒记录 |
| `parseVoice` | 前端 | 语音指令 -> 结构化入库/丢弃请求 |
| `parseImage` | 前端 | 拍照图片 -> 物品信息识别（多模态 LLM） |
| `lookupBarcode` | 前端 | 条码 -> 商品信息（历史 > Mock 库 > 真实 API） |
| `getUserInfo` | 前端 | 测试云开发连通性 |
| `sendReminder` | **定时触发器** (09:00) | 扫描临期物品 -> 发送订阅消息 |

> 详细入参出参见 [docs/api-cloudfunctions.md](docs/api-cloudfunctions.md)

## 架构说明

```
用户                      微信云开发 (CloudBase)
─────────────             ────────────────────

Taro/React 前端           云函数 (Node.js)
  ↓                      ┌──────────────┐
  ↓ callFunction ──────► │ 认证/家庭管理  │──► users / families / family_members
  ↓                      │ AI 配置       │──► family_ai_config (Key 加密)
  ↓                      │ 台账 CRUD     │──► items / transactions / reminders
  ↓                      │ 字典查询       │──► locations / categories
  ↓                      │ AI 解析       │──► parseVoice / parseImage
  ↓                      └──────┬───────┘
  ↓                             │
  ↓                      云数据库 (MongoDB)
  ↓                             │
  ↓                      定时触发器 sendReminder (每天 09:00)
  ↓                             │
  └─────────────────────────────► 订阅消息推送
```

完整架构图和语音全链路时序见 [docs/architecture.md](docs/architecture.md)

## AI 能力接入

项目已内置**家庭级 AI 配置方案**，家庭管理员可在设置页自主接入 LLM：

- 支持 OpenAI 兼容格式（智谱、通义千问、DeepSeek 等）
- API Key **AES 加密存储**，读取时返回掩码
- 内置连通性测试（aiConfigTest）
- parseVoice / parseImage 读取家庭配置自动路由

> 详细方案见 [docs/ai-integration.md](docs/ai-integration.md)

## 🔔 订阅消息配置

1. 微信公众平台 → 订阅消息 → 创建模板
2. 关键字建议：
   - `thing1`：物品名称
   - `date2`：过期日期
   - `thing3`：提醒类型（已过期 / 即将临期）
3. 把 `templateId` 替换到 `src/services/reminderService.ts` 的 `EXPIRE_TEMPLATE_ID`

## 🏃 开发命令

```bash
npm run dev:weapp       # 开发模式（watch 自动编译）
npm run build:weapp     # 生产构建
npm run build:h5        # H5 网页预览（部分云开发 API 不可用）
```

## 🧪 Mock 条码（lookupBarcode 测试用）

构建内置 Mock 库，用以下条码直接测扫码流程：

| 条码 | 商品 |
|------|------|
| 6928805100138 | 农夫山泉天然水 |
| 6928869310013 | 可口可乐 |
| 6901028089803 | 康师傅红烧牛肉面 |
| 6920208888888 | 乐事薯片 |
| 6901668002563 | 蒙牛特仑苏牛奶 |

👉 真实条码 API 接入见 [docs/ai-integration.md](docs/ai-integration.md)

## 注意事项

1. **云函数体积**：`cloudfunctions/` 放在项目根目录，**绝对不能放到 `src/` 里**，否则会被 Taro 打包
2. **云函数数量上限**：微信云开发一个环境最多 200 个云函数，当前已用 25 个
3. **订阅消息限制**：每个模板每个用户每天只能发一次（需引导用户多次授权）
4. **免费额度**：云函数 40万次/月、数据库 5万次读/天、存储 5GB，MVP 阶段够用
5. **家庭数据隔离**：items/transactions/reminders 都带 family_id，云函数层按家庭过滤

## Roadmap

- [x] MVP：基础台账模型 + 入库/丢弃/调整
- [x] MVP：语音指令解析（规则引擎）
- [x] MVP：扫码入库（Mock 条码库）
- [x] MVP：临期提醒（定时触发器 + 订阅消息）
- [x] 家庭成员多人共用（邀请码 + owner/member 角色）
- [x] 家庭级 AI 配置（加密存储 + 连通性测试 + 多模型支持）
- [x] 拍照图像识别（parseImage 云函数）
- [ ] 真实条码 API 对接
- [ ] 小票 OCR 批量导入
- [ ] 统计面板（本月买了啥、食材损耗）
- [ ] 企业微信机器人推送（订阅消息的备选通道）

## License

MIT
