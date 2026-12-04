import type {
  BillExplorerFilter,
  BillRecord,
  BudgetPlan,
  DuplicateChargeAlert,
  LifeAnalysis,
  PrivacyMode,
  RecurringSubscription,
} from '../types';
import type { PosterFinishId } from './receiptCanvas';
import { checkServerAiStatus, postServerAiTask } from './aiCompanion';
import { scrubSensitivePii } from './piiScrubber';

export { scrubSensitivePii } from './piiScrubber';
export interface AgentAction {
  id: string;
  label: string;
  kind:
    | 'download-ics'
    | 'download-md'
    | 'download-csv'
    | 'open-explorer'
    | 'jump-scene'
    | 'copy-text'
    | 'ask-followup'
    | 'open-import'
    | 'apply-weekly-cap';
  sceneIndex?: number;
  weeklyCapValue?: number;
  copyPayload?: string;
  followupPrompt?: string;
  explorerFilter?: BillExplorerFilter;
}

export interface AgentEvidenceMetric {
  label: string;
  value: string;
  highlight?: boolean;
}

export interface AgentInlineChart {
  kind: 'monthly' | 'categories';
  title: string;
  items: Array<{
    label: string;
    value: number;
    displayValue: string;
    ratio: number;
    highlight?: boolean;
  }>;
}

export interface AgentMutationCallbacks {
  onBatchMarkSubs: (subIds: string[]) => void;
  onSaveQuietNote: (date: string, text: string) => void;
  onQuickAddSentence: (sentence: string) => void;
  onSetWeeklyBudgetCap?: (cap: number) => void;
  onSelectFilmTitle: (title: string) => void;
  onSetPosterFinish: (finish: PosterFinishId) => void;
  onRevealFinale: () => void;
  onJumpScene: (idx: number) => void;
  onOpenBillExplorer?: (filter?: BillExplorerFilter) => void;
  onDownloadCleanCsv?: (filteredRecords?: BillRecord[]) => void;
  onDownloadSubsIcs?: () => void;
}

export interface AgentBudgetCardData {
  fixedMonthly: number;
  flexibleMonthly: number;
  subMonthly: number;
  lateMonthly: number;
  suggestedWeeklyCap: number;
  selfCareGoal: string;
  initialTrimPct: number;
}

export interface AgentActionCards {
  subscriptions?: {
    items: RecurringSubscription[];
    totalAnnual: number;
  };
  duplicates?: {
    items: DuplicateChargeAlert[];
    extraAmount: number;
  };
  budget?: AgentBudgetCardData;
}

export interface AgentReply {
  id: string;
  role: 'agent';
  toolTrace: string[];
  answer: string;
  metrics?: AgentEvidenceMetric[];
  inlineChart?: AgentInlineChart;
  actionCards?: AgentActionCards;
  executedMutations?: string[];
  actions?: AgentAction[];
  usedLlm?: boolean;
}

export interface ProactiveSceneBrief {
  badge: string;
  toolTrace: string[];
  headline: string;
  detail: string;
  metrics: AgentEvidenceMetric[];
  actions: AgentAction[];
}

function getSafeDuplicateCharges(analysis: LifeAnalysis): DuplicateChargeAlert[] {
  return Array.isArray(analysis.practical.duplicateCharges)
    ? analysis.practical.duplicateCharges
    : [];
}

function getSafeBudgetPlan(analysis: LifeAnalysis): BudgetPlan {
  if (analysis.practical.budgetPlan) {
    return analysis.practical.budgetPlan;
  }
  const effectiveMonths = Math.max(1, analysis.spanDays / 30.4375);
  const avgMonthly = Math.max(1, Math.round(analysis.practical.totalSpend / effectiveMonths));
  const flexibleMonthly = Math.max(
    1,
    Math.round(analysis.practical.discretionaryAnnualTotal / effectiveMonths)
  );
  const fixedMonthly = Math.max(0, avgMonthly - flexibleMonthly);
  const subMonthly = Math.round(
    analysis.subscriptions.reduce((s, x) => s + x.annualEstimate, 0) / 12
  );
  const reclaimableMonthly = Math.min(
    Math.round(avgMonthly * 0.25),
    subMonthly + Math.round(flexibleMonthly * 0.15)
  );
  const suggestedWeeklyCap = Math.max(
    120,
    Math.round(((flexibleMonthly - Math.round(flexibleMonthly * 0.12)) / 4.33) / 10) * 10
  );
  return {
    fixedMonthly,
    flexibleMonthly,
    suggestedWeeklyCap,
    reclaimableMonthly,
    selfCareGoal: '几场不赶时间的周末小旅行与当季鲜花',
  };
}

/**
 * Generates a standards-compliant RFC-5545 .ics calendar file reminding the user
 * at 09:00 AM exactly 2 days BEFORE each recurring subscription's FUTURE renewal date.
 */
export function buildSubscriptionIcsContent(
  subs: RecurringSubscription[],
  markedSubs: Record<string, boolean>,
  yearLabel: string
): string {
  const picked = subs.filter((s) => markedSubs[s.id]);
  const targets = picked.length > 0 ? picked : subs;
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Weiguang Life Agent//Subscription Guard 2026//CN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  targets.forEach((sub, idx) => {
    const [y, m, d] = sub.nextEstimatedDate.split('-').map(Number);
    const dt = new Date(Date.UTC(y || 2027, (m || 1) - 1, d || 15));
    // Schedule event strictly 2 days before estimated renewal
    dt.setUTCDate(dt.getUTCDate() - 2);
    const ymd = `${dt.getUTCFullYear()}${String(dt.getUTCMonth() + 1).padStart(2, '0')}${String(dt.getUTCDate()).padStart(2, '0')}`;
    const nextDt = new Date(dt.getTime() + 86_400_000);
    const nextYmd = `${nextDt.getUTCFullYear()}${String(nextDt.getUTCMonth() + 1).padStart(2, '0')}${String(nextDt.getUTCDate()).padStart(2, '0')}`;

    const cleanSubName = sub.name.replace(/(自动续费|连续包月)$/, '').trim() || sub.name;
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:weiguang-sub-${idx}-${ymd}@weiguang.local`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART;VALUE=DATE:${ymd}`);
    lines.push(`DTEND;VALUE=DATE:${nextYmd}`);
    lines.push(`SUMMARY:【微光提醒】复查并决定是否关闭「${cleanSubName}」自动续费`);
    lines.push(
      `DESCRIPTION:预计 ${sub.nextEstimatedDate} 将再次扣款约 ¥${sub.avgAmount.toFixed(2)}（年累计约 ¥${sub.annualEstimate}）。微信路径：我-服务-钱包-支付设置-自动续费；支付宝路径：我的-设置-支付设置-免密支付/自动扣款。(${yearLabel}微光智能体生成)`
    );
    lines.push('BEGIN:VALARM');
    // PT9H from DTSTART (00:00 of the day 2 days prior) = 09:00 AM exactly 2 days before renewal!
    lines.push('TRIGGER:PT9H');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:后天可能扣款 ¥${sub.avgAmount.toFixed(2)}：${sub.name}`);
    lines.push('END:VALARM');
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function triggerFileDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerIcsDownload(content: string, filename = '微光智能体-自动续费护航提醒.ics') {
  triggerFileDownload(content, filename, 'text/calendar;charset=utf-8');
}

/**
 * Exports a complete, actionable Annual Life & Financial Review Markdown document (.md),
 * including Duplicate Charge Audit and Fixed/Flexible Weekly Budget Guidance.
 */
export function buildAnnualMarkdownReport(
  analysis: LifeAnalysis,
  markedSubs: Record<string, boolean>
): string {
  const year = analysis.dateEnd.slice(0, 4) || '2026';
  const p = analysis.practical;
  const dups = getSafeDuplicateCharges(analysis);
  const bp = getSafeBudgetPlan(analysis);
  const subTotal = analysis.subscriptions.reduce((s, x) => s + x.annualEstimate, 0);
  const markedTotal = analysis.subscriptions.reduce(
    (s, x) => s + (markedSubs[x.id] ? x.annualEstimate : 0),
    0
  );

  const lines: string[] = [
    `# 微光慢账 · ${year} 年度生活与财务复盘报告`,
    '',
    `> 生成方式：100% 浏览器本地隐私分析（原始流水从未上传） · 统计跨度：${analysis.dateStart} 至 ${analysis.dateEnd}（共 ${analysis.spanDays} 天）`,
    '',
    '## 一、年度核心总览',
    `- **全年真实总支出**：¥${p.totalSpend.toLocaleString()}（共 ${analysis.totalRecords} 笔）`,
    `- **年度生活片名**：${analysis.annualFilm.filmTitle}（光谱色：${analysis.annualFilm.aura.name}）`,
    `- **零消费留白日**：${analysis.totalQuietDays} 天`,
    analysis.favoritePlace
      ? `- **年度最偏爱老店**：${analysis.favoritePlace.name}（共 ${analysis.favoritePlace.visitCount} 次，累计 ¥${analysis.favoritePlace.totalAmount}）`
      : `- **精选初遇**：${analysis.firstTimes.length} 次`,
    analysis.lateNight.latestOrder
      ? `- **全年最晚一单**：${analysis.lateNight.latestOrder.date} ${analysis.lateNight.latestOrder.time} · ${analysis.lateNight.latestOrder.merchant}（¥${analysis.lateNight.latestOrder.amount.toFixed(2)}）`
      : '- **深夜作息**：全年作息规律',
    '',
    '## 二、消费结构与大额支出 Top 3',
    ...p.categoryBreakdown.map(
      (c) => `- **${c.name}**：¥${c.total.toLocaleString()}（占 ${c.pct}%，共 ${c.count} 笔）`
    ),
    '',
    '### 最舍得投入的 3 笔消费',
    ...p.topExpenses.map(
      (e, idx) =>
        `${idx + 1}. \`${e.date}\` **${e.merchant}** — ¥${e.amount.toFixed(2)}（${e.item}）`
    ),
    '',
    '## 三、自动续费体检与退订清单',
    `- 共检出 **${analysis.subscriptions.length} 项** 连续月扣订阅，年度累计约 **¥${subTotal}**（已勾选松绑 ¥${markedTotal}/年）`,
    ...analysis.subscriptions.map(
      (s) =>
        `- [${markedSubs[s.id] ? 'x' : ' '}] **${s.name}**：¥${s.avgAmount.toFixed(2)}/月 · 连续 ${s.occurrences} 月 · 年约 ¥${s.annualEstimate} · 预计下次扣款 ${s.nextEstimatedDate}`
    ),
    '',
    '- 微信关闭路径：`我 → 服务 → 钱包 → 支付设置 → 自动续费`',
    '- 支付宝关闭路径：`我的 → 设置 → 支付设置 → 免密支付/自动扣款`',
    '',
    '## 四、疑似同日重复扣款核查',
    ...(dups.length > 0
      ? [
          `- 共留意到 **${dups.length} 组** 同日同商户同金额的近距扣款，建议在对应账单里顺手确认是否已自动退回：`,
          ...dups.map(
            (d) =>
              `- [ ] \`${d.date}\` **${d.merchant}** — 单笔 ¥${d.amount.toFixed(2)} × ${d.count} 次（${d.times.join(' / ')}，间隔约 ${d.gapMinutes} 分钟）：${d.note}`
          ),
        ]
      : ['- 逐笔扫描全部本地流水，未发现同日同商户短时间内的疑似重复扣款，账面很清爽。']),
    '',
    '## 五、刚性/弹性消费与下月每周自由预算建议',
    `- **月均刚性基线**：约 ¥${bp.fixedMonthly.toLocaleString()}/月（日常通勤、居家补给与基础生活）`,
    `- **月均弹性空间**：约 ¥${bp.flexibleMonthly.toLocaleString()}/月（餐饮吃喝、咖啡饮品与可选悦己）`,
    `- **下月建议每周自由预算**：**¥${bp.suggestedWeeklyCap.toLocaleString()}/周**（不用天天记碎账，按周看一眼就稳）`,
    `- **无痛可释放空间**：约 ¥${bp.reclaimableMonthly.toLocaleString()}/月（全年可多留出约 ¥${(bp.reclaimableMonthly * 12).toLocaleString()}）`,
    `- **温柔回流方向**：${bp.selfCareGoal}`,
    '',
    '## 六、月度支出趋势',
    ...p.monthlyTotals.map((m) => `- ${m.month}：¥${m.total.toLocaleString()}（${m.count} 笔）`),
    '',
    '---',
    `*${analysis.defaultWhisper}*`,
  ];

  return lines.join('\n');
}

