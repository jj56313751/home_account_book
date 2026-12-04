# 家庭智能物资台账 MVP 实施计划

## 现状调研

- **技术栈**：Taro 4.3.3 + React 18 + TypeScript + Sass
- **云开发**：已接入，环境 ID `cloud1-d2grsk1u83955b69a`
- **已有模块**：
  - `cloudfunctions/getUserInfo/` — 示例云函数
  - `src/utils/cloud/` — 类型安全的云函数调用封装（`CloudFunctionResponse<T>` 通用响应）
  - `src/pages/index/` — 首页，显示云开发初始化状态和用户信息
  - `config/index.ts` — 已配置 `copy.patterns` 复制 cloudfunctions、`alias` 路径别名

## 云数据库集合设计

| 集合 | 用途 | 关键字段 |
|------|------|---------|
| `items` | 物品台账主表 | `_id`, `name`, `category`, `barcode`, `quantity`, `unit`, `locationPath[]`, `expireAt`, `defaultShelfLife`, `image`, `ownerOpenid`, `createdAt`, `updatedAt`, `status`(active/discarded) |
| `transactions` | 流水表 | `_id`, `type`(add/discard/adjust), `itemId`, `itemSnapshot{}`, `quantity`, `reason`, `operatorOpenid`, `createdAt` |
| `locations` | 位置树 | `_id`, `name`, `parentId`, `path[]`, `sort` |
| `family_members` | 家庭成员 | `_id`, `openid`, `nickname`, `avatar`, `role`(owner/member), `joinedAt` |
| `reminders` | 提醒记录 | `_id`, `itemId`, `itemName`, `type`(expire/expire-soon), `notifyAt`, `status`(pending/sent), `templateId`, `createdAt` |
| `categories` | 品类 & 默认保质期 | `_id`, `name`, `defaultShelfLifeDays`, `icon` |

## 文件与模块变更清单

### 新增云函数（`cloudfunctions/`）

| 云函数 | 职责 |
|--------|------|
| `initDB` | 首次部署初始化：创建位置树、品类、默认保质期数据 |
| `addItem` | 入库：接收物品结构体 → 写 items → 写 transactions(add) → 生成提醒 |
| `discardItem` | 丢弃：更新 items status → 写 transactions(discard) |
| `adjustItem` | 调整数量/位置/保质期 |
| `listItems` | 分页查询台账（支持按位置、品类、临期过滤） |
| `parseVoice` | 语音指令解析：云函数内部调用微信 ASR 或接收前端转好的文本 → 调用 LLM 解析成入库/丢弃结构体 |
| `parseImage` | 图像识别：接收图片 fileID → 下载 → 调用多模态 LLM → 结构化输出物品信息 |
| `lookupBarcode` | 条码查询：调用公开商品 API（如开放商品库）返回商品名/品类/默认保质期 |
| `sendReminder` | 定时触发：扫描临期物品 → 发送订阅消息 |
| `listLocations` | 返回位置树 |
| `listCategories` | 返回品类列表 |

> **LLM 调用方式**：云函数内用 `axios` 调用智谱/通义千问 API，使用云开发密钥保存在环境变量（`cloud.getEnv()`）。MVP 阶段可先用 mock 返回稳定 JSON 格式，后续替换。

### 新增前端文件（`src/`）

```
src/
├── models/                          # 数据模型 TypeScript 定义
│   ├── item.ts                      # Item, Transaction, Location, Category
│   └── index.ts
├── services/                        # 业务服务层（调用云函数）
│   ├── itemService.ts               # 入库/丢弃/查询/调整
│   ├── locationService.ts           # 位置 CRUD
│   ├── categoryService.ts           # 品类
│   ├── aiService.ts                 # parseVoice/parseImage/lookupBarcode 封装
│   ├── reminderService.ts           # 提醒管理 + 订阅消息授权
│   └── index.ts
├── pages/
│   ├── index/                       # ⭐ 重构：三个快捷按钮【扫码】【拍照】【语音】+ 临期提醒卡片 + 最近流水
│   ├── scan/                        # 扫码入库：wx.scanCode → lookupBarcode → 表单预填
│   ├── photo/                       # 拍照入库：chooseImage → uploadFile → parseImage → 表单
│   ├── voice/                       # 语音入库：RecorderManager → cloud ASR → parseVoice → 预览确认
│   ├── ledger/                      # 台账列表：按位置树展示所有物品
│   ├── detail/                      # 物品详情：当前信息 + 历史流水 + 丢弃按钮
│   ├── reminders/                   # 临期提醒列表
│   └── transaction/                 # 流水历史
├── components/                      # 复用组件
│   ├── QuickActionButton/
│   ├── ItemCard/
│   ├── LocationPicker/
│   ├── ShelfLifePicker/
│   └── ConfirmDialog/
├── utils/
│   └── cloud/                       # 已有，扩展各云函数类型定义
│       ├── index.ts                 # 扩展各业务云函数的类型安全调用
│       └── types.ts                 # 已有，扩展 Item/Category/Location 等
└── app.config.ts                    # 新增页面路由
```

### 配置变更

| 文件 | 变更 |
|------|------|
| `src/app.config.ts` | pages 增加 7 个新页面路由 |
| `project.config.json` | `miniprogramRoot`/`cloudfunctionRoot` 不变，更新 `libVersion` 到最新 |
| 云开发控制台 | 创建上述 6 个集合，开启云函数、定时触发器、订阅消息 |

### 新增文档（根目录 `docs/`）

