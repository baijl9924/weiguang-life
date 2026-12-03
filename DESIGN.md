---
name: 微光慢账 · 2026 年度生活放映
description: Full-Screen 8-Scene Makoto-Shinkai Cinema Annual Film (100dvh 全屏八镜年度生活放映) — turning local-only annual bills into an immersive Story-paced personal movie screening with ambient felt piano, rolling numbers, and a 9:16 collectible movie-poster receipt.
colors:
  cinema-void: "#0C0914"
  velvet-ground: "#150F21"
  velvet-surface: "#1B1429"
  glass-smoke: "#120D1E"
  gold-bright: "#FCE8BA"
  gold-foil: "#F2C46D"
  gold-deep: "#C58F3E"
  ink-primary: "#FFF9EE"
  ink-secondary: "#EFE3D0"
  ink-muted: "#C6B8A4"
  ink-on-gold: "#1A1106"
  badge-crimson: "#6D1B30"
  badge-sapphire: "#164672"
  badge-emerald: "#155C4B"
  persona-plum: "#7A2038"
  spring-accent: "#43C59E"
  summer-accent: "#49B6F2"
  autumn-accent: "#F48453"
  winter-accent: "#84B0FF"
  receipt-paper: "#FCF7EC"
  receipt-ink: "#241D1A"
  receipt-muted: "#5A5046"
  seal-vermilion: "#A62434"
typography:
  hero-year:
    fontFamily: "Noto Serif SC, Source Han Serif SC, Songti SC, Georgia, serif"
    fontSize: "9.25rem"
    fontWeight: 700
    lineHeight: 1.0
    letterSpacing: "0.04em"
  display:
    fontFamily: "Noto Serif SC, Source Han Serif SC, Songti SC, Georgia, serif"
    fontSize: "3.75rem"
    fontWeight: 700
    lineHeight: 1.24
    letterSpacing: "0.04em"
  headline:
    fontFamily: "Noto Serif SC, Source Han Serif SC, Songti SC, Georgia, serif"
    fontSize: "2.5rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "0.04em"
  title:
    fontFamily: "Noto Serif SC, Source Han Serif SC, Songti SC, Georgia, serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.02em"
  body:
    fontFamily: "Noto Sans SC, PingFang SC, Hiragino Sans GB, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.8
    letterSpacing: "0em"
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, monospace"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: "0em"
rounded:
  seal: "5px"
  badge: "6px"
  card-sm: "12px"
  card: "16px"
  drawer: "24px"
  pill: "9999px"
spacing:
  xs: "8px"
  sm: "16px"
  md: "24px"
  lg: "32px"
  xl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.gold-foil}"
    textColor: "{colors.ink-on-gold}"
    rounded: "{rounded.pill}"
    padding: "14px 28px"
  button-glass:
    backgroundColor: "{colors.glass-smoke}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.pill}"
    padding: "14px 24px"
  cinema-glass-card:
    backgroundColor: "{colors.glass-smoke}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.card}"
    padding: "24px 28px"
  persona-badge:
    backgroundColor: "{colors.persona-plum}"
    textColor: "{colors.gold-bright}"
    rounded: "{rounded.pill}"
    padding: "6px 16px"
  receipt-ticket:
    backgroundColor: "{colors.receipt-paper}"
    textColor: "{colors.receipt-ink}"
    rounded: "0px"
    padding: "20px 24px"
---

# Design System: 微光慢账 · 2026 年度生活放映

## Overview

**Creative North Star: "Full-Screen 8-Scene Annual Cinema (全屏八镜新海诚风年度生活放映)"**

微光慢账不是传统的多页滚动网站，也不是低饱和米白博客，而是一部参考网易云音乐年度报告、B站年度报告、支付宝年度账单与开源标杆（WeFlow、gitstory-2025）节奏打造的 **100dvh 全屏八镜个人年度生活电影**。

整座应用彻底移除厚重顶部导航栏与杂乱卡片墙，每屏只讲述 **一个** 情绪高光镜头：顶部 8 段 Story 进度条与极简浮空 HUD（旋转黑胶 Web Audio 钢琴配乐、自动连播开关、零上传承诺与金色导账单按钮），右侧竖向章节锚点，底部轻巧上一镜/下一镜切换；支持滚轮、触屏上滑、键盘方向键与点击平滑切镜，配合 8 幅新海诚 / 吉卜力质感浓彩发光无字电影原画与缓慢推镜（Ken Burns + 轻视差），并在终幕切回暖光胡桃木放映书桌，生成一张可保存分享的 9:16 锯齿热敏年度电影海报。

