# 微光慢账（Weiguang Life）

面向支付宝「智能体涌现奖 · 生活好帮手赛道」的温柔个人生活复盘与消费守护 Web 应用：在浏览器本地零上传解析支付宝 / 微信账单，将一整年的流水还原为四季流转、初遇、重逢、留白日历与省心台（自动续费、重复扣款核查与周度预算建议）。

## 核心特性与隐私承诺

- **默认严格零上传（Local-Only by Default）**：默认关闭所有云端 AI 润色与云端审片（`privacyMode = 'local-only'` 且 `allowCloudCurator = false`），账单 CSV/XLSX 仅在浏览器内存中解析，姓名、账号与订单号即读即弃。
- **显式授权的脱敏 AI 增强**：仅当用户主动开启脱敏 AI 模式时，才调用任务白名单接口 `/api/ai/task`（服务端固定系统提示词，前端双向掩码商户/金额/日期并在端侧校验还原）。
- **安全加固的轻量服务端 (`serve-dist.mjs`)**：
  - 禁用开放式 `/api/ai/chat/completions` 透传（返回 `410 Gone`），仅开放 `whisper` / `curate` / `polish` 任务白名单；
  - 默认基于真实 Socket IP 限流（仅在显式设置 `TRUST_PROXY=1` 时信任 `X-Forwarded-For`）并带内存上限淘汰；
  - 强制同源 `Origin` / `Referer` 与 `Sec-Fetch-Site` 校验，附加 CSP / `X-Frame-Options` / `Referrer-Policy` 安全响应头。

## 本地开发与验证

```bash
# 安装依赖
npm install

# 本地开发
npm run dev

# 类型检查与生产构建
npm run build

# 运行安全与核心测试
npm test

# 启动生产静态托管与任务代理
PORT=4175 node serve-dist.mjs
```

### 可选环境变量（`.env.server` 或系统环境变量）

| 变量 | 说明 | 默认值 |
| :--- | :--- | :--- |
| `PORT` / `PORTS` | 监听端口（支持逗号分隔多端口） | `4175` |
| `DASHSCOPE_API_KEY` | 阿里云百炼（通义千问）API Key（不填则自动纯本地降级） | 空 |
| `DASHSCOPE_MODEL` | 对话与深度总结主模型 | `qwen-plus` |
| `DASHSCOPE_FAST_MODEL` | 结构化 JSON（首屏导演初读 / 工具规划）极速模型 | `qwen-flash` |
| `DASHSCOPE_FALLBACK_MODEL` | 备用兜底模型 | `qwen-flash` |
| `TRUST_PROXY` | 位于反向代理后时设为 `1` 以读取 `X-Forwarded-For` | `0` |
| `ALLOWED_ORIGINS` | 额外允许的同源白名单（逗号分隔） | 空（默认校验 `Host`） |

## 生产部署建议

正式面向用户开放时，请务必在 `serve-dist.mjs` 前挂载 HTTPS 反向代理（如 Nginx / Caddy + Let's Encrypt 域名证书），不要在明文 HTTP 下要求用户导入财务账单。