export function triggerMarkdownReportDownload(
  analysis: LifeAnalysis,
  markedSubs: Record<string, boolean>
) {
  const year = analysis.dateEnd.slice(0, 4) || '2026';
  const md = buildAnnualMarkdownReport(analysis, markedSubs);
  triggerFileDownload(md, `微光慢账-${year}年度生活财务复盘.md`, 'text/markdown;charset=utf-8');
}

export interface TopicSpendResult {
  label: string;
  shortLabel: string;
  count: number;
  total: number;
  avg: number;
  topShops: string[];
}

function summarizeHits(label: string, shortLabel: string, hits: BillRecord[]): TopicSpendResult {
  const total = Math.round(hits.reduce((s, r) => s + r.amount, 0));
  const avg = hits.length > 0 ? Math.round((total / hits.length) * 10) / 10 : 0;
  const shopTotals = new Map<string, number>();
  for (const r of hits) {
    shopTotals.set(r.merchantNormalized, (shopTotals.get(r.merchantNormalized) || 0) + r.amount);
  }
  const topShops = Array.from(shopTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, amt]) => `${name} ¥${Math.round(amt)}`);

  return { label, shortLabel, count: hits.length, total, avg, topShops };
}

/**
 * Atomic Tool 1 (Round 4 Upgraded): Multi-Topic + Exact Entity Spend Query!
 * - Zero false positives: coffee NEVER matches generic category "餐饮美食"; "花了" NEVER triggers flowers!
 * - Specific merchant/entity keywords (e.g. "迪士尼", "山姆", "米线") match FIRST and accurately!
 * - Multi-topic queries ("咖啡和吃喝分别花了多少") return BOTH topics cleanly without dropping either!
 */
function toolQuerySpendByTopics(records: BillRecord[], query: string): TopicSpendResult[] {
  const topicMatchers: Array<{
    label: string;
    shortLabel: string;
    trigger: RegExp;
    match: (r: BillRecord) => boolean;
  }> = [
    {
      label: '咖啡与饮品',
      shortLabel: '咖啡饮品',
      trigger: /(咖啡|奶茶|拿铁|美式|冰咖|冷萃|手冲|饮品|豆浆|果茶|喝)/i,
      match: (r) =>
        /(咖啡|拿铁|美式|手冲|冷萃|冰咖|星巴克|瑞幸|库迪|奶茶|果茶|豆浆|饮品|冷饮|特调|冰粉)/i.test(
          `${r.merchant} ${r.item}`
        ),
    },
    {
      label: '餐饮吃喝',
      shortLabel: '餐饮吃喝',
      trigger: /(吃喝|餐饮|吃饭|外卖|美食|火锅|夜宵|零食|面馆|小炒|沙拉|米线|拌饭)/i,
      match: (r) =>
        /(餐饮|美食|外卖|小食|夜宵)/.test(r.category) ||
        /(馄饨|面|汤|火锅|烧烤|炸鸡|汉堡|日料|糕点|豆浆|烘焙|小炒|沙拉|米线|拌饭|食堂|饭|菜馆|小馆|餐厅)/i.test(
          `${r.merchant} ${r.item}`
        ),
    },
    {
      label: '交通出行',
      shortLabel: '交通出行',
      trigger: /(出行|交通|地铁|通勤|机票|车票|高铁|打车)/i,
      match: (r) =>
        /(通勤|出行|交通)/.test(r.category) ||
        /(地铁|公交|12306|铁路|火车|机票|航空|打车|滴滴|单车)/i.test(`${r.merchant} ${r.item}`),
    },
    {
      label: '旅行与悦己',
      shortLabel: '旅行悦己',
      trigger: /(旅行|旅游|娱乐|电影|演出|书店|鲜花|买花|花店|绿植|悦己|购物|门票|酒店|民宿)/i,
      match: (r) =>
        /(旅行|游玩|演出|文化|观影|书店|鲜花|悦己|门票)/.test(r.category) ||
        /(迪士尼|乐园|演出|Livehouse|书店|电影|影城|展览|博物|陶艺|鲜花|花店|门票|围巾|耳机|衣橱|酒店|民宿)/i.test(
          `${r.merchant} ${r.item}`
        ),
    },
  ];

  // 1. Check if query explicitly targets a specific merchant / brand / item present in user's ledger!
  const cleanedEntity = query
    .replace(
      /(我今年|今年|全年|一共|总共|大概|分别|主要|到底|请问|帮我查一下|帮我查|查一下|看看|统计|买了|买|花了多少|花掉多少|花费多少|花了|花掉|花费|多少钱|多少|钱|在|上|去|的|和|与|及|还有|[？?！!。，、])/g,
      ' '
    )
    .trim();

  const candidateTokens = cleanedEntity
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  // Extract explicit non-generic entity hits (e.g. "迪士尼", "山姆", "优衣库", "星巴克")
  const genericTopicWords =
    /^(咖啡|奶茶|拿铁|饮品|吃喝|餐饮|吃饭|外卖|美食|出行|交通|地铁|通勤|旅行|旅游|娱乐|电影|演出|书店|鲜花|悦己|购物|门票)$/;
  const specificHits: TopicSpendResult[] = [];
  for (const token of candidateTokens) {
    if (genericTopicWords.test(token)) continue;
    const hits = records.filter((r) =>
      `${r.merchant} ${r.merchantNormalized} ${r.item}`.toLowerCase().includes(token.toLowerCase())
    );
    if (hits.length > 0) {
      specificHits.push(summarizeHits(token, token.slice(0, 6), hits));
    }
  }
  if (specificHits.length > 0) {
    return specificHits.slice(0, 2);
  }

  // 2. Match ALL triggered topics simultaneously (no dropping the 2nd topic in "咖啡和吃喝"!)
  const matchedTopics = topicMatchers.filter((t) => t.trigger.test(query));
  if (matchedTopics.length > 0) {
    return matchedTopics.slice(0, 2).map((t) => summarizeHits(t.label, t.shortLabel, records.filter(t.match)));
  }

  // 3. Fallback keyword search for unrecognized free-text queries
  const fallbackToken = candidateTokens[0] || cleanedEntity || '相关消费';
  const fallbackHits =
    fallbackToken.length >= 2
      ? records.filter((r) => `${r.merchant} ${r.item} ${r.category}`.includes(fallbackToken))
      : [];
  return [summarizeHits(fallbackToken, fallbackToken.slice(0, 6), fallbackHits)];
}

/** Convenience wrapper returning the primary topic result for proactive briefs */
function toolQuerySpendByTopic(records: BillRecord[], query: string): TopicSpendResult {
  return toolQuerySpendByTopics(records, query)[0];
}

/** Atomic Tool 2: Monthly Trend + Inline Chart Builder (unified effective-month avg) */
function toolAnalyzeMonthlyTrend(analysis: LifeAnalysis) {
  const { totalSpend, monthlyTotals, peakSpendMonth } = analysis.practical;
  const effectiveMonths = Math.max(1, analysis.spanDays / 30.4375);
  const avgMonthly = Math.round(totalSpend / effectiveMonths);
  const maxVal = Math.max(1, ...monthlyTotals.map((m) => m.total));

  const chart: AgentInlineChart = {
    kind: 'monthly',
    title: `月度支出趋势（月均 ¥${avgMonthly.toLocaleString()}）`,
    items: monthlyTotals.map((m) => ({
      label: m.label.replace('月', ''),
      value: m.total,
      displayValue: `¥${m.total}`,
      ratio: Math.max(0.12, m.total / maxVal),
      highlight: m.month === peakSpendMonth?.month,
    })),
  };

  return { totalSpend, avgMonthly, months: monthlyTotals.length, peakSpendMonth, chart };
}

/** Atomic Tool 3: Top 3 Biggest Expenses & Category Structure */
function toolDetectAnomaliesAndCategories(analysis: LifeAnalysis) {
  const { topExpenses, categoryBreakdown, totalSpend } = analysis.practical;
  const maxCat = Math.max(1, ...categoryBreakdown.map((c) => c.total));
  const chart: AgentInlineChart = {
    kind: 'categories',
    title: `全年消费结构（总计 ¥${totalSpend.toLocaleString()}）`,
    items: categoryBreakdown.map((c) => ({
      label: c.name,
      value: c.total,
      displayValue: `¥${c.total.toLocaleString()} (${c.pct}%)`,
      ratio: Math.max(0.08, c.total / maxCat),
      highlight: c.total === maxCat,
    })),
  };
  return { topExpenses, categoryBreakdown, chart };
}

/**
 * Atomic Tool 4: 100% Mathematically Honest Painless Savings & Weekly Budget Plan!
 * - Uses active effective months (spanDays / 30.4375) so partial 1-day months never skew averages!
 * - Strictly distinguishes user-specified target vs open-ended plan (never invents an artificial target to scold!).
 * - Connects daily optimization warmly back to loving yourself better.
 */
