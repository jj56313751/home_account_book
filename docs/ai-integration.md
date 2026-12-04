# AI 能力接入指南

## 概览

MVP 阶段 AI 能力用 **Mock / 规则引擎** 实现，目的是让全链路先跑通。

生产环境需要替换为真实服务。以下是接入方案 + Mock → 真实 的切换方法。

| 能力 | MVP 实现 | 生产替换 |
|------|---------|---------|
| 语音 ASR | 前端贴文本（占位） | 微信同声传译 / 腾讯云 ASR / 阿里云 ASR |
| 指令解析 (parseVoice) | 规则引擎（正则 + 词典） | LLM：智谱/通义千问/GPT-4o-mini |
| 图像识别 (parseImage) | ⏳ 未实现 | 智谱 GLM-4V / 通义千问 VL / GPT-4o |
| 条码查询 (lookupBarcode) | 内置 Mock 库 + 用户历史 | 开放商品库 / 开放百度百科 / 自建 API |
| OCR（后期） | — | PaddleOCR / 腾讯云 OCR |

---

## 🔐 安全红线

> **绝对禁止**把 API Key 直接写进代码提交到 Git！

✅ 正确做法：存云开发环境变量

```javascript
// cloudfunctions/parseVoice/index.js
// 在云函数里这样读：
const ZHIPU_API_KEY = process.env.ZHIPU_API_KEY
```

设置环境变量的方法：
- 云开发控制台 → 云函数 → 选择函数 → 配置 → 环境变量
- 或者在 `package.json` 的 `config` 里配（见 sendReminder 的 templateId）

---

## 1. parseVoice：规则引擎 → 真实 LLM

### 当前实现

```
text → parseByRules() {
  正则提取意图 / 数量 / 单位 / 保质期 / 位置
  词典匹配物品名
} → 输出 JSON
```

规则引擎覆盖度预估：**60-70%** 常见指令（买了XX、丢了XX、放冰箱两周...）

### 升级到 LLM

**步骤**：

1. 云函数里加 axios 依赖
```bash
# 在 cloudfunctions/parseVoice/ 下
npm install axios
```

2. 替换 index.js 里的 mockLLMParse

```javascript
// ======== 替换这段 ========
// 原来：
function mockLLMParse(text) { return parseByRules(text) }

// 替换为：
async function callZhipu(text) {
  const axios = require('axios')
  const API_KEY = process.env.ZHIPU_API_KEY
  const PROMPT = `你是一个家庭物资台账助手，请从用户指令中提取结构化信息。
返回严格的 JSON（不要 markdown，不要解释）：
{
  "intent": "add" 或 "discard",
  "item": {
    "name": "物品名称",
    "quantity": 数字,
    "unit": "个/包/g/ml/盒",
    "locationPath": ["家里", "厨房", "冰箱上层"] 或 [],
    "shelfLifeDays": 数字 或 null  // 识别不到就 null
  }
}
单位归一化规则：1盒=1，1包=1，1瓶=1；1斤=500g；默认单位"个"。
位置关键词映射：冰箱→家里/厨房/冰箱上层，冷冻→家里/厨房/冷冻室，橱柜→家里/厨房/橱柜，厨房→家里/厨房。

用户指令："""${text}"""`

  const res = await axios.post(
    'https://open.bigmodel.cn/api/paas/v4/chat/completions',
    {
      model: 'glm-4-flash',
      messages: [{ role: 'user', content: PROMPT }],
      temperature: 0.1,
      response_format: { type: 'json_object' }
    },
    { headers: { Authorization: `Bearer ${API_KEY}` }, timeout: 8000 }
  )

  const content = res.data.choices[0].message.content
  return JSON.parse(content)
}
```

3. 主函数里调用

```javascript
// 在 exports.main 里把 mockLLMParse(text) 改成：
const result = await callZhipu(text)
// 如果 LLM 挂了，自动降级到规则引擎：
const parsed = result || parseByRules(text)
```

### Prompt 设计原则

- ✅ **固定返回格式**：用 `response_format: { type: 'json_object' }` 强制
- ✅ **给示例**：few-shot prompt 效果更好
- ✅ **单位归一化明确**：告诉 LLM 1斤=500g，避免出现 "1斤500g"
- ❌ 不要 markdown，不要解释性文字

### 降级策略

```javascript
let parsed
try {
  parsed = await callLLM(text)
  if (!parsed?.item?.name) throw new Error('LLM 返回异常')
} catch (err) {
  console.warn('LLM 失败，降级规则引擎', err.message)
  parsed = parseByRules(text)
}
```

---

## 2. parseImage：多模态 LLM（MVP 暂未实现）

云函数需要先把云存储里的图片下载到本地临时文件，然后 base64 发给多模态模型。

```javascript
// cloudfunctions/parseImage/index.js（草稿）
exports.main = async (event) => {
  const { fileID } = event
  // 1. 下载云存储文件
  const dl = await cloud.downloadFile({ fileID })
  const base64 = fs.readFileSync(dl.tempFilePath, { encoding: 'base64' })

  // 2. 调多模态 LLM
  const res = await axios.post(
    'https://open.bigmodel.cn/api/paas/v4/chat/completions',
    {
      model: 'glm-4v-flash',
      messages: [{
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64}` } },
          { type: 'text', text: prompt }
        ]
      }],
      response_format: { type: 'json_object' }
    }
  )
  return { code: 0, data: JSON.parse(res.data.choices[0].message.content) }
}
```

---

## 3. lookupBarcode：真实商品库

### Mock 条码库（当前）

在 `cloudfunctions/lookupBarcode/index.js` 里维护了一个 `MOCK_BARCODES` 对象，可随时扩展。

### 接入真实条码 API（推荐）

**方案 A：开放商品库**

```javascript
// cloudfunctions/lookupBarcode/index.js 扩展
async function callRealBarcodeAPI(code) {
  // 开放商品库 / 商品百科
  const res = await axios.get(`https://api.baike.baidu.com/barcode/${code}`, { timeout: 3000 })
  return res.data
}
```

**方案 B：自建库（推荐长期）**

收集自己常买的商品 → 存到云数据库 `barcode_index` collection → lookupBarcode 先查自己的库，再查 API，最后才 mock。

**方案 C：用户历史兜底（当前已有）**

`lookupBarcode` 已经会先查 `items` collection 里有没有之前录入过的同条码物品，**这条兜底链永远有效**。

### 降级链

```
1️⃣ 本地 items collection（历史录入）→ 找到就返回
2️⃣ 外部条码 API                        → 失败降级
3️⃣ Mock 条码库                         → 找到就返回
4️⃣ 返回 found: false                  → 前端提示用户手动输入
```

---

## 4. 语音 ASR

### MVP 方案

当前语音页面只录音，用户**手动粘贴文本**测试解析链路。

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
  const client = new AsrClient({ credential: { secretId, secretKey }, region: 'ap-guangzhou' })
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
云函数内部：downloadFile → ASR → parseVoice 逻辑
    ↓
返回结构化 JSON
```

---

## 云函数依赖体积控制

| 依赖 | 大小 | 说明 |
|------|------|------|
| `wx-server-sdk` | ~300KB | 必装 |
| `axios` | ~40KB | LLM / API 调用，体积小 |
| `tencentcloud-sdk-nodejs` | ~几MB | ⚠️ 按需引入，否则会让云函数超限 |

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
