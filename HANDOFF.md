# 《微光慢账 · 好好生活志》项目交接文档（Handoff）

> **交接日期**：2026-12-02  
> **目标赛事**：支付宝「智能体涌现奖」2026 · **生活好帮手赛道**（个人开发者，主办方：支付宝 / 蚂蚁集团）  
> **在线地址**：http://64.83.34.29/ （备用端口：http://64.83.34.29:3000/ ）  
> **项目目录**：`/home/ai-hacks/weiguang-life`  
> **状态**：MVP 完整开发 + 日系淡彩水彩视觉重塑 + Playwright 多端实拍验收通过 + 已上线运行

---

## 一、产品定位与核心差异化

**一句话定位**：面向“8 小时之外”生活场景的个人慢复盘 Web 应用。以支付宝/微信原生导出的 `.csv` 账单为真实时间底座，彻底告别冰冷的“按月财务报表”，通过 **四季流转、人生第一次、久违重逢、微光小票、轻提醒** 五大温柔生活切面，帮用户安静地看见自己这一年是怎么认真照顾自己的。

### 四条不可破坏的产品铁律
1. **100% 真实不造假**：算法从真实流水中计算零消费日期，绝不编造账单里不存在的经历；零消费安静日只以克制的 **“或许今天消费了晚风，或许正好抬头遇见了晚霞。”** 留白呈现，用户轻点可改写成自己真实的一句话。
2. **隐私零上传优先**：支付宝/微信 CSV 文件 100% 在浏览器内存中本地解码（自动兼容 `GB18030` / `UTF-8`），姓名、对方账号、订单号在解析瞬间丢弃，**原始流水绝不上传服务器**。
3. **默认纯本地静默 + 可选脱敏 AI 润色**：默认处于「纯本地静默模式（0 网络请求）」；开启「温和 AI 润色模式」时，仅向本机服务端代理发送 6 行无名脱敏节律摘要（不含姓名、商户明细、订单号）。
4. **温馨平和无焦虑**：绝不使用刺眼大红警报或说教口吻；「轻提醒」用暮色星月弧形时钟和桌角和纸胶带便签温和提示深夜下单节律与连续自动续费。

---

## 二、系统架构与数据流

```mermaid
flowchart LR
    A["用户输入\n① 2026 示例样本\n② 支付宝/微信 CSV 本地导入\n③ 随手粘贴 / 一句话微光"] --> B["纯前端本地解析引擎\ncsvParser.ts · lifeAnalyzer.ts\nGB18030解码 · 去噪去重 · 零消费日/初遇/重逢/订阅"]
    B --> C{"隐私模式开关"}
    C -->|"纯本地静默（默认）"| D["本地温润语料与规则引擎"]
    C -->|"脱敏 AI 润色"| E["本机 Node 代理 serve-dist.mjs\n/api/ai/chat/completions → OpenCode Go"]
    D --> F["五大日系水彩生活切面 + Canvas 9:16 分享长图"]
    E --> F
```

---

## 三、完整代码与资产目录地图