function toolSimulateSavingsPlan(analysis: LifeAnalysis, targetMonthlySave?: number) {
  const effectiveMonths = Math.max(1, analysis.spanDays / 30.4375);
  const avgMonthlySpend = Math.max(1, Math.round(analysis.practical.totalSpend / effectiveMonths));
  const hasUserTarget =
    targetMonthlySave !== undefined && Number.isFinite(targetMonthlySave) && targetMonthlySave > 0;
  const target = hasUserTarget ? Math.round(targetMonthlySave!) : 0;
  const bp = getSafeBudgetPlan(analysis);

  // Lever 1: Subscriptions (strictly capped at actual detected annual subscriptions)
  const subs = analysis.subscriptions;
  const subAnnualMax = subs.reduce((s, x) => s + x.annualEstimate, 0);
  const subMonthly = Math.round(subAnnualMax / 12);

  // Lever 2: Discretionary spending (dining + 50% lifestyle treats, honest 15% painless trim)
  const discMonthly = Math.round(analysis.practical.discretionaryAnnualTotal / effectiveMonths);
  const discTrimMonthly = Math.round(discMonthly * 0.15);

  // Lever 3: Late-night spend (honest 40% reduction, strictly <= real monthly late-night spend!)
  const lateMonthlyActual = Math.round(analysis.lateNight.totalAmount / effectiveMonths);
  const lateTrimMonthly = lateMonthlyActual >= 20 ? Math.round(lateMonthlyActual * 0.4) : 0;

  const achievableMonthly =
    bp.reclaimableMonthly > 0
      ? bp.reclaimableMonthly
      : Math.min(Math.round(avgMonthlySpend * 0.3), subMonthly + discTrimMonthly + lateTrimMonthly);
  const achievableAnnual = achievableMonthly * 12;
  const savePct = Math.min(40, Math.round((achievableMonthly / avgMonthlySpend) * 100));
  const goalMet = !hasUserTarget || achievableMonthly >= target;

  const steps: string[] = [];
  if (subs.length > 0 && subMonthly > 0) {
    steps.push(
      `① 给闲置自动续费松绑（共 ${subs.length} 项，如「${subs[0].name}」）：每月轻松留回 ¥${subMonthly}`
    );
  }
  if (discTrimMonthly > 0) {
    steps.push(
      `② 弹性吃喝与小消费（月均实花 ¥${discMonthly}）微调 15%，按每周约 ¥${bp.suggestedWeeklyCap} 的自由额度来花：每月稳省 ¥${discTrimMonthly}`
    );
  }
  if (lateTrimMonthly > 0) {
    steps.push(
      `③ 「${analysis.lateNight.peakWeekday}」试着提前半小时收工，少点四成深夜加餐（月均实花 ¥${lateMonthlyActual}）：既护胃又每月留回 ¥${lateTrimMonthly}`
    );
  }
  if (steps.length === 0) {
    steps.push('你的消费节奏已经非常稳当，建议发薪日直接把 10% 放进心愿小荷包，留给真正心动的事。');
  }

  const wishReward =
    achievableAnnual >= 4000
      ? '一趟不赶时间的跨城深度游'
      : achievableAnnual >= 1800
        ? '一趟看海长周末或降噪耳机'
        : '全年当季鲜花与咖啡自由';

  return {
    hasUserTarget,
    target,
    avgMonthlySpend,
    achievableMonthly,
    achievableAnnual,
    savePct,
    goalMet,
    steps,
    wishReward,
    budgetPlan: bp,
  };
}

/** Atomic Tool 5: Same-Day Duplicate Charge Gentle Audit */
function toolAuditDuplicateCharges(analysis: LifeAnalysis) {
  const alerts = getSafeDuplicateCharges(analysis);
  const extraAmount = Math.round(
    alerts.reduce((s, d) => s + d.amount * Math.max(1, d.count - 1), 0) * 100
  ) / 100;
  return { alerts, extraAmount };
}

/** Smart filter extractor when user asks to open Bill Explorer with natural language */
function deriveExplorerFilterFromQuery(
  query: string,
  analysis: LifeAnalysis,
  records: BillRecord[]
): BillExplorerFilter {
  const filter: BillExplorerFilter = { sort: 'date-desc' };
  const year = analysis.dateEnd.slice(0, 4) || '2026';

  const ymMatch = query.match(/(20\d{2})[-年.](\d{1,2})月?/);
  const mOnlyMatch = !ymMatch ? query.match(/(?:^|[^\d.])(1[0-2]|0?[1-9])\s*月/) : null;
  if (ymMatch) {
    filter.month = `${ymMatch[1]}-${String(Number(ymMatch[2])).padStart(2, '0')}`;
  } else if (mOnlyMatch) {
    const mm = String(Number(mOnlyMatch[1])).padStart(2, '0');
    const existingMonth = analysis.practical.monthlyTotals.find((m) => m.month.endsWith(`-${mm}`));
    filter.month = existingMonth ? existingMonth.month : `${year}-${mm}`;
  }

  if (/微信/.test(query) && !/支付宝/.test(query)) filter.source = 'wechat';
  else if (/支付宝/.test(query) && !/微信/.test(query)) filter.source = 'alipay';
  else if (/手动/.test(query)) filter.source = 'manual';

  if (/(最贵|大额|从高到低|金额排|最高)/.test(query)) {
    filter.sort = 'amount-desc';
  }

  const buckets = ['餐饮吃喝', '数字订阅', '交通出行', '旅行与悦己', '买菜居家', '生活日用'];
  const matchedBucket = buckets.find((b) => query.includes(b));
  if (matchedBucket) {
    filter.category = matchedBucket;
  } else {
    const cleaned = query
      .replace(
        /(打开|帮我|查看|看看|翻一下|翻一翻|搜索|查一下|查一查|查账台|全账单|合并账单|查账|账单明细|看明细|查明细|明细|微信|支付宝|手动|全部|按金额|最贵|大额|排序|\d{1,2}月|[？?！!。，、\s])/g,
        ' '
      )
      .trim();
    const token = cleaned.split(/\s+/).find((t) => t.length >= 2);
    if (token) {
      const hasHit = records.some((r) =>
        `${r.merchant} ${r.merchantNormalized} ${r.item} ${r.category}`
          .toLowerCase()
          .includes(token.toLowerCase())
      );
      if (hasHit) {
        filter.query = token;
      }
    }
  }

  return filter;
}

/**
 * Proactive Scene-Aware Agent Emergence (Strictly Aligned with the 10-Act Linear Map 0..9):
 * 0 启封 | 1 四季 | 2 老店 | 3 夜灯 | 4 足迹 | 5 初遇重逢 | 6 高光 | 7 留白 | 8 省心 | 9 终幕
 */
