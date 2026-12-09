# AI 能力接入指南

## 概览

项目已演进到**家庭级 AI 配置**阶段：家庭管理员可在小程序设置页自主接入 LLM，配置按家庭隔离存储，API Key AES 加密，支持 OpenAI 兼容格式的多种服务商。

| 能力 | MVP 实现 | 生产实现 |
|------|---------|---------|
| 语音 ASR | 前端贴文本（占位） | 微信同声传译 / 腾讯云 ASR |
| 指令解析 (parseVoice) | 规则引擎（正则 + 词典） | **家庭级 LLM 配置自动路由** |
| 图像识别 (parseImage) | ⏳ 未实现 | **家庭级 LLM 配置自动路由** |
| 条码查询 (lookupBarcode) | 内置 Mock 库 + 用户历史 | 开放商品库 / 自建 API |
| OCR（后期） | — | PaddleOCR / 腾讯云 OCR |

---

## 家庭级 AI 配置（当前方案）

### 设计思路

- **配置按家庭隔离**：每个家庭一份 AI 配置，存 `family_ai_config` 集合
- **权限控制**：仅 owner 可修改，所有成员可读
- **Key 安全**：AES-256-CBC 加密存储，读取时返回掩码
- **连通性验证**：内置 aiConfigTest 云函数一键测试

### 使用流程

```
1. owner 在家庭设置页 → AI 配置
2. 填写：服务商 / Base URL / 模型名 / API Key
3. 点击 "测试连接" → aiConfigTest 发起 chat 请求
4. 连接成功后保存 → aiConfigUpdate 加密存储
5. parseVoice / parseImage 自动读取配置调用
```

### 支持的服务商（OpenAI 兼容格式）

| provider | 说明 | base_url 示例 | model_name 示例 |
|----------|------|---------------|----------------|
| zhipu | 智谱 AI | `https://open.bigmodel.cn/api/paas/v4` | `glm-4-flash` |
| qwen | 通义千问 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen-turbo` |
| deepseek | DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` |
| openai | OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |
| openai-compatible | 其他兼容 | 自定义 | 自定义 |

### 云函数依赖

`cloudfunctions/lib.js` 提供加密工具，需在每个 AI 相关云函数中安装 `crypto`（Node.js 内置，无需额外依赖）。

环境变量：

```bash
# 云函数环境变量 → AI_CONFIG_SECRET_KEY
# 用于 AES-256-CBC 加密 API Key
# 生成方式：node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## 安全红线

> **绝对禁止**把 API Key 直接写进代码提交到 Git！

当前方案已解决此问题：

- API Key 只存在 `family_ai_config.api_key` 字段，且是**加密后的密文**
- 前端 `aiConfigGet` 返回的是掩码（如 `sk-abc****xyz`）
- 只有 `parseVoice` / `parseImage` 等内部云函数在运行时解密使用

---

## parseVoice：规则引擎 → 家庭 LLM

### 当前实现

```
text → parseByRules() {
  正则提取意图 / 数量 / 单位 / 保质期 / 位置
  词典匹配物品名
} → 输出 JSON
```

规则引擎覆盖度预估：**60-70%** 常见指令（买了XX、丢了XX、放冰箱两周...）

### 自动路由逻辑（已实现）

parseVoice / parseImage 云函数内部：

```javascript
// 伪代码
const aiConfig = await lib.getFamilyAiConfig(db, familyId)
if (aiConfig) {
  // 调用家庭配置的 LLM
  return await callLLM(aiConfig, text)
} else {
  // 降级到规则引擎
  return parseByRules(text)
}
```

### 手动切换（开发调试用）

如果你想强制用规则引擎或 LLM，可以在 parseVoice 云函数中临时修改：

```javascript
// ======== 强制规则引擎 ========
// const result = await parseByRules(text)