**Key Characteristics:**
- **一镜一情绪的 100dvh 全屏放映架构**：片头 → 四季 → 留白 → 初遇 → 重逢 → 夜灯 → 片名 → 海报，共 8 镜逐拍揭晓；原始四季完整交易明细收纳在按需滑出的毛玻璃手账抽屉（`SeasonLedgerSheet`），保持主舞台绝对纯粹。
- **电影声画一体**：内置零外部音频依赖的 Web Audio 温暖弱音钢琴和弦伴奏与轻切镜钟音（`cinemaAudio.ts`），配合缓动滚动数字（`RollingNumber`）与 4 拍电影字幕错峰入场。
- **动态年度电影片名与主角签**：完全基于真实账单特征确定性生成专属片名（如《晚风、烟花与重逢》）与年度主角签（如「慢热生活收藏家」），同步印入终幕海报。
- **真实克制与零上传铁律**：零消费安静日全部真实算得，以温和“或许……”留白并支持原位改写；支付宝 / 微信 CSV（GB18030 / UTF-8）100% 浏览器内存解析，原始明细绝不上传。

## Colors

色板围绕 **深暮电影暗幕 + 香槟金片名高光 + 半透明深紫熏黑毛玻璃 + 终幕暖白热敏纸面** 构建，所有文字在原画柔光压暗（radial scrim）与磨砂卡上保持清晰高对比（≥ 4.5:1）。

### Primary
- **Champagne Gold Bright (`gold-bright`, `#FCE8BA`)**：片头巨型年份 `2026`、年度片名、大号滚动数字与当前激活胶囊高亮色。
- **Gold Foil (`gold-foil`, `#F2C46D`)**：主行动按钮纵向金属光泽渐变中段（`#FCE3A1 → #EEB854 → #D99B38`）、Story 进度条与焦点环。
- **Vermilion Cinema Seal (`seal-vermilion`, `#A62434`)**：左上角「微光慢账」朱砂方印、热敏海报上的 `¥0.00` 留白金额与终幕「好好生活」倾斜双线印章。

### Secondary
- **Seasonal Light Accents (`spring-accent` `#43C59E`, `summer-accent` `#49B6F2`, `autumn-accent` `#F48453`, `winter-accent` `#84B0FF`)**：用于「久违重逢」双季跨度发光弧、「深夜亮灯」暮色节律弧与订阅松绑后的松绿反馈。
- **Poster Summary Badges (`badge-crimson` `#6D1B30`, `badge-sapphire` `#164672`, `badge-emerald` `#155C4B`)**：终幕热敏长票顶部三枚宝石色年度统计胶囊。
- **Persona Plum (`persona-plum`, `#7A2038`)**：第 7 镜高潮页「年度主角签」毛玻璃徽章底色。

### Neutral
- **Cinema Void & Glass Smoke (`cinema-void` `#0C0914`, `glass-smoke` `#120D1E`)**：全屏舞台底幕与 `rgba(18, 13, 30, 0.72)` 熏黑毛玻璃卡片基底，绝不使用死黑 `#000000`。
- **Warm Ivory Inks (`ink-primary` `#FFF9EE`, `ink-secondary` `#EFE3D0`, `ink-muted` `#C6B8A4`)**：暗幕上的暖象牙三阶字色，配合 `cinema-title-shadow` 柔光投影确保画幕可读性。
- **Thermal Ivory Paper (`receipt-paper` `#FCF7EC`, `receipt-ink` `#241D1A`, `receipt-muted` `#5A5046`)**：终幕热敏长票专属暖白纸面与高对比深褐墨色（~7.2:1）。

### Named Rules
- **The Full-Bleed Luminous Scrim Rule.** 电影原画必须铺满整块 `100dvh` 银幕，文字压暗仅采用居中径向柔光渐变，保留四周画作光影层次，绝不堆叠黑块框死画面。
- **The One-Focus-Per-Scene Rule.** 每一镜只承载一个核心情绪数据与至多一块半透明毛玻璃主卡，所有次级明细和导入流程收纳进右侧滑出抽屉。

## Typography

- **Display & Title Font:** `Noto Serif SC`（回退 `Source Han Serif SC`, `Songti SC`, `Georgia`, `serif`）
- **Body Font:** `Noto Sans SC`（回退 `PingFang SC`, `Hiragino Sans GB`, `system-ui`, `sans-serif`）
- **Data / Time / Price Font:** `JetBrains Mono`（配合 `tabular-nums`）

### Hierarchy
- **Hero Year & Key Figures** (`700`, `78px`–`148px`, `line-height: 1`, `tabular-nums`)：片头 `2026` 与留白 `31 天`、初遇 `6 个`、重逢 `319 天` 巨型衬线滚动数。
- **Scene Title & Film Name** (`700`, `clamp(23px, 6.8vw, 60px)` / `28px`–`56px`, `line-height: 1.24`)：四季标题与第 7 镜动态片名《晚风、烟花与重逢》。
- **Narrative Subtitle & Quotes** (`400`, `15px`–`21px`, `line-height: 1.8`–`1.85`)：严格执行 W3C CLREQ 中文排版，禁止拆词断句、禁止行首孤标点与末行单字孤字（DOM 短语分行 + Canvas `wrapLines` 双重禁则）。
- **HTML Arc & Mono Data** (`500`, `11px`–`18px`, `tabular-nums`)：光弧节点文字与时间标尺统一采用 HTML 渲染（移动端不低于 `11px`），杜绝 SVG 缩放导致小屏字号缩水。