| 路径 | 职责说明 |
| :--- | :--- |
| `/home/ai-hacks/weiguang-life/PRODUCT.md` | 产品定位、目标人群与隐私铁律文档 |
| `/home/ai-hacks/weiguang-life/DESIGN.md` | 日系淡彩水彩 × 午后书桌视觉与中文排版设计规范 |
| `/home/ai-hacks/weiguang-life/index.html` | 页面入口，引入 `fonts.loli.net` 的 `Noto Serif SC`、`Noto Sans SC`、`IBM Plex Mono` |
| `/home/ai-hacks/weiguang-life/src/index.css` | 茶染宣纸四季色板、CLREQ 中文排版基础、活态漂浮花瓣/银杏/雪花动效、票根/小票/抽屉样式 |
| `/home/ai-hacks/weiguang-life/src/types.ts` | 全量 TypeScript 数据模型定义 |
| `/home/ai-hacks/weiguang-life/src/data/sampleLedger.ts` | 2026 城市独居生活示例账单（含真实通勤基底 + 31 个真实零消费日 + 四季温情记录） |
| `/home/ai-hacks/weiguang-life/src/engine/csvParser.ts` | 纯本地支付宝/微信 CSV 解码解析器（`GB18030`/`UTF-8` 自动切换）+ 随手粘贴文本解析 |
| `/home/ai-hacks/weiguang-life/src/engine/lifeAnalyzer.ts` | 核心分析引擎：四季聚合、真实零消费日打捞、初遇识别、≥45 天久违重逢、周期订阅识别、深夜关怀、小票编排 |
| `/home/ai-hacks/weiguang-life/src/engine/aiCompanion.ts` | 服务端 AI 代理检测、脱敏摘要润色请求、自然语言「一句话随手记」本地解析 |
| `/home/ai-hacks/weiguang-life/src/engine/receiptCanvas.ts` | 原生 Canvas 2D 高清 `900×1600`（9:16）胡桃木书桌热敏小票长图生成器 |
| `/home/ai-hacks/weiguang-life/src/components/SeasonalAtmosphere.tsx` | 全局流动光影与随季节切换的漂浮花瓣 / 日光微尘 / 银杏叶 / 雪花层 |
| `/home/ai-hacks/weiguang-life/src/components/DeskHeader.tsx` | 顶部悬浮报头、数据来源与隐私徽标、五切面导航栏（375px 无裁切适配） |
| `/home/ai-hacks/weiguang-life/src/components/SeasonsView.tsx` | **切面 1 · 四季**：沉浸式水彩画幅 Hero、四季切换器、温暖卡片与可原地改写的零消费留白笺 |
| `/home/ai-hacks/weiguang-life/src/components/FirstTimesView.tsx` | **切面 2 · 第一次**：带微型水彩邮票与票齿的初遇纪念票根，支持翻看与手写背面手记 |
| `/home/ai-hacks/weiguang-life/src/components/ReunionsView.tsx` | **切面 3 · 久违重逢**：老街木门水彩画幅 + 双季渐变 SVG 弯曲时间弧线 |
| `/home/ai-hacks/weiguang-life/src/components/ReceiptView.tsx` | **切面 4 · 微光小票**：胡桃木书桌实景台 + 慢速热敏吐纸动画 + 沿虚线撕下保存长图 |
| `/home/ai-hacks/weiguang-life/src/components/GentleCareView.tsx` | **切面 5 · 轻提醒**：暮色与夜归星月弧形时钟 + 桌角和纸胶带花束便签 + 一句话随手记 |
| `/home/ai-hacks/weiguang-life/src/components/IntakeDrawer.tsx` | 书桌抽屉：记一缕微光 / 导入支付宝微信 CSV（含 6 步导出指引）/ 隐私模式双开关与一键清空 |
| `/home/ai-hacks/weiguang-life/public/art/*.jpg` | 6 幅统一定制日系淡彩水彩插画（`season-spring/summer/autumn/winter`、`desk-receipt-bg`、`reunion-shop-scene`，单张 152–312 KB） |
| `/home/ai-hacks/weiguang-life/serve-dist.mjs` | 零依赖 Node 静态托管 + OpenCode Go AI 代理服务端（带 Gzip 压缩、30 req/min 限流、32KB 体积限制） |

---

## 四、线上运行环境、端口与运维手册

### 1. 服务器端口现状（严禁误杀邻居服务）
| 端口 | 所属服务 | 说明 |
| :---: | :--- | :--- |
| **`80`** | **本项目 `weiguang-life`** | `node /home/ai-hacks/weiguang-life/serve-dist.mjs`（主公网入口 `http://64.83.34.29/`） |
| **`3000`** | **本项目 `weiguang-life`** | 同进程备用公网入口 `http://64.83.34.29:3000/` |
| `8080` | 宿主机其他项目 | `python3`（保留未动，请勿关闭） |
| `4173` | 宿主机其他项目 | `node`（保留未动，请勿关闭） |

> **历史项目保留**：原初版项目保留在 `/home/ai-hacks/shiguang-zhimengji`（已推送至 `https://github.com/baijl9924/shiguang-zhimengji`），未做删除。

### 2. AI 服务端代理密钥配置（安全约定）
- `serve-dist.mjs` 优先读取 `/home/ai-hacks/weiguang-life/.env.server`，若不存在则自动回退读取 `/home/ai-hacks/shiguang-zhimengji/.env.server`（文件权限 `600`，已被 `.gitignore` 忽略）。
- 如需让 `weiguang-life` 完全独立于旧目录，可单独创建 `/home/ai-hacks/weiguang-life/.env.server`（权限 `chmod 600`），写入：
  ```bash
  OPENCODE_API_KEY=<你的 OpenCode Go Key>
  OPENCODE_BASE_URL=https://opencode.ai/inference/go/openai/v1
  OPENCODE_MODEL=glm-5.3-flash
  OPENCODE_FALLBACK_MODEL=mimo-v2.6-flash
  ```