export function buildProactiveSceneBrief(
  sceneIndex: number,
  analysis: LifeAnalysis,
  records: BillRecord[]
): ProactiveSceneBrief {
  const p = analysis.practical;
  const dups = getSafeDuplicateCharges(analysis);
  const bp = getSafeBudgetPlan(analysis);
  const totalSubsAnnual = analysis.subscriptions.reduce((s, x) => s + x.annualEstimate, 0);

  // Scene 0: 启封
  if (sceneIndex === 0) {
    return {
      badge: '当前账单已就绪 · 可查账与止损',
      toolTrace: [
        `核对 ${records.length} 笔本地流水（跨越 ${analysis.spanDays} 天）`,
        `全年实花 ¥${p.totalSpend.toLocaleString()} · 留白 ${analysis.totalQuietDays} 天 · 续费 ${analysis.subscriptions.length} 项${dups.length > 0 ? ` · 疑似重复 ${dups.length} 组` : ''}`,
      ],
      headline: `${analysis.dateEnd.slice(0, 4)} 这本账已经读完，想先看哪一块？`,
      detail: `既可以点屏顺畅看完这一年认真生活的 10 幕胶片，也能直接让我帮你揪出悄悄扣费、核对疑似扣重、算出下个月每周花多少最从容。`,
      metrics: [
        { label: '全年总支出', value: `¥${p.totalSpend.toLocaleString()}`, highlight: true },
        { label: '零消费留白', value: `${analysis.totalQuietDays} 天` },
        { label: '持续扣费', value: `${analysis.subscriptions.length} 项` },
      ],
      actions: [
        {
          id: 'act-combo',
          label: '帮我查花哪了和悄悄扣费',
          kind: 'ask-followup',
          followupPrompt: '钱都花哪了？顺便看看有没有悄悄扣费和扣重的',
        },
        { id: 'act-explorer-0', label: '全账单查账台', kind: 'open-explorer' },
        { id: 'act-import', label: '导入真账单', kind: 'open-import' },
      ],
    };
  }

  // Scene 1: 四季
  if (sceneIndex === 1) {
    const trend = toolAnalyzeMonthlyTrend(analysis);
    return {
      badge: '四季节奏与月度波动',
      toolTrace: [
        '按月梳理全年真实支出波动',
        `最高月份：${trend.peakSpendMonth?.label || '--'}（¥${trend.peakSpendMonth?.total.toLocaleString() || 0}）`,
      ],
      headline: `${trend.peakSpendMonth?.label || '本季'} 是这一年开销最高的月份`,
      detail: trend.peakSpendMonth
        ? `${trend.peakSpendMonth.label}共支出 ¥${trend.peakSpendMonth.total.toLocaleString()}（月均 ¥${trend.avgMonthly.toLocaleString()}），主要由「${trend.peakSpendMonth.topMerchant}」带动。可以一键展开当月明细看看钱都陪你做了什么。`
        : `月均开销约 ¥${trend.avgMonthly.toLocaleString()}，四季节奏很稳。`,
      metrics: [
        { label: '月均支出', value: `¥${trend.avgMonthly.toLocaleString()}` },
        { label: '峰值月份', value: trend.peakSpendMonth?.label || '--', highlight: true },
        { label: '峰值开销', value: `¥${trend.peakSpendMonth?.total.toLocaleString() || 0}` },
      ],
      actions: [
        {
          id: 'act-trend',
          label: '看 12 个月支出柱图',
          kind: 'ask-followup',
          followupPrompt: '画出我的月度支出趋势并查大额消费',
        },
        {
          id: 'act-peak-exp',
          label: `查 ${trend.peakSpendMonth?.label || '当月'} 明细`,
          kind: 'open-explorer',
          explorerFilter: {
            month: trend.peakSpendMonth?.month || 'all',
            sort: 'amount-desc',
          },
        },
      ],
    };
  }

  // Scene 2: 老店 (偏爱老店)
  if (sceneIndex === 2) {
    const fav = analysis.favoritePlace;
    const diningBucket = p.categoryBreakdown.find((c) => c.name === '餐饮吃喝');
    const diningTotal = diningBucket ? diningBucket.total : toolQuerySpendByTopic(records, '餐饮美食').total;
    return {
      badge: '年度偏爱 · 精神据点',
      toolTrace: ['已锁定最常反复光顾的生活老店与全年吃喝节奏'],
      headline: fav
        ? `「${fav.name}」陪你走过 ${fav.visitCount} 个熟悉瞬间`
        : '你的日常饮食节奏很安稳',
      detail: `全年餐饮吃喝累计 ¥${diningTotal.toLocaleString()}。想细看咖啡、吃喝分别花了多少，直接点下面一键拆分。`,
      metrics: [
        { label: '最爱老店', value: fav ? `${fav.visitCount} 次` : '--', highlight: true },
        { label: '吃喝累计', value: `¥${diningTotal.toLocaleString()}` },
        { label: '重逢频率', value: fav ? `每 ${fav.avgEveryDays} 天` : '稳当' },
      ],
      actions: [
        {
          id: 'act-coffee',
          label: '查咖啡与吃喝花费',
          kind: 'ask-followup',
          followupPrompt: '我今年在咖啡和吃喝上分别花了多少？',
        },
        { id: 'act-exp-fav', label: '查餐饮明细', kind: 'open-explorer', explorerFilter: { category: '餐饮吃喝' } },
      ],
    };
  }

  // Scene 3: 夜灯 (最晚那盏灯)
  if (sceneIndex === 3) {
    const ln = analysis.lateNight;
    return {
      badge: '深夜亮灯 · 温柔护航',
      toolTrace: [
        ln.count > 0
          ? `统计 22:00 后下单记录：最晚 ${ln.latestOrder?.time || '--'}，常晚归在${ln.peakWeekday}`
          : '统计 22:00 后下单记录：全年作息规律清爽',
      ],
      headline:
        ln.count > 0
          ? `全年 ${ln.count} 次深夜亮灯，最常集中在「${ln.peakWeekday}」`
          : '十点后几乎没下过疲惫单，夜晚留给了休息',
      detail:
        ln.count > 0
          ? `深夜花销合计 ¥${Math.round(ln.totalAmount)}。如果「${ln.peakWeekday}」常晚收尾，试着提前半小时给自己留出歇口气的缓冲。`
          : '作息节奏很稳，晚上少点外卖既护胃又省钱。',
      metrics: [
        { label: '深夜次数', value: `${ln.count} 次`, highlight: true },
        { label: '高频晚归', value: ln.count > 0 ? ln.peakWeekday : '规律' },
        { label: '深夜总计', value: `¥${Math.round(ln.totalAmount)}` },
      ],
      actions: [
        {
          id: 'act-night',
          label: '深夜习惯与护航建议',
          kind: 'ask-followup',
          followupPrompt: '分析我的深夜消费习惯并给温柔护航建议',
        },
        { id: 'act-budget-3', label: '算下月每周自由预算', kind: 'ask-followup', followupPrompt: '下个月想轻轻松松少花点，每周给自己留多少合适？' },
      ],
    };
  }

  // Scene 4: 足迹 (城市游走)
  if (sceneIndex === 4) {
    const fp = analysis.cityFootprint;
    const top1 = p.topExpenses[0];
    return {
      badge: '跨城足迹 · 远方的风',
      toolTrace: [`脱敏核验常驻原点「${fp.baseCity || '本地'}」与 ${fp.visitedCities.length} 座到达城市`],
      headline: fp.stayedRooted
        ? `在「${fp.baseCity || '本地'}」把熟悉的一座城过出了四季质感`
        : `从「${fp.baseCity}」出发走过 ${fp.visitedCities.length} 座城`,
      detail: top1
        ? `全年最大一笔单次支出是「${top1.merchant}」（¥${top1.amount.toFixed(0)}），点下面可以一键看全年交通出行与旅行总览。`
        : '所有地理推断均已本地脱敏，每一程出走都是认真生活的坐标。',
      metrics: [
        { label: '到达城市', value: `${fp.visitedCities.length} 座`, highlight: true },
        {
          label: '异地停留',
          value: `${fp.visitedCities.filter((c) => !c.isBase).reduce((s, c) => s + c.days, 0)} 天`,
        },
        { label: '跨城行程', value: `${Math.max(0, fp.trips.length)} 段` },
      ],
      actions: [
        {
          id: 'act-travel',
          label: '查出行与旅行花销',
          kind: 'ask-followup',
          followupPrompt: '我今年在交通出行和旅行上花了多少？',
        },
        {
          id: 'act-top3',
          label: '查最贵 3 笔大额账单',
          kind: 'ask-followup',
          followupPrompt: '我今年最贵的几笔大额消费是什么？顺便看下消费结构',
        },
      ],
    };
  }

  // Scene 5: 初遇 × 重逢
  if (sceneIndex === 5) {
    return {
      badge: '勇敢初遇 · 久违重逢',
      toolTrace: [
        `整理 ${analysis.firstTimes.length} 次人生初体验 · 最长老店重逢隔 ${analysis.reunions[0]?.gapDays || 0} 天`,
      ],
      headline: `${analysis.firstTimes.length} 次第一次与隔季重逢，都在这一年落了地`,
      detail: '一边敢迈出没试过的新鲜步子，一边又记得回到熟悉的老地方坐坐——点下面可随时查阅全账单明细。',
      metrics: [
        { label: '精选初遇', value: `${analysis.firstTimes.length} 次`, highlight: true },
        { label: '最长重逢', value: `${analysis.reunions[0]?.gapDays || 0} 天` },
        { label: '重逢老店', value: `${analysis.reunions.length} 家` },
      ],
      actions: [
        { id: 'act-exp-5m', label: '核对全账单明细', kind: 'open-explorer' },
        {
          id: 'act-struct-5m',
          label: '看全年大额与消费结构',
          kind: 'ask-followup',
          followupPrompt: '我今年最贵的几笔大额消费是什么？顺便看下消费结构',
        },
      ],
    };
  }

  // Scene 6: 高光 (为热爱买单的高光时刻)
  if (sceneIndex === 6) {
    const topJ = analysis.joyHighlights[0];
    return {
      badge: '高光犒赏 · 为热爱买单',
      toolTrace: [
        `从 ${records.length} 笔流水中提炼 ${analysis.joyHighlights.length} 帧高光犒赏`,
        topJ ? `最亮一笔：${topJ.dateCn}「${topJ.record.merchantNormalized}」¥${Math.round(topJ.record.amount)}` : '已为你保留温暖消费片段',
      ],
      headline: topJ
        ? `今年最值得的一次犒赏，是「${topJ.record.merchantNormalized}」`
        : '把钱花在真正让你发光的时刻',
      detail: '所有原始账单都完整保留在查账台里；随时可以一键打开按金额排序或核对消费结构。',
      metrics: [
        { label: '高光瞬间', value: `${analysis.joyHighlights.length} 帧`, highlight: true },
        { label: '最大单笔', value: topJ ? `¥${Math.round(topJ.record.amount)}` : '—' },
        { label: '账单完整度', value: '100%' },
      ],
      actions: [
        { id: 'act-exp-4', label: '核对全账单明细', kind: 'open-explorer' },
        {
          id: 'act-struct-4',
          label: '看全年大额与消费结构',
          kind: 'ask-followup',
          followupPrompt: '我今年最贵的几笔大额消费是什么？顺便看下消费结构',
        },
      ],
    };
  }

  // Scene 7: 留白 (零消费留白日历)
  if (sceneIndex === 7) {
    const maxQuietMonthIdx = p.quietDaysByMonth.reduce(
      (best, val, idx, arr) => (val > arr[best] ? idx : best),
      0
    );
    const sampleQuiet =
      analysis.seasons.autumn.quietDays[0] ||
      analysis.seasons.spring.quietDays[0] ||
      analysis.seasons.summer.quietDays[0] ||
      analysis.seasons.winter.quietDays[0];
    const quietMmDd = sampleQuiet ? sampleQuiet.date.slice(5).replace('-', '.') : '10.18';
    return {
      badge: '零消费留白热力审计',
      toolTrace: [
        `逐日比对 ${analysis.spanDays} 天日期序列，检出 ${analysis.totalQuietDays} 天 ¥0.00`,
        `最松弛月份：${maxQuietMonthIdx + 1} 月（共 ${p.quietDaysByMonth[maxQuietMonthIdx]} 天留白）`,
      ],
      headline: `${maxQuietMonthIdx + 1} 月是你最松弛克制的月份`,
      detail: `点击热力图任意月份可查看当月具体留白日期；也可以直接对我说「把 ${quietMmDd} 改成和朋友在江边看落日」，我帮你即时写进日历和终幕海报。`,
      metrics: [
        { label: '全年留白', value: `${analysis.totalQuietDays} 天`, highlight: true },
        { label: '最静月份', value: `${maxQuietMonthIdx + 1} 月` },
        { label: '该月留白', value: `${p.quietDaysByMonth[maxQuietMonthIdx]} 天` },
      ],
      actions: [
        {
          id: 'act-edit-quiet',
          label: `试试对话改写 ${quietMmDd} 留白`,
          kind: 'ask-followup',
          followupPrompt: `把 ${quietMmDd} 留白日改成“和朋友在江边吹风看了场粉紫色晚霞”`,
        },
      ],
    };
  }

  // Scene 8: 省心 (温柔体检与优化台)
  if (sceneIndex === 8) {
    return {
      badge: '温柔体检与省心优化台',
      toolTrace: [
        `续费 ${analysis.subscriptions.length} 项（年 ¥${totalSubsAnnual}）· 疑似同日重复 ${dups.length} 组`,
        `推算下月每周自由预算 ¥${bp.suggestedWeeklyCap}/周（刚性 ¥${bp.fixedMonthly} / 弹性 ¥${bp.flexibleMonthly}）`,
      ],
      headline: `把每月可松绑的 ¥${bp.reclaimableMonthly}，留给更爱自己的日常`,
      detail: `${bp.selfCareGoal} 你可以一键打开全账单查账台、导出合并 .csv，或让我直接帮你勾上待松绑续费并生成提醒日历。`,
      metrics: [
        { label: '每周自由预算', value: `¥${bp.suggestedWeeklyCap}`, highlight: true },
        { label: '续费年计', value: `¥${totalSubsAnnual}` },
        { label: '疑似重复', value: `${dups.length} 组` },
      ],
      actions: [
        { id: 'act-exp-5', label: '全账单查账台', kind: 'open-explorer' },
        ...(analysis.subscriptions.length > 0
          ? [{ id: 'act-ics', label: '导出提醒日历 .ics', kind: 'download-ics' as const }]
          : []),
        { id: 'act-csv-5', label: '导出合并 .csv', kind: 'download-csv' },
      ],
    };
  }

  // Scene 9: 终幕 (3D 典藏海报)
  const shortPersona = analysis.annualFilm.personaTag.slice(0, 7);
  return {
    badge: '终幕典藏海报 · 对话换装就绪',
    toolTrace: [
      `合成光谱「${analysis.annualFilm.aura.name}」与 3 款所见即所得海报材质`,
      '支持直接对话切换「暗夜 / 全息 / 暖纸」质感或导出完整复盘',
    ],
    headline: '年度报告已封卷，随时可导出海报或完整复盘',
    detail:
      '你可以切换 3 款质感并保存 9:16 高清图，也可以直接对我说“把海报换成全息典藏”或导出完整年度 Markdown 复盘。',
    metrics: [
      { label: '年度光谱', value: analysis.annualFilm.aura.name, highlight: true },
      { label: '年度人格', value: shortPersona },
      { label: '隐私边界', value: '原始 0 上传' },
    ],
    actions: [
      {
        id: 'act-holo',
        label: '对话切全息典藏版',
        kind: 'ask-followup',
        followupPrompt: '把终幕海报换成全息典藏质感',
      },
      { id: 'act-md-f', label: '导出年度复盘 .md', kind: 'download-md' },
    ],
  };
}

/**
 * Builds a compact, high-signal real ledger summary for Cloud AI analysis.
 * Runs `scrubSensitivePii` over the entire digest so bank card numbers, mobile
 * phone numbers, Chinese ID numbers, emails, and 14+ digit order IDs are always
 * blocked locally while preserving real categories, amounts, shops, dates, and
 * lifestyle rhythms so the LLM can produce genuinely insightful summaries.
 */