### Named Rules
- **The Serif Hero Numeral Rule.** 片头年份与年度情绪主数字一律使用衬线展示体配 `tabular-nums`，绝不用等宽体破坏电影片头气场。
- **The HTML-Over-SVG-Text Rule.** 响应式曲线/时间弧内的文字标签一律用定位 HTML 或下方 HTML 标尺渲染，禁止把 11–13px 文本写死在大 `viewBox` SVG 里导致 375px 移动端缩成不可读小字。

## Layout

- **Full-Screen Stage (`100dvh`, `overflow: hidden`)**：桌面端 `1440×900` 与移动端 `375×812` 全 8 镜严格贴合单屏高度，零横向溢出（`scrollWidth <= clientWidth`）。
- **Floating Minimal Chrome (`CinemaChrome`)**：顶部 8 段可点击 Story 进度条 + 左上朱砂印与镜号 + 右上黑胶配乐/自动连播/零上传/导账单按钮；右侧 `md+` 竖向 `ChapterDots`；底部轻盈上一镜/下一镜切换胶囊。
- **Graceful Scroll Delegation (`data-scrollable-scene="true"`)**：仅在第 6 镜手机端订阅列表与第 8 镜小屏海报容错容器内启用受控局部滚动，且自动暂停切镜手势拦截。

## Elevation & Depth

采用 **全幅实景光影层次 + 1px 烫金细边毛玻璃 + 焦点物理投影** 三级深度：电影原画作为底层银幕，熏黑磨砂卡（`cinema-glass-card`）用 `backdrop-filter: blur(18px)` 与 `rgba(252, 232, 186, 0.24)` 细边浮于画面之上；仅主行动金钮与终幕热敏长票使用实体暖光/深暗投影建立视觉锚点。

## Shapes

- **玻璃叙事卡**：`16px` 圆角（`rounded-2xl`）。
- **所有控制胶囊与按钮**：全圆角（`9999px`）。
- **热敏电影海报长票**：顶部锐角镶嵌四季剧照横幅，底部独立 `.receipt-serrated-bottom` 锯齿撕边（与 Canvas `900×1600` 导出海报完全同构）。
- **品牌印章**：`5px` 微圆角朱砂方印；CSV 导入区采用 `16px` 虚线烫金投递框。

## Components

### Story Progress & Floating HUD (`CinemaChrome`)
- 顶部 8 段进度条支持任意跳镜，自动连播模式下当前段平滑推进；黑胶图标在开启 Web Audio 钢琴声后匀速旋转，遵循 `prefers-reduced-motion`。

### Full-Bleed Cinema Backdrop & Ken Burns Motion
- 8 幅原画全部通过 `impeccable embed-prompt` 写入 provenance 元数据；缓慢 22s 推镜配合轻量鼠标视差（检测到 `prefers-reduced-motion: reduce` 时自动停用视差、滚动动画与入场位移）。

### Luminous Optical Arcs (Scenes 4 & 5)
- 「久违重逢」双季跨度发光弧与「深夜亮灯」18:00–02:00 夜归星月弧均采用发光 SVG 渐变轨迹配合 HTML 清晰标尺/徽章，确保 375px 与 1440px 双端清晰锐利。

### Slide-Over Sheets (`SeasonLedgerSheet` & `IntakeDrawer`)
- 右侧毛玻璃抽屉按需承载四季完整流水（含星标「记为初遇」）与本地 CSV 拖入 / 文本粘入 / 隐私双模式切换，关闭时自动解锁主舞台切镜交互。

### Collectible 9:16 Finale Poster (`CinemaScenes` Scene 7 & `receiptCanvas.ts`)
- 实时 DOM 预览与纯前端 Canvas 2D `900×1600` 高清 PNG 导出保持视觉同构：动态片名、年度主角签、3 枚年度汇总徽章、5 条真实微光与 `¥0.00` 亲手补记（含 CLREQ 禁则防孤字）、温润寄语与倾斜朱砂「好好生活」方印。

## Do's and Don'ts

### Do:
- **Do** 严格维持一镜一情绪的全屏 `100dvh` 电影节奏，把完整流水明细和表单收进滑出抽屉。
- **Do** 遵守 W3C CLREQ 中文排版：DOM 使用自然短语断行，Canvas `wrapLines` 落实行首标点禁则与末行防单字孤字。
- **Do** 尊重 `prefers-reduced-motion: reduce`：停用 Ken Burns 推镜、鼠标视差、数字滚动与黑胶旋转。
- **Do** 始终如实表述隐私能力（`账单零上传` / `默认不向 AI 发送请求`），零消费安静日坚持用“或许……”呈现并可改写。

### Don't:
- **Don't** 退回传统多页滚动卡片墙或素净米白博客风格，也不要添加红色超支警告或冷硬财务 KPI 仪表盘。
- **Don't** 在代码中使用 `transition: all` / `transition-all`、渐变文字、标题上方英文眉题（kicker）、单侧色条或大 `viewBox` SVG 内的极小标签文字。
- **Don't** 上传原始账单明细至任何后端接口或编造未发生在流水中的消费经历。