- **安全提醒**：切勿将 `.env.server` 提交到 Git，切勿把密钥写入 `src/` 或前端环境变量。
- **已知上游说明**：`deepseek-v4.1-flash` 受当前 OpenCode 账号区域隐私设置限制，生产默认使用实测畅通的 `glm-5.3-flash`（兜底 `mimo-v2.6-flash`）。

### 3. 日常构建、热更新与重启命令
```bash
# 1. 修改代码后重新打包（serve-dist.mjs 直读 dist/，打包即自动热更新上线，无需重启进程）
cd /home/ai-hacks/weiguang-life
npm run build

# 2. 本地开发调试（HMR 热重载）
npm run dev

# 3. 如有重启线上服务需求（示例）
PORTS=80,3000 node /home/ai-hacks/weiguang-life/serve-dist.mjs

# 4. 线上健康检查
curl -I http://127.0.0.1:80/
curl -s http://127.0.0.1:80/api/ai/status
```

---

## 五、质量与验收记录

1. **构建与静态审计**：
   - `npm run build` 0 报错（入口 JS `247.29 kB` / Gzip `80.12 kB`，CSS `42.66 kB` / Gzip `9.14 kB`）。
   - `/root/.agents/skills/impeccable/scripts/impeccable detect --json src/` 返回 `[]`（0 警告）。
   - 源码与 `dist/` 密钥泄露检查 `CLEAN`，全局 `0` 处 `transition-all`。
2. **Playwright 端到端与多端实拍**：
   - 验收脚本位置：`/root/.gemini/antigravity/brain/e0bba5ce-3288-4942-933c-eaf1dfd5e504/scratch/verify_weiguang.py`
   - 运行命令：`uv run --with playwright python3 /root/.gemini/antigravity/brain/e0bba5ce-3288-4942-933c-eaf1dfd5e504/scratch/verify_weiguang.py`
   - 已验证项：1440×900 桌面端与 375×812 移动端零横向溢出、0 控制台/页面报错、四季切换与零消费日原地改写、初遇票根与重逢双季弧线、热敏小票出纸与 9:16 PNG 下载（`1,029,682 bytes`）、真实 `GB18030` 编码支付宝 CSV 本地解析。
3. **本机全局 Skill 当前配置**（`/root/.gemini/config/skills/`）：
   - **已保留 / 新装**：`apply-chinese-typesetting`（W3C CLREQ 中文排版）、`warm-editorial-motion`（专属中文纸媒与氛围动效）、`github-deep-research`、`impeccable`、`web-design-guidelines`、`vercel-react-best-practices`、`webapp-testing`、`brainstorming` 等。
   - **已卸载**：`animate`、`emil-design-eng`、`improve-animations`。

---

## 六、待办与推荐下一步（交接清单）

- [ ] **Git 初始化与推送新仓库**：`/home/ai-hacks/weiguang-life` 尚未执行 `git init`；如需开源或归档，建议在 GitHub 账号 `baijl9924` 下新建仓库 `weiguang-life` 并推送（切记确认 `.env.server` 不在提交内）。
- [ ] **独立复制 `.env.server`**：如未来要删除旧目录 `/home/ai-hacks/shiguang-zhimengji`，请先将 `.env.server` 复制一份到 `/home/ai-hacks/weiguang-life/.env.server`（`chmod 600`）。
- [ ] **生产进程守护（可选）**：当前服务运行在后台会话进程中；若计划长期挂机参赛，建议配置 `systemd` 服务或 `pm2` 实现服务器重启后自动拉起。
- [ ] **HTTPS 域名（参赛加分项）**：支付宝内嵌/分享链接对 HTTPS 更友好；如有闲置域名，配一层 Nginx/Caddy 反代到本机 `3000` 端口即可获得自动 HTTPS，且在支付宝里打开不报“不安全”提示。
- [ ] **参赛报名提交**：在支付宝内对「阿宝」发送 **“智能体涌现奖”** 进入报名页，选择 **「生活好帮手」赛道**，提交公网访问 URL，并附上 3 张核心截图（四季水彩画卷、胡桃木书桌 9:16 微光小票、暮色星月弧轻提醒）。