| 文件 | 内容 |
|------|------|
| `README.md` | 项目简介、技术栈、架构图、快速开始、目录结构 |
| `docs/architecture.md` | 整体架构：前端 / 云函数 / 云数据库 / AI 能力层交互图 |
| `docs/api-cloudfunctions.md` | 各云函数入参出参定义表 |
| `docs/database-schema.md` | 集合字段详细说明 + 索引建议 |
| `docs/ai-integration.md` | LLM/ASR/OCR/Barcode 接入方案与 Mock 降级策略 |
| `docs/voice-flow.md` | 语音指令全链路时序图 |

## 实现步骤（依赖顺序）

### Phase 1 — 基础设施 & 数据模型
1. 定义 `src/models/` 数据模型（Item/Transaction/Location/Category/FamilyMember）
2. 扩展 `src/utils/cloud/types.ts`，为每个新云函数补充 `Input/Output` 接口
3. 更新 `src/app.config.ts`，注册所有页面路由
4. 更新 `.gitignore`（已完成）
5. 编写 README 和 docs 架构文档骨架

### Phase 2 — 云函数 + 数据库层
6. **`initDB`** 云函数：初始化位置树（家里/厨房/冰箱上层/冰箱下层/橱柜/冷冻室）和品类（绿叶菜/肉类/奶蛋/罐头/零食等 + 默认保质期天数）
7. **`addItem`** 云函数：核心入库逻辑（写入 items + transactions + 自动生成 reminder 记录）
8. **`discardItem`** 云函数：更新 items.status = discarded + transactions.discard
9. **`adjustItem`** 云函数：调整数量、位置、保质期
10. **`listItems`** 云函数：支持按位置、品类、临期状态过滤的分页查询
11. **`listLocations`** / **`listCategories`** 云函数：简单只读查询
12. **`sendReminder`** 云函数 + 定时触发器（每天 09:00 扫描）

### Phase 3 — AI 能力云函数（Mock 优先）
13. **`lookupBarcode`** 云函数：优先调用真实条码 API → 失败则返回 `{ name: '未知商品', category: '其他' }`
14. **`parseVoice`** 云函数：接收文本 → LLM prompt → 返回 `{ intent: 'add'|'discard', item: { name, quantity, unit, location, expireDays } }`。**MVP 可先用规则引擎正则解析 + 模拟 LLM**
15. **`parseImage`** 云函数：下载 fileID → 调多模态 LLM → 结构化输出物品信息
16. 封装 `src/services/aiService.ts` 统一处理 ASR → LLM 链路

### Phase 4 — 前端页面
17. **首页重构** (`pages/index`)：三个快捷按钮 + 临期提醒卡片 + 最近流水
18. **扫码入库** (`pages/scan`)：`wx.scanCode` → `lookupBarcode` → 表单预填 → 确认入库
19. **拍照入库** (`pages/photo`)：`Taro.chooseImage` → `cloud.uploadFile` → `parseImage` → 表单
20. **语音入库** (`pages/voice`)：录音 → ASR → `parseVoice` → 预览弹窗 → 确认
21. **台账列表** (`pages/ledger`) + **物品详情** (`pages/detail`)
22. **临期提醒** (`pages/reminders`) + 订阅消息授权按钮
23. **流水历史** (`pages/transaction`)

### Phase 5 — 组件 + 打磨
24. 抽取复用组件：`QuickActionButton`、`ItemCard`、`LocationPicker`、`ConfirmDialog`
25. 全局 Loading / Toast 封装
26. 表单错误处理 / 空状态 / 网络失败提示
27. 构建验证 + 真机测试清单

### Phase 6 — 文档完善
28. 补充 `docs/api-cloudfunctions.md` 各云函数入参出参表
29. 补充 `docs/database-schema.md` 字段说明 + 索引建议
30. 补充 `docs/ai-integration.md` Mock → 真实 LLM 切换指南

## 关键约束

1. **云函数体积**：`cloudfunctions/` 不要进 `src/`，保持根目录平级；单个云函数 ≤ 10MB
2. **LLM Prompt 工程**：返回值必须是严格的 JSON（禁止 markdown），前端按字段解构，容错兜底
3. **单位归一化**：LLM 层强制输出标准单位（个/包/g/ml），前端显示再换算
4. **位置层级**：`locationPath[]` 存路径数组，如 `['家里', '厨房', '冰箱上层']`，查询时按前缀匹配
5. **保质期双轨**：优先用物品自身 `expireAt`；若为空则用 `category.defaultShelfLifeDays + createdAt` 计算

## 验证

| 项 | 方式 |
|----|------|
| TypeScript 类型检查 | `npm run type-check` |
| 小程序构建通过 | `npm run build:weapp` |
| 云函数格式验证 | 每个云函数上传后测试 `npm install && node -e "require('./index.js')"` |
| 真机流程测试 | 扫码 → 拍照 → 语音 → 台账 → 丢弃 → 提醒 全链路 |
| 边界用例 | 散装物品、无条码物品、语音含歧义指令、LLM 返回解析失败 |

## 风险与应对

| 风险 | 影响 | 应对 |
|------|------|------|
| LLM API Key 泄露 | 安全事故 | 存云开发环境变量 `cloud.getEnv()`；MVP 先用 Mock + 注释说明切换点 |
| 条码 API 覆盖度低 | 扫码识别不准 | 降级为"手动输入"，lookupBarcode 失败时返回空让用户自填 |
| 微信订阅消息需要每次授权 | 体验差 | 首页一键批量授权所有模板；或用企业微信机器人作为备选通知通道 |
| 云开发免费额度不够 | 后期扩容成本 | 流水表只写不删，按月归档；提醒记录 30 天后清理 |
| 语音 ASR 延迟 | 用户体验差 | 前端先弹"录音中"，ASR 完成前禁用按钮；MVP 阶段允许用户直接粘贴文本测试 |
| 云函数数量限制（最多 200 个） | 功能受限 | 合并小函数（如 listLocations + listCategories → meta）；MVP 11 个远低于上限 |