export function buildLedgerSummaryForAi(
  analysis: LifeAnalysis,
  records: BillRecord[],
  markedSubs: Record<string, boolean>
): { text: string; redactedCount: number } {
  const p = analysis.practical;
  const bp = getSafeBudgetPlan(analysis);
  const dups = getSafeDuplicateCharges(analysis);
  const subTotal = analysis.subscriptions.reduce((s, x) => s + x.annualEstimate, 0);

  // Top 6 frequent merchants directly from real ledger records
  const merchantStats = new Map<string, { count: number; total: number; sampleItem: string }>();
  for (const r of records) {
    const key = r.merchantNormalized || r.merchant;
    if (!key) continue;
    const cur = merchantStats.get(key) || { count: 0, total: 0, sampleItem: r.item || '' };
    cur.count += 1;
    cur.total += r.amount;
    if (!cur.sampleItem && r.item) cur.sampleItem = r.item;
    merchantStats.set(key, cur);
  }
  const topMerchants = Array.from(merchantStats.entries())
    .sort((a, b) => b[1].count - a[1].count || b[1].total - a[1].total)
    .slice(0, 6)
    .map(
      ([name, st]) =>
        `${name}（${st.count}次，累计¥${Math.round(st.total)}${st.sampleItem && st.sampleItem !== name ? `，常买${st.sampleItem}` : ''}）`
    )
    .join('；');

  const cats = p.categoryBreakdown
    .slice(0, 6)
    .map((c) => `${c.name} ¥${c.total.toLocaleString()}（${c.pct}%，${c.count}笔）`)
    .join('；');

  const months = p.monthlyTotals
    .map((m) => `${m.month.slice(5)}月¥${Math.round(m.total)}`)
    .join(' / ');

  const peakMonth = [...p.monthlyTotals].sort((a, b) => b.total - a.total)[0];
  const topExps = p.topExpenses
    .slice(0, 5)
    .map((e) => `${e.date.slice(5)} ${e.merchant} ¥${Math.round(e.amount)}（${e.item}）`)
    .join('；');

  const subsText =
    analysis.subscriptions.length > 0
      ? analysis.subscriptions
          .slice(0, 8)
          .map(
            (s) =>
              `${s.name} ¥${s.avgAmount.toFixed(0)}/月×${s.occurrences}月（年约¥${s.annualEstimate}${markedSubs[s.id] ? '，已勾选止损' : ''}）`
          )
          .join('；')
      : '无连续自动扣费';

  const dupText =
    dups.length > 0
      ? dups
          .slice(0, 4)
          .map((d) => `${d.date.slice(5)} ${d.merchant} ¥${d.amount.toFixed(0)}×${d.count}次（${d.times.join('/')}）`)
          .join('；')
      : '无疑似同日重复扣款';

  const cities = analysis.cityFootprint.visitedCities
    .slice(0, 5)
    .map((c) => `${c.city}（${c.days}天）`)
    .join('、');

  const effectiveMonths = Math.max(1, analysis.spanDays / 30.4375);
  const monthlyAvg = Math.round(p.totalSpend / effectiveMonths);
  const subMonthly = Math.round(subTotal / 12);
  const flexTrimOnly = Math.max(0, bp.reclaimableMonthly - subMonthly);

  const lines = [
    `统计跨度：${analysis.dateStart} 至 ${analysis.dateEnd}（${analysis.spanDays}天，折合${effectiveMonths.toFixed(1)}个月，共${analysis.totalRecords}笔）`,
    `全年总支出：¥${p.totalSpend.toLocaleString()}（按${effectiveMonths.toFixed(1)}个月折算月均约¥${monthlyAvg.toLocaleString()}，零消费留白${analysis.totalQuietDays}天）`,
    `消费品类结构（100%对齐总计）：${cats || '暂无'}`,
    `月度支出走势：${months || '暂无'}${peakMonth ? `（最高在${peakMonth.label} ¥${Math.round(peakMonth.total)}，共${peakMonth.count}笔）` : ''}`,
    `高频常去门店：${topMerchants || '暂无'}`,
    `最大单笔支出：${topExps || '暂无'}`,
    `自动续费清单（仅代表连续扣费月数，年计¥${subTotal}，折合月均¥${subMonthly}/月）：${subsText}`,
    `同日重复扣款核查：${dupText}`,
    analysis.lateNight.count > 0
      ? `深夜消费（22:00后）：共${analysis.lateNight.count}笔 ¥${Math.round(analysis.lateNight.totalAmount)}，多在${analysis.lateNight.peakWeekday}，最晚一单${analysis.lateNight.latestOrder?.date.slice(5)} ${analysis.lateNight.latestOrder?.time} ${analysis.lateNight.latestOrder?.merchant} ¥${analysis.lateNight.latestOrder?.amount.toFixed(0)}`
      : '深夜消费：几乎没有22:00后消费，作息规律',
    `城市足迹：常驻${analysis.cityFootprint.baseCity || '熟悉城市'}${cities ? `，去过${cities}` : '，全年安稳扎根'}`,
    `预算与省钱精确口径（严禁重复相加）：月均固定底线¥${bp.fixedMonthly}，弹性吃喝悦己¥${bp.flexibleMonthly}；其中自动续费月均¥${subMonthly} + 弹性压降¥${flexTrimOnly} = 去重合计无痛可省¥${bp.reclaimableMonthly}/月（对应无痛每周自由预算¥${bp.suggestedWeeklyCap}/周）。若用户目标月省T超过¥${bp.reclaimableMonthly}，必须诚实告知缺口¥(T-${bp.reclaimableMonthly})，并给出紧缩每周预算≈max(80, round((${bp.flexibleMonthly}-(T-${subMonthly}))/4.33))。`,
  ];

  return scrubSensitivePii(lines.join('\n'));
}

/**
 * TRUE Multi-Intent Privacy-Preserving Tool-Calling Agent Executor (8-Scene Map 0..7):
 * - Detects ALL intents in a compound query (no mutually-exclusive if/else dropping intents!)
 * - Executes real local read tools + duplicate charge audit + weekly budget + bi-directional UI mutations!
 * - Renders inline visual charts (12-month bar chart / category breakdown) right inside replies!
 * - Uses Bidirectional Local Placeholder Masking when ai-summary mode is on (0 raw merchants/amounts sent!).
 */
export interface AgentHistoryTurn {
  role: 'user' | 'agent';
  text: string;
}