// ======== 强制 LLM ========
// const aiConfig = await lib.getFamilyAiConfig(db, familyId)
// const result = await callLLM(aiConfig, text)
```

### Prompt 设计原则

- **固定返回格式**：用 `response_format: { type: 'json_object' }` 强制
- **给示例**：few-shot prompt 效果更好
- **单位归一化明确**：告诉 LLM 1斤=500g，避免出现 "1斤500g"
- 不要 markdown，不要解释性文字

### 降级策略

```javascript
let parsed
try {
  parsed = await callLLM(aiConfig, text)
  if (!parsed?.item?.name) throw new Error('LLM 返回异常')
} catch (err) {
  console.warn('LLM 失败，降级规则引擎', err.message)
  parsed = parseByRules(text)
}
```

---

## parseImage：多模态 LLM

云函数需要先把云存储里的图片下载到本地临时文件，然后 base64 发给多模态模型。同样读取家庭 AI 配置自动路由。

```javascript
// cloudfunctions/parseImage/index.js（核心流程）
exports.main = async (event) => {
  const { fileID } = event
  const familyId = auth.family._id

  // 1. 下载云存储文件
  const dl = await cloud.downloadFile({ fileID })
  const base64 = fs.readFileSync(dl.tempFilePath, { encoding: 'base64' })

  // 2. 读取家庭 AI 配置
  const aiConfig = await lib.getFamilyAiConfig(db, familyId)

  if (aiConfig) {
    // 3. 调多模态 LLM（使用家庭配置）
    const axios = require('axios')
    const res = await axios.post(
      lib.resolveChatUrl(aiConfig.base_url),
      {
        model: aiConfig.model_name,
        messages: [{
          role: 'user',
          content: [
            { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64}` } },
            { type: 'text', text: PROMPT }
          ]
        }],
        response_format: { type: 'json_object' }
      },
      { headers: { Authorization: `Bearer ${lib.decryptApiKey(aiConfig.api_key)}` } }
    )
    return { code: 0, data: JSON.parse(res.data.choices[0].message.content) }
  } else {
    return lib.fail(400, '请先在家庭设置中配置 AI 服务')
  }
}
```

---

## lookupBarcode：真实商品库

### Mock 条码库（当前）

在 `cloudfunctions/lookupBarcode/index.js` 里维护了一个 `MOCK_BARCODES` 对象，可随时扩展。

### 接入真实条码 API（推荐）

**方案 A：自建库（推荐长期）**

收集自己常买的商品 → 存到云数据库 `barcode_index` collection → lookupBarcode 先查自己的库，再查用户历史，最后才 mock。

**方案 B：用户历史兜底（当前已有）**

`lookupBarcode` 已经会先查 `items` collection 里有没有之前录入过的同条码物品，这条兜底链永远有效。

### 降级链

```
1. 本地 items collection（历史录入）→ 找到就返回
2. Mock 条码库                      → 找到就返回
3. 返回 found: false                → 前端提示用户手动输入
```

---

## 语音 ASR

### MVP 方案

当前语音页面只录音，用户手动粘贴文本测试解析链路。

### 接入微信同声传译 ASR（推荐）

云开发里直接用 `cloud.openapi.serviceMarket.invokeService()` 调用微信提供的同声传译。

### 接入腾讯云 ASR

```javascript
// 云函数里：
const tencentcloud = require('tencentcloud-sdk-nodejs')
const AsrClient = tencentcloud.asr.v20190614.Client

async function doASR(fileID) {
  // 1. 下载云端录音到临时目录
  const dl = await cloud.downloadFile({ fileID })
  const buf = fs.readFileSync(dl.tempFilePath)

  // 2. 调腾讯云 ASR
  const client = new AsrClient({
    credential: {
      secretId: process.env.TENCENT_SECRET_ID,
      secretKey: process.env.TENCENT_SECRET_KEY
    },
    region: 'ap-guangzhou'
  })
  const res = await client.SentenceRecognition({
    EngSerViceType: '16k_zh',
    SourceType: 1,
    VoiceFormat: 'mp3',
    Data: buf.toString('base64')
  })
  return res.Result
}
```

### 完整语音链路

```
前端 Taro.getRecorderManager().start()
    ↓ stop 得到 tempFilePath
Taro.cloud.uploadFile() → 得到 fileID
    ↓
云函数 callFunction('parseVoice', { fileID })
    ↓
云函数内部：downloadFile → ASR → parseVoice 逻辑（读取家庭 AI 配置）
    ↓
返回结构化 JSON
```

---

## 云函数依赖体积控制

| 依赖 | 大小 | 说明 |
|------|------|------|
| `wx-server-sdk` | ~300KB | 必装 |
| `axios` | ~40KB | LLM / API 调用，体积小 |
| `crypto` | 0 | Node.js 内置，AES 加密用 |
| `tencentcloud-sdk-nodejs` | ~几MB | 按需引入，否则会让云函数超限 |

**原则**：每个云函数的 `node_modules` 只装它自己需要的依赖。上传时勾选 "云端安装依赖" 自动处理。

---

## 测试 Mock 数据

本地开发时直接在云函数里 console.log 输入输出，然后：

1. 云开发控制台 → 云函数 → 点击函数名 → 测试
2. 或微信开发者工具右键云函数 → 云端测试
3. 或在小程序里手动调用：
   ```javascript
   const res = await Taro.cloud.callFunction({ name: 'initDB' })
   console.log(res)
   ```