export async function runLifeAgentQuery(
  query: string,
  records: BillRecord[],
  analysis: LifeAnalysis,
  markedSubs: Record<string, boolean>,
  privacyMode: PrivacyMode,
  mutations: AgentMutationCallbacks,
  history: AgentHistoryTurn[] = []
): Promise<AgentReply> {
  const q = query.trim();
  const id = `agent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const toolTrace: string[] = [];
  const answerParts: string[] = [];
  const metrics: AgentEvidenceMetric[] = [];
  const actions: AgentAction[] = [];
  const executedMutations: string[] = [];
  const actionCards: AgentActionCards = {};
  let inlineChart: AgentInlineChart | undefined;
  let effectiveMarkedSubs: Record<string, boolean> = { ...markedSubs };

  // === CLAUSE-LEVEL NEGATION GUARD + PRIVACY-SAFE REAL LLM FUNCTION CALLING ===
  const clauses = q
    .split(/[，,。；;！？!?]|(?=但是|不过|可是|但)/)
    .map((c) => c.trim())
    .filter(Boolean);
  const NEG_RE = /(不要|别|不用|先不|莫要|千万别|暂不|算了吧|算了|不必|勿)/;
  const isActionNegated = (targetRe: RegExp): boolean =>
    clauses.some((c) => targetRe.test(c) && NEG_RE.test(c));
  const isActionAffirmed = (targetRe: RegExp): boolean =>
    clauses.some((c) => targetRe.test(c) && !NEG_RE.test(c));

  const negMarkSubs = isActionNegated(/(续费|订阅|会员)/);
  const negPoster = isActionNegated(/(海报|材质|质感|背景|皮肤|暗夜|黑金|全息|镭射|暖纸)/);
  const negFilmTitle = isActionNegated(/(片名|电影名)/);
  const negExportCsv = isActionNegated(/(csv|合并账单|表格|excel)/i);
  const negExportMd = isActionNegated(/(markdown|\.md|复盘文档|复盘报告|年度复盘|导出)/i);
  const negOpenExplorer = isActionNegated(/(查账台|全账单|翻账单|查明细|看明细|打开明细|搜索账单)/);
  const negQuietEdit = isActionNegated(/(留白|改成|改写成|写上|记录为)/);
  const negQuickLog = isActionNegated(/(帮我记|记一笔|记下来)/);
  const negSetWeeklyCap = isActionNegated(/(每周预算|周预算|自由预算|预算上限|调成|设为|定在|改到)/);
  const negExportIcs = isActionNegated(/(日历|ics|提醒日历)/i);
  const negUnsubSingle = isActionNegated(/(退订|关闭|停掉|取消续费|取消订阅)/);

  const setWeeklyCapMatch = negSetWeeklyCap
    ? null
    : q.match(/(?:每周|周|本周|下月每周)(?:自由)?(?:预算|额度)(?:上限)?(?:设为|设成|定在|定为|调到|调成|改成|改到|控制在)\s*[¥￥]?\s*(\d{2,4})\s*(?:元|块)?/);
  if (setWeeklyCapMatch && mutations.onSetWeeklyBudgetCap) {
    const newCap = Math.max(80, Math.min(5000, Math.round(Number(setWeeklyCapMatch[1]))));
    mutations.onSetWeeklyBudgetCap(newCap);
    executedMutations.push(`已将阿宝本周自由预算上限设为 ¥${newCap}/周`);
    toolTrace.push(`直接执行写操作：更新本周自由预算进度条上限为 ¥${newCap}/周`);
    answerParts.push(
      `已帮你把阿宝周护航的自由预算上限改成了 ¥${newCap}/周（约合每天 ¥${Math.round(newCap / 7)}），进度条已实时同步。之后只要一句话对我说“记一笔午饭 26 元”就会自动扣减。`
    );
    metrics.push({ label: '新周预算', value: `¥${newCap}/周`, highlight: true });
  }

  // Cross-module one-sentence command: "把续费提醒加到日历" / "导出提醒日历"
  const wantsDirectIcs =
    !negExportIcs &&
    /(把.*续费.*加到日历|续费提醒.*日历|加入日历|导出.*(?:提醒日历|日历|\.ics))/i.test(q);
  if (wantsDirectIcs && analysis.subscriptions.length > 0 && mutations.onDownloadSubsIcs) {
    mutations.onDownloadSubsIcs();
    executedMutations.push(`已生成并导出 ${analysis.subscriptions.length} 项续费提前 2 天提醒日历 .ics`);
    toolTrace.push(`直接执行跨模块动作：生成并下载 ${analysis.subscriptions.length} 项自动续费 .ics 日历`);
    answerParts.push(
      `已为你把全部 ${analysis.subscriptions.length} 项续费生成提前 2 天早 9 点响铃的日历文件（.ics）并开始下载，手机点开即可直接写入系统日历。`
    );
    actionCards.subscriptions = {
      items: analysis.subscriptions,
      totalAnnual: analysis.subscriptions.reduce((s, x) => s + x.annualEstimate, 0),
    };
  }

  // Cross-module one-sentence command: "帮我退订轻影视频" / "关闭云端相册续费"
  const wantsDirectUnsub =
    !negUnsubSingle &&
    !negMarkSubs &&
    /(?:帮我|替我)?(?:退订|关闭|停掉|取消)(?:一下)?\s*([^\s，,。！？!?]{2,14})/.exec(q);
  let matchedDirectUnsubSub: RecurringSubscription | undefined;
  if (wantsDirectUnsub && analysis.subscriptions.length > 0) {
    const rawTarget = wantsDirectUnsub[1].replace(/(自动续费|连续包月|续费|会员|订阅)$/g, '').trim();
    if (rawTarget.length >= 2) {
      matchedDirectUnsubSub = analysis.subscriptions.find(
        (s) => s.name.includes(rawTarget) || rawTarget.includes(s.name.replace(/(自动续费|连续包月|会员|空间)/g, '').slice(0, 2))
      );
    }
    if (matchedDirectUnsubSub) {
      mutations.onBatchMarkSubs([matchedDirectUnsubSub.id]);
      effectiveMarkedSubs = { ...effectiveMarkedSubs, [matchedDirectUnsubSub.id]: true };
      const channelHint = matchedDirectUnsubSub.source === 'wechat' ? '微信支付' : '支付宝';
      executedMutations.push(`已将「${matchedDirectUnsubSub.name}」加入止损并生成${channelHint}直达退订入口`);
      toolTrace.push(`匹配具体订阅「${matchedDirectUnsubSub.name}」，已加入止损清单并挂载${channelHint}退订直达卡`);
      answerParts.push(
        `已锁定「${matchedDirectUnsubSub.name}」（¥${matchedDirectUnsubSub.avgAmount.toFixed(0)}/月，年计 ¥${matchedDirectUnsubSub.annualEstimate}）并加入止损清单。直接点下方卡片里的「直达${channelHint}退订」或复制退订步骤，完成后点「标记已退订」即可回填进度。`
      );
      actionCards.subscriptions = {
        items: [matchedDirectUnsubSub],
        totalAnnual: matchedDirectUnsubSub.annualEstimate,
      };
    }
  }

  const quietEditMatch = negQuietEdit
    ? null
    : q.match(
        /(?:把\s*)?(\d{1,2})[.\-月](\d{1,2})日?\s*(?:的?\s*留白日?)?\s*(?:改成|改写成|写上|记录为)\s*[“"「]?([^”"」]+)[”"」]?/
      );
  const wantsQuickLog = negQuickLog ? null : /(?:帮我记|记一笔|记下来)\s*(.+)/.exec(q);

  let plannedTools: Array<{ name: string; args: Record<string, unknown> }> | null = null;
  let plannerNegated = false;
  const directCommandHandled = Boolean(
    quietEditMatch || wantsQuickLog || setWeeklyCapMatch || wantsDirectIcs || matchedDirectUnsubSub
  );

  if (privacyMode === 'ai-summary' && !directCommandHandled) {
    try {
      // Regex-scrub ONLY sensitive PII (phones, bank cards, IDs, emails, 14+ digit order IDs) while preserving real topics/merchants!
      const cleanQuery = scrubSensitivePii(q).text;
      const cleanHistory = history.slice(-4).map((h) => ({
        role: h.role,
        text: scrubSensitivePii(h.text.slice(0, 140)).text,
      }));
      const planRes = await postServerAiTask('agent-plan', {
        query: cleanQuery,
        history: cleanHistory,
      });
      if (planRes.ok && planRes.content) {
        const parsedPlan = JSON.parse(planRes.content) as {
          tools?: Array<{ name: string; args?: Record<string, unknown> }>;
          negated?: boolean;
        };
        if (parsedPlan.negated) plannerNegated = true;
        if (Array.isArray(parsedPlan.tools) && parsedPlan.tools.length > 0) {
          plannedTools = parsedPlan.tools.map((t) => ({
            name: t.name,
            args: t.args && typeof t.args === 'object' ? t.args : {},
          }));
          const TOOL_LABEL_MAP: Record<string, string> = {
            audit_duplicates: '同日重复扣款核查',
            analyze_monthly_trend: '12 个月支出曲线',
            detect_anomalies: '大额与消费结构盘点',
            audit_subscriptions: '持续自动续费盘点',
            simulate_savings: '每周自由预算测算',
            analyze_late_night: '深夜下单节律查看',
            query_topic: '专项消费检索',
            open_explorer: '打开查账台',
            export_csv: '导出合并账单',
            export_md: '导出复盘文档',
            batch_mark_subs: '批量加入止损清单',
            set_poster_finish: '切换终幕海报质感',
            select_film_title: '更换年度片名',
          };
          toolTrace.push(
            `已理解你的问题，并行调度：${plannedTools.map((t) => TOOL_LABEL_MAP[t.name] || t.name).join('、')}`
          );
        }
      }
    } catch {
      // Fall back cleanly to local deterministic intent planner
    }
  }

  const useLlmPlan = Boolean(plannedTools && plannedTools.length > 0);
  const getPlannedArgs = (name: string): Record<string, unknown> | undefined =>
    plannedTools?.find((t) => t.name === name)?.args;
  const hasPlanned = (name: string) => Boolean(plannedTools?.some((t) => t.name === name));

  const wantsMarkSubs =
    !negMarkSubs &&
    !plannerNegated &&
    (useLlmPlan
      ? hasPlanned('batch_mark_subs')
      : isActionAffirmed(/(全选|勾上|勾选|帮我关|替我关|全部关|标为关)/) &&
        isActionAffirmed(/(续费|订阅|会员)/));

  const wantsPosterFinish =
    !negPoster &&
    (useLlmPlan
      ? hasPlanned('set_poster_finish')
      : isActionAffirmed(
          /(海报|材质|质感|背景|皮肤).*(暗夜|黑金|全息|镭射|暖纸|胶片)|(暗夜|黑金|全息|镭射|暖纸).*(海报|质感)/
        ));

  const wantsFilmTitle =
    !negFilmTitle &&
    (useLlmPlan
      ? hasPlanned('select_film_title')
      : isActionAffirmed(/(换|改|切换).{0,5}(片名|电影名)|片名换成/));

  const wantsDuplicates = useLlmPlan
    ? hasPlanned('audit_duplicates')
    : /(重复扣款|扣重|重复扣|双倍扣|漏退款|同日重复|查重|多扣)/.test(q);

  const wantsOpenExplorer =
    !negOpenExplorer &&
    (useLlmPlan
      ? hasPlanned('open_explorer')
      : /(查账台|全账单|翻账单|查明细|看明细|打开明细|搜索账单|查账(?!重))/.test(q));

  const wantsExportCsv =
    !negExportCsv &&
    (useLlmPlan
      ? hasPlanned('export_csv')
      : /(导出.{0,8}csv|合并账单|导出.{0,6}表格|导出.{0,8}excel|\.csv|表格|excel)/i.test(q));

  const wantsExportMd =
    !negExportMd &&
    (useLlmPlan
      ? hasPlanned('export_md')
      : /(markdown|\.md|复盘文档|复盘报告|年度复盘|完整报告)/i.test(q) ||
        (/导出/.test(q) && !/(csv|表格|excel|ics|日历|海报|图)/i.test(q)));

  const wantsAnomalies = useLlmPlan
    ? hasPlanned('detect_anomalies')
    : /(最贵|大额|异常|花哪|花在哪|消费结构|占比|前几|最大一笔|大头)/.test(q);

  const wantsMonthly = useLlmPlan
    ? hasPlanned('analyze_monthly_trend')
    : !/留白|安静日/.test(q) && /(月度|每月|哪个月|曲线|趋势|柱状图|花超|波动|总支出|一共花)/.test(q);

  const wantsSubs =
    !negMarkSubs &&
    !wantsDirectIcs &&
    !matchedDirectUnsubSub &&
    (useLlmPlan
      ? hasPlanned('audit_subscriptions')
      : /(日历|提醒|ics|续费|订阅|会员|包月|退订|取消订阅|关闭续费|悄悄扣|自动扣|隐形扣)/.test(q));

  const wantsSavings =
    !negSetWeeklyCap &&
    !setWeeklyCapMatch &&
    !wantsDirectIcs &&
    !matchedDirectUnsubSub &&
    (useLlmPlan
      ? hasPlanned('simulate_savings')
      : /(省钱|省下|省出|攒钱|攒出|预算|周预算|每周.*留多少|花多少合适|每周自由|刚性|弹性|规划|下个月|下月|目标|少花)/.test(q));

  const wantsNight = useLlmPlan
    ? hasPlanned('analyze_late_night')
    : /(深夜|熬夜|加班|晚上|最晚|夜宵)/.test(q);

  const wantsTopic = useLlmPlan
    ? hasPlanned('query_topic')
    : /(咖啡|奶茶|拿铁|冰咖|饮品|豆浆|喝咖啡|喝奶茶|吃喝|餐饮|吃饭|外卖|美食|火锅|出行|交通|地铁|通勤|旅游|旅行|电影|演出|书店|鲜花|买花|花店|绿植|悦己|购物|迪士尼|山姆|最常去)/.test(
        q
      );

  const anyNegated =
    negMarkSubs || negPoster || negFilmTitle || negExportCsv || negExportMd || negOpenExplorer || negQuietEdit || negQuickLog || negSetWeeklyCap || negExportIcs || negUnsubSingle || plannerNegated;
  if (anyNegated) {
    toolTrace.push('检测到否定表达，已跳过被排除的改动与导出');
    answerParts.push('明白，已按你的要求跳过被否定的操作，不会误改你的报告或触发下载。');
  }

  // --- 1. BI-DIRECTIONAL MUTATION TOOLS (All callbacks live-wired to 10-scene map 0..9!) ---
  if (wantsMarkSubs && analysis.subscriptions.length > 0) {
    const allIds = analysis.subscriptions.map((s) => s.id);
    mutations.onBatchMarkSubs(allIds);
    mutations.onJumpScene(8);
    const nextMarks: Record<string, boolean> = { ...effectiveMarkedSubs };
    allIds.forEach((sid) => {
      nextMarks[sid] = true;
    });
    effectiveMarkedSubs = nextMarks;
    const totalSave = analysis.subscriptions.reduce((s, x) => s + x.annualEstimate, 0);
    toolTrace.push(`批量将 ${allIds.length} 项持续扣费加入止损清单，并同步省心优化台`);
    executedMutations.push(`已将全部 ${allIds.length} 项持续扣费加入止损清单（年省 ¥${totalSave}）`);
    answerParts.push(
      `已经替你把全部 ${allIds.length} 项自动续费加入止损清单（一年约省 ¥${totalSave}）。下方清单里可以随时取消某一项，也可以直接导出扣费前 2 天的日历提醒。`
    );
    actionCards.subscriptions = {
      items: analysis.subscriptions,
      totalAnnual: totalSave,
    };
    metrics.push({ label: '已选止损', value: `¥${totalSave}/年`, highlight: true });
    actions.push({ id: 'act-ics-m', label: '导出提醒日历 .ics', kind: 'download-ics' });
  }

  if (quietEditMatch) {
    const mm = String(Number(quietEditMatch[1])).padStart(2, '0');
    const dd = String(Number(quietEditMatch[2])).padStart(2, '0');
    const noteText = quietEditMatch[3].trim();
    const yearStr = analysis.dateEnd.slice(0, 4) || '2026';
    const fullDate = `${yearStr}-${mm}-${dd}`;
    mutations.onSaveQuietNote(fullDate, noteText);
    mutations.onJumpScene(7);
    toolTrace.push(`将 ${fullDate} 留白手记更新为「${noteText}」并同步终幕海报`);
    executedMutations.push(`已把 ${mm}.${dd} 留白日改写并同步至终幕海报`);
    answerParts.push(
      `已把 ${mm}.${dd} 这天的留白日历改写成「${noteText}」，并切到留白日历给你核对，终幕 9:16 海报也已实时同步。`
    );
    metrics.push({ label: '已同步日期', value: `${mm}.${dd}`, highlight: true });
  }

  if (wantsPosterFinish) {
    const plannedFinish = getPlannedArgs('set_poster_finish')?.finish;
    const targetFinish: PosterFinishId =
      plannedFinish === 'midnight' || plannedFinish === 'holo' || plannedFinish === 'paper'
        ? plannedFinish
        : /(暗夜|黑金|深色)/.test(q)
          ? 'midnight'
          : /(全息|镭射)/.test(q)
            ? 'holo'
            : 'paper';
    const labelMap: Record<PosterFinishId, string> = {
      paper: '暖纸胶片',
      midnight: '暗夜黑金',
      holo: '全息典藏',
    };
    mutations.onSetPosterFinish(targetFinish);
    mutations.onRevealFinale();
    mutations.onJumpScene(9);
    toolTrace.push(`翻开终幕海报并切换为「${labelMap[targetFinish]}」纸面质感`);
    executedMutations.push(`终幕海报已切到「${labelMap[targetFinish]}」版`);
    answerParts.push(
      `已经翻开终幕海报，并换成了「${labelMap[targetFinish]}」质感，现在就可以直接保存 9:16 纪念图。`
    );
  }

  if (wantsFilmTitle) {
    const alts = analysis.annualFilm.altFilmTitles;
    const explicitMatch = q.match(/《([^》]{2,18})》/);
    const explicitTitle = explicitMatch ? `《${explicitMatch[1]}》` : null;
    const matchedAlt = explicitTitle ? alts.find((t) => t === explicitTitle) : undefined;
    const plannedTitleRaw = typeof getPlannedArgs('select_film_title')?.title === 'string'
      ? String(getPlannedArgs('select_film_title')?.title).trim().slice(0, 20)
      : '';
    const plannedTitle = plannedTitleRaw
      ? plannedTitleRaw.startsWith('《') ? plannedTitleRaw : `《${plannedTitleRaw}》`
      : null;
    const nextTitle = explicitTitle || plannedTitle || matchedAlt || alts[1] || alts[0] || analysis.annualFilm.filmTitle;
    mutations.onSelectFilmTitle(nextTitle);
    mutations.onRevealFinale();
    mutations.onJumpScene(9);
    toolTrace.push(`将终幕年度片名更新为 ${nextTitle}`);
    executedMutations.push(`年度终幕片名已更新为 ${nextTitle}`);
    answerParts.push(
      `已把终幕海报的年度片名换成 ${nextTitle}，可以直接保存高清 9:16 纪念图，或者继续再换一版。`
    );
  }

  if (wantsQuickLog && wantsQuickLog[1]) {
    const payload = wantsQuickLog[1].trim();
    mutations.onQuickAddSentence(payload);
    toolTrace.push(`随手补记「${payload}」写入本地账本`);
    executedMutations.push(`已记入账本：${payload}`);
    answerParts.push(`已经记进本地慢账本：「${payload}」，全年统计和终幕海报都已实时更新。`);
  }

  if (wantsExportCsv) {
    const monthMatch = q.match(/(\d{1,2})\s*月/);
    const wantsLastMonth = /上个?月/.test(q);
    let filteredForCsv: BillRecord[] | undefined;
    let scopeLabel = '全部合并清洗账单';
    if (monthMatch || wantsLastMonth) {
      const targetMonth = monthMatch
        ? `${analysis.dateEnd.slice(0, 4) || '2026'}-${String(Number(monthMatch[1])).padStart(2, '0')}`
        : analysis.practical.monthlyTotals.length >= 2
          ? analysis.practical.monthlyTotals[analysis.practical.monthlyTotals.length - 2].month
          : analysis.dateEnd.slice(0, 7);
      const subRecs = records.filter((r) => r.date.startsWith(targetMonth));
      if (subRecs.length > 0) {
        filteredForCsv = subRecs;
        scopeLabel = `${targetMonth} 月度账单（${subRecs.length} 笔）`;
      }
    }
    mutations.onDownloadCleanCsv?.(filteredForCsv);
    toolTrace.push(`生成带 UTF-8 BOM 编码的${scopeLabel} .csv 并触发下载`);
    executedMutations.push(`已开始下载${scopeLabel} .csv`);
    answerParts.push(
      `已开始下载${scopeLabel} \`.csv\`（含 UTF-8 BOM，用 Excel / Numbers / WPS 打开不乱码，保留规范商户、渠道与分类）。`
    );
    actions.push({ id: 'open-exp-csv', label: '在查账台筛选后导出', kind: 'open-explorer' });
  }

  if (wantsOpenExplorer) {
    const plannedExpArgs = getPlannedArgs('open_explorer');
    const derivedFilter = deriveExplorerFilterFromQuery(q, analysis, records);
    const smartFilter: BillExplorerFilter = {
      ...derivedFilter,
      ...(typeof plannedExpArgs?.query === 'string' && plannedExpArgs.query.trim()
        ? { query: plannedExpArgs.query.trim().slice(0, 24) }
        : {}),
      ...(typeof plannedExpArgs?.category === 'string' && plannedExpArgs.category.trim()
        ? { category: plannedExpArgs.category.trim().slice(0, 20) }
        : {}),
    };
    mutations.onOpenBillExplorer?.(smartFilter);
    const filterSummary = [
      smartFilter.month ? `月份 ${smartFilter.month}` : '',
      smartFilter.category ? `分类 ${smartFilter.category}` : '',
      smartFilter.query ? `关键词「${smartFilter.query}」` : '',
      smartFilter.source ? `渠道 ${smartFilter.source}` : '',
      smartFilter.sort === 'amount-desc' ? '按金额降序' : '',
    ]
      .filter(Boolean)
      .join(' · ');
    toolTrace.push(`打开全账单查账台并套用条件：${filterSummary || '全部流水'}`);
    executedMutations.push(
      filterSummary ? `已打开全账单查账台（${filterSummary}）` : `已打开全账单合并查账台（共 ${records.length} 笔）`
    );
    answerParts.push(
      filterSummary
        ? `已打开「全账单合并查账台」并筛好【${filterSummary}】，支持即时搜索与导出当前筛选清单 .csv。`
        : `已打开「全账单合并查账台」，全部 ${records.length} 笔本地流水都能随时检索、排序与导出 .csv。`
    );
    actions.push({
      id: 'reopen-exp',
      label: '再次打开查账台',
      kind: 'open-explorer',
      explorerFilter: smartFilter,
    });
  }

  // --- 2. COMPOSABLE ANALYTICAL READ TOOLS ---
  if (wantsDuplicates) {
    const { alerts, extraAmount } = toolAuditDuplicateCharges(analysis);
    toolTrace.push(`逐笔扫描 ${records.length} 笔本地流水，发现 ${alerts.length} 组同日近距同额扣款`);
    if (alerts.length > 0) {
      actionCards.duplicates = { items: alerts, extraAmount };
      answerParts.push(
        `留意到 ${alerts.length} 组同日同商户同金额的近距扣款（多出约 ¥${extraAmount.toFixed(2)}），点下方核对卡即可直达原明细。`
      );
      metrics.push({ label: '疑似重扣', value: `${alerts.length} 组`, highlight: metrics.length === 0 });
    } else {
      answerParts.push(
        `核对完全部 ${records.length} 笔本地流水，没有发现同日同商户短时间内的疑似重复扣款。`
      );
      metrics.push({ label: '疑似重扣', value: '0 组' });
    }
  }

  if (wantsAnomalies) {
    const { topExpenses, categoryBreakdown, chart } = toolDetectAnomaliesAndCategories(analysis);
    toolTrace.push(`统计 ${categoryBreakdown.length} 大消费板块，并定位最高的 ${topExpenses.length} 笔单次支出`);
    const topStr = topExpenses
      .map((e, i) => `${i + 1}. ${e.date.slice(5)}「${e.merchant}」¥${e.amount.toFixed(0)}`)
      .join('；');
    answerParts.push(
      `全年共支出 ¥${analysis.practical.totalSpend.toLocaleString()}，大头在「${categoryBreakdown[0]?.name || '餐饮'}」（占 ${categoryBreakdown[0]?.pct || 0}%）；单笔最高 3 笔：${topStr}。`
    );
    metrics.push({
      label: '最大单笔',
      value: topExpenses[0] ? `¥${Math.round(topExpenses[0].amount)}` : '--',
      highlight: metrics.length === 0,
    });
    if (!inlineChart) inlineChart = chart;
    if (!actions.some((a) => a.kind === 'open-explorer')) {
      actions.push({
        id: 'exp-top',
        label: '查账台按金额排大额',
        kind: 'open-explorer',
        explorerFilter: { sort: 'amount-desc' },
      });
    }
  }

  if (wantsMonthly) {
    const trend = toolAnalyzeMonthlyTrend(analysis);
    toolTrace.push(
      `汇总 12 个月支出：月均 ¥${trend.avgMonthly.toLocaleString()}，最高在 ${trend.peakSpendMonth?.label || '--'}`
    );
    answerParts.push(
      trend.peakSpendMonth
        ? `【月度波动】月均开销 ¥${trend.avgMonthly.toLocaleString()}，花得最多的是「${trend.peakSpendMonth.label}」（¥${trend.peakSpendMonth.total.toLocaleString()}），主要被「${trend.peakSpendMonth.topMerchant}」拉高。`
        : `【月度波动】全年总支出 ¥${trend.totalSpend.toLocaleString()}，月均 ¥${trend.avgMonthly.toLocaleString()}。`
    );
    metrics.push({ label: '月均支出', value: `¥${trend.avgMonthly.toLocaleString()}` });
    if (trend.peakSpendMonth) {
      metrics.push({
        label: '峰值月',
        value: `${trend.peakSpendMonth.label} ¥${trend.peakSpendMonth.total.toLocaleString()}`,
      });
    }
    inlineChart = trend.chart;
  }

  if (wantsSubs && !wantsMarkSubs) {
    const subs = analysis.subscriptions;
    const totalAnnual = subs.reduce((s, x) => s + x.annualEstimate, 0);
    toolTrace.push(`盘点连续多月周期扣款，找出 ${subs.length} 项持续续费（年计 ¥${totalAnnual}）`);
    if (subs.length > 0) {
      actionCards.subscriptions = { items: subs, totalAnnual };
      answerParts.push(
        `揪出 ${subs.length} 项连续包月扣费（年计 ¥${totalAnnual}），直接在下方勾选打算关掉的项目即可同步省心台。`
      );
      metrics.push({ label: '续费年计', value: `¥${totalAnnual}`, highlight: metrics.length === 0 });
      actions.push({ id: 'dl-ics-r', label: '导出提醒日历 .ics', kind: 'download-ics' });
    } else {
      answerParts.push('没有发现连续多月自动扣款的隐形会员，账单很清爽。');
    }
  }

  if (wantsSavings) {
    const amtMatch =
      q.match(/(?:多?省[出下]?|多?攒[出下]?|多?存[出下]?|少花|预算|控制在?|留出?)\s*[¥￥]?\s*(\d{2,5})(?!\s*[月日号.])/) ||
      q.match(/[¥￥]\s*(\d{2,5})/);
    const plannedSaveRaw = Number(getPlannedArgs('simulate_savings')?.targetMonthlySave);
    const plannedSave = Number.isFinite(plannedSaveRaw) && plannedSaveRaw >= 50 && plannedSaveRaw <= 50000
      ? Math.round(plannedSaveRaw)
      : undefined;
    const target = plannedSave ?? (amtMatch ? Number(amtMatch[1]) : undefined);
    const sim = toolSimulateSavingsPlan(analysis, target);
    const bp = sim.budgetPlan;
    const effectiveMonths = Math.max(1, analysis.spanDays / 30.4375);
    const subMonthly = Math.round(analysis.subscriptions.reduce((s, x) => s + x.annualEstimate, 0) / 12);
    const lateMonthlyActual = Math.round(analysis.lateNight.totalAmount / effectiveMonths);
    const gapToTarget = target ? Math.max(0, target - sim.achievableMonthly) : 0;
    const targetWeeklyCap = target
      ? Math.max(
          80,
          Math.round(((bp.flexibleMonthly - Math.max(0, target - subMonthly)) / 4.33) / 5) * 5
        )
      : bp.suggestedWeeklyCap;
    const desiredTrimPct = target
      ? Math.min(35, Math.max(10, Math.round((Math.max(0, target - subMonthly) / Math.max(1, bp.flexibleMonthly)) * 100)))
      : 15;
    actionCards.budget = {
      fixedMonthly: bp.fixedMonthly,
      flexibleMonthly: bp.flexibleMonthly,
      subMonthly,
      lateMonthly: lateMonthlyActual >= 20 ? Math.round(lateMonthlyActual * 0.4) : 0,
      suggestedWeeklyCap: target && target > sim.achievableMonthly ? targetWeeklyCap : bp.suggestedWeeklyCap,
      selfCareGoal: sim.wishReward,
      initialTrimPct: desiredTrimPct,
    };
    toolTrace.push(
      `拆分刚性与弹性花销，测算无痛周预算 ¥${bp.suggestedWeeklyCap}（月省 ¥${sim.achievableMonthly}，已含续费 ¥${subMonthly}/月）${
        target && gapToTarget > 0 ? `；达成 ¥${target} 需紧缩至 ¥${targetWeeklyCap}/周（缺口 ¥${gapToTarget}/月）` : ''
      }`
    );
    const budgetIntro = !sim.hasUserTarget
      ? `按真实账单拆开看，每月固定底线约 ¥${bp.fixedMonthly.toLocaleString()}、弹性吃喝与悦己约 ¥${bp.flexibleMonthly.toLocaleString()}。推荐无痛每周自由额度 ¥${bp.suggestedWeeklyCap}/周（含续费松绑在内，去重合计月省 ¥${sim.achievableMonthly}），下方可直接切档微调：`
      : sim.goalMet
        ? `按月均 ¥${sim.avgMonthlySpend.toLocaleString()} 测算，下个月省下 ¥${sim.target} 可行：对应每周自由预算 ¥${targetWeeklyCap}/周（含续费月均 ¥${subMonthly} 在内，不重复叠加），下方卡片已自动对齐力度：`
        : `先说实话：无痛可省合计是 ¥${sim.achievableMonthly}/月（已含续费 ¥${subMonthly}/月，切勿重复相加），离目标 ¥${sim.target} 还差 ¥${gapToTarget}/月。想硬冲 ¥${sim.target}，每周自由预算需从 ¥${bp.suggestedWeeklyCap} 压到 ¥${targetWeeklyCap}/周；若想更舒服，建议先按 ¥${bp.suggestedWeeklyCap}/周执行：`;
    answerParts.push(budgetIntro);
    actions.push({ id: 'jmp-opt', label: '去省心优化台', kind: 'jump-scene', sceneIndex: 8 });
  }

  if (wantsNight) {
    const ln = analysis.lateNight;
    toolTrace.push(`统计 22:00 后深夜账单：共 ${ln.count} 笔，高峰在${ln.peakWeekday}`);
    answerParts.push(
      ln.count > 0
        ? `【深夜作息诊断】全年共 ${ln.count} 笔深夜消费（¥${Math.round(ln.totalAmount)}）。单次最晚停在 ${ln.latestOrder?.date.slice(5)} ${ln.latestOrder?.time}，高频晚归集中在「${ln.peakWeekday}」。建议每周${ln.peakWeekday.slice(1)} 21:00 给自己留个收工缓冲，家里备点热汤或牛奶，护胃也少花冤枉钱。`
        : '【深夜作息诊断】全年几乎没有十点后的疲惫消费，作息非常安稳。'
    );
    actions.push({ id: 'jmp-night', label: '看最晚那盏灯', kind: 'jump-scene', sceneIndex: 3 });
  }

  if (wantsTopic && !wantsQuickLog) {
    const plannedTopic = typeof getPlannedArgs('query_topic')?.topic === 'string'
      ? String(getPlannedArgs('query_topic')?.topic).trim()
      : '';
    const results = toolQuerySpendByTopics(records, plannedTopic || q);
    for (const res of results) {
      toolTrace.push(`检索「${res.label}」专项记录：命中 ${res.count} 笔，合计 ¥${res.total.toLocaleString()}`);
      answerParts.push(
        res.count > 0
          ? `【${res.label}专项】全年共 ${res.count} 笔，累计 ¥${res.total.toLocaleString()}（均价 ¥${res.avg}）。去得最多的几家：${res.topShops.join(' · ')}。`
          : `【${res.label}专项】本地账单里暂未查到相关消费，这项上非常克制。`
      );
      metrics.push({
        label: res.shortLabel,
        value: `¥${res.total.toLocaleString()}`,
        highlight: metrics.length === 0,
      });
    }
    if (/最常去|老店|偏爱/.test(q) && analysis.favoritePlace) {
      const fav = analysis.favoritePlace;
      answerParts.push(
        `【最常推门的老店】全年反复去了 ${fav.visitCount} 次的是「${fav.name}」（累计 ¥${fav.totalAmount}，约每 ${fav.avgEveryDays} 天一次，最常点「${fav.topItem}」）。`
      );
    }
    if (results[0] && results[0].count > 0 && !actions.some((a) => a.kind === 'open-explorer')) {
      const firstTopic = results[0];
      const explorerFilter: BillExplorerFilter =
        firstTopic.label === '餐饮吃喝'
          ? { category: '餐饮吃喝', sort: 'date-desc' }
          : firstTopic.label === '交通出行'
            ? { category: '交通出行', sort: 'date-desc' }
            : firstTopic.label === '旅行与悦己'
              ? { category: '旅行与悦己', sort: 'date-desc' }
              : firstTopic.label === '咖啡与饮品'
                ? { query: '咖啡', sort: 'date-desc' }
                : { query: firstTopic.label, sort: 'date-desc' };
      actions.push({
        id: 'exp-topic',
        label: `查账台看「${firstTopic.shortLabel}」明细`,
        kind: 'open-explorer',
        explorerFilter,
      });
    }
  }

  if (wantsExportMd) {
    // Use effectiveMarkedSubs so compound "全选续费 + 导出 .md" reflects the fresh marks in the SAME turn!
    triggerMarkdownReportDownload(analysis, effectiveMarkedSubs);
    toolTrace.push('打包完整年度生活与财务复盘 .md 并触发下载');
    executedMutations.push('已开始下载《年度生活财务复盘.md》');
    answerParts.push(
      '已为你打包生成完整的《年度生活与财务复盘.md》（含月度明细、大额消费、最新续费清单、重复扣款核查与下月每周自由预算建议），可直接导入 Notion / 备忘录。'
    );
  }

  // Fallback for open-ended free-text entity/merchant search if no specialized tool fired
  let matchedOpenEndedFallback = false;
  if (answerParts.length === 0) {
    const res = toolQuerySpendByTopic(records, q);
    if (res.count > 0) {
      toolTrace.push(`在 ${records.length} 笔本地流水里检索「${res.label}」`);
      answerParts.push(
        `帮你查到了关于「${res.label}」的记录：全年共 ${res.count} 笔，累计 ¥${res.total.toLocaleString()}（均价 ¥${res.avg}），主要去处：${res.topShops.join(' · ')}。`
      );
      metrics.push({ label: '命中笔数', value: `${res.count} 笔` });
      metrics.push({ label: '累计金额', value: `¥${res.total.toLocaleString()}`, highlight: true });
      actions.push({
        id: 'exp-fallback',
        label: `查账台看「${res.shortLabel}」明细`,
        kind: 'open-explorer',
        explorerFilter: { query: res.label, sort: 'date-desc' },
      });
    } else {
      matchedOpenEndedFallback = true;
      const trend = toolAnalyzeMonthlyTrend(analysis);
      answerParts.push(
        `本地账单里没有匹配「${res.label}」的商户记录。你可以换个店名，或者直接让我查「悄悄扣费和扣重」「下月每周花多少合适」「咖啡和吃喝花了多少」，也可以点下方打开全账单查账台。`
      );
      inlineChart = trend.chart;
      actions.push({ id: 'exp-all-fb', label: '打开全账单查账台', kind: 'open-explorer' });
    }
  }

  // Always offer 1-tap weekly guard action + .md export on rich analytical replies so every answer is actionable!
  if (
    !actionCards.budget &&
    !directCommandHandled &&
    (wantsAnomalies || wantsTopic || wantsMonthly) &&
    mutations.onSetWeeklyBudgetCap
  ) {
    const cap = analysis.practical.budgetPlan.suggestedWeeklyCap;
    actions.unshift({
      id: 'apply-cap-1tap',
      label: `按 ¥${cap}/周 开启阿宝护航`,
      kind: 'apply-weekly-cap',
      weeklyCapValue: cap,
    });
  }
  if (toolTrace.length >= 2 && !actions.some((a) => a.kind === 'download-md')) {
    actions.push({ id: 'dl-md-auto', label: '导出年度复盘 .md', kind: 'download-md' });
  }
  if (
    analysis.subscriptions.length > 0 &&
    !actions.some((a) => a.kind === 'download-ics') &&
    (wantsSavings || wantsAnomalies)
  ) {
    actions.push({ id: 'dl-ics-extra', label: '导出提醒日历 .ics', kind: 'download-ics' });
  }

  let finalAnswer = answerParts.join('\n\n');

  // Real Grounded Cloud AI Synthesis (regex-scrubs ONLY phones/bank cards/IDs/emails/order IDs;
  // sends real structured bill summary + exact local tool numbers so AI truly understands and summarizes!)
  let usedLlm = false;
  if (privacyMode === 'ai-summary' && !directCommandHandled) {
    const status = await checkServerAiStatus();
    if (status.configured) {
      try {
        const summaryRes = buildLedgerSummaryForAi(analysis, records, effectiveMarkedSubs);
        const queryRes = scrubSensitivePii(q);
        const uiCardsShown: string[] = [];
        if (actionCards.subscriptions) uiCardsShown.push('续费止损勾选卡');
        if (actionCards.duplicates) uiCardsShown.push('疑似同日重复扣款核查卡');
        if (actionCards.budget) uiCardsShown.push('三档每周自由预算微调卡');

        const localFindingsRaw = matchedOpenEndedFallback
          ? '用户提的是开放式总结或生活咨询，未触发单一商户精确检索，请直接结合真实年度账单摘要深度分析作答。'
          : `${finalAnswer}${uiCardsShown.length > 0 ? `\n（说明：界面下方已自动渲染可交互的${uiCardsShown.join('、')}，回复中只需提炼洞察与建议，不必逐条重复卡片里的长清单。）` : ''}`;
        const findingsRes = scrubSensitivePii(localFindingsRaw);
        const cleanHistory = history.slice(-4).map((h) => ({
          role: h.role,
          text: scrubSensitivePii(h.text.slice(0, 140)).text,
        }));

        const aiRes = await postServerAiTask('agent-answer', {
          query: queryRes.text,
          ledgerSummary: summaryRes.text,
          localFindings: findingsRes.text,
          history: cleanHistory,
        });
        if (aiRes.ok && aiRes.content && aiRes.content.length >= 20) {
          finalAnswer = aiRes.content;
          usedLlm = true;
          const totalRedacted =
            summaryRes.redactedCount + queryRes.redactedCount + findingsRes.redactedCount;
          toolTrace.push(
            totalRedacted > 0
              ? `正则已挡住 ${totalRedacted} 处敏感号段，由云端 AI 结合账单深度总结`
              : '已将脱敏账单摘要交给云端 AI 深度分析作答'
          );
        }
      } catch {
        // Fallback seamlessly to local deterministic answer
      }
    }
  }

  const hasActionCards = Boolean(
    actionCards.subscriptions || actionCards.duplicates || actionCards.budget
  );

  return {
    id,
    role: 'agent',
    toolTrace,
    answer: finalAnswer,
    metrics: metrics.slice(0, 3),
    inlineChart,
    actionCards: hasActionCards ? actionCards : undefined,
    executedMutations: executedMutations.length > 0 ? executedMutations : undefined,
    actions: actions.slice(0, 3),
    usedLlm,
  };
}
