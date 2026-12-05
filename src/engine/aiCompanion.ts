import type { AiRefinement, LifeAnalysis, PrivacyMode } from '../types';
import { scrubSensitivePii } from './piiScrubber';

export interface ServerAiStatus {
  configured: boolean;
  sessionToken?: string;
}

const HOSTNAME = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
const AUTO_EXTERNAL_BASE =
  HOSTNAME.endsWith('.qmuse.pub') ||
  HOSTNAME.endsWith('.alipay.com') ||
  HOSTNAME.endsWith('.alipayobjects.com')
    ? 'https://slowreel.cc.cd'
    : '';
const RAW_API_BASE = (
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_AI_API_BASE ||
  AUTO_EXTERNAL_BASE
)
  .trim()
  .replace(/\/+$/, '');
const AI_STATUS_URL = RAW_API_BASE ? `${RAW_API_BASE}/api/ai/status` : './api/ai/status';
const AI_TASK_URL = RAW_API_BASE ? `${RAW_API_BASE}/api/ai/task` : './api/ai/task';

let cachedStatus: ServerAiStatus | null = null;
let cachedAt = 0;
const STATUS_CACHE_TTL_MS = 8 * 60 * 1000;

export async function checkServerAiStatus(forceRefresh = false): Promise<ServerAiStatus> {
  if (!forceRefresh && cachedStatus && Date.now() - cachedAt < STATUS_CACHE_TTL_MS) {
    return cachedStatus;
  }
  try {
    const res = await fetch(AI_STATUS_URL, { method: 'GET' });
    if (!res.ok) {
      cachedStatus = { configured: false };
      cachedAt = Date.now();
      return cachedStatus;
    }
    const data = (await res.json()) as ServerAiStatus;
    cachedStatus = {
      configured: Boolean(data.configured),
      sessionToken: typeof data.sessionToken === 'string' ? data.sessionToken : undefined,
    };
    cachedAt = Date.now();
    return cachedStatus;
  } catch {
    cachedStatus = { configured: false };
    cachedAt = Date.now();
    return cachedStatus;
  }
}

export async function postServerAiTask(
  task: 'whisper' | 'curate' | 'polish' | 'agent-plan' | 'agent-answer' | 'director-brief',
  payload: Record<string, unknown>,
  signal?: AbortSignal
): Promise<{ ok: boolean; content: string }> {
  const status = await checkServerAiStatus();
  if (!status.configured || !status.sessionToken) {
    return { ok: false, content: '' };
  }

  const doPost = async (token: string) =>
    fetch(AI_TASK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-WG-Token': token,
      },
      signal,
      body: JSON.stringify({ task, payload }),
    });

  let res = await doPost(status.sessionToken);
  if (res.status === 401) {
    const refreshed = await checkServerAiStatus(true);
    if (!refreshed.configured || !refreshed.sessionToken) {
      return { ok: false, content: '' };
    }
    res = await doPost(refreshed.sessionToken);
  }
  if (!res.ok) return { ok: false, content: '' };
  const data = (await res.json()) as { content?: string };
  return { ok: true, content: String(data?.content || '').trim() };
}

/**
 * Generates a warm, non-cliché personal whisper from a PII-scrubbed real life summary.
 * Regex-blocks phone numbers, bank cards, ID numbers, emails, and long order IDs while
 * keeping real categories, favorite shops, amounts, and city footprint so AI truly understands your year.
 * Respects `privacyMode === 'local-only'` with zero network calls.
 */
export async function requestGentleRefinement(
  analysis: LifeAnalysis,
  privacyMode: PrivacyMode
): Promise<AiRefinement> {
  if (privacyMode === 'local-only') {
    return { whisper: analysis.defaultWhisper };
  }

  const topCats = analysis.practical.categoryBreakdown
    .slice(0, 3)
    .map((c) => `${c.name} ¥${c.total.toLocaleString()}（${c.pct}%）`)
    .join('、');
  const fav = analysis.favoritePlace;
  const subTotal = analysis.subscriptions.reduce((s, x) => s + x.annualEstimate, 0);
  const visitedCities = analysis.cityFootprint.visitedCities.map((c) => c.city).slice(0, 4);

  const rawSummaryLines = [
    `时间跨度：${analysis.dateStart} 至 ${analysis.dateEnd}（${analysis.spanDays} 天，共 ${analysis.totalRecords} 笔）`,
    `全年总支出：¥${analysis.practical.totalSpend.toLocaleString()}（主要品类：${topCats || '日常消费'}）`,
    `零消费留白日：${analysis.totalQuietDays} 天`,
    fav
      ? `最常推门的老店：「${fav.name}」（去了 ${fav.visitCount} 次，累计 ¥${fav.totalAmount}，常点 ${fav.topItem}）`
      : '最常推门的老店：消费分布很分散，喜欢四处尝鲜',
    `初遇体验：${analysis.firstTimes.slice(0, 3).map((f) => `${f.stampLabel}·${f.record.merchant}`).join('、') || '日常探索'}`,
    analysis.reunions[0]
      ? `久违重逢：「${analysis.reunions[0].merchantDisplay}」（时隔 ${analysis.reunions[0].gapDays} 天再次推门）`
      : '久违重逢：节奏稳定',
    analysis.lateNight.count > 0
      ? `深夜消费（22:00后）：${analysis.lateNight.count} 次，多在${analysis.lateNight.peakWeekday}，最晚一单 ${analysis.lateNight.latestOrder?.time || ''} 在「${analysis.lateNight.latestOrder?.merchant || '夜宵小馆'}」`
      : '深夜消费：几乎无熬夜下单，作息安稳',
    visitedCities.length > 0
      ? `城市足迹：常驻${analysis.cityFootprint.baseCity || '熟悉城市'}，去过 ${visitedCities.join('、')}`
      : `城市足迹：安稳扎根在${analysis.cityFootprint.baseCity || '熟悉城市'}`,
    `持续扣费订阅：${analysis.subscriptions.length} 项（年计约 ¥${subTotal}）`,
  ].join('\n');

  const summaryLines = scrubSensitivePii(rawSummaryLines).text;

  try {
    const candidates = (analysis.localInsights || []).slice(0, 8).map((c) => ({
      id: c.id,
      fact: scrubSensitivePii(c.fact).text,
    }));
    const { ok, content } = await postServerAiTask('whisper', {
      summary: summaryLines,
      candidates,
    });
    if (!ok || !content) return { whisper: analysis.defaultWhisper };
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return { whisper: analysis.defaultWhisper };

    const parsed = JSON.parse(jsonMatch[0]) as {
      selectedIds?: string[];
      whisper?: string;
      careNote?: string;
    };
    return {
      whisper: parsed.whisper?.trim() || analysis.defaultWhisper,
      careNote: parsed.careNote?.trim() || undefined,
      selectedInsightIds: Array.isArray(parsed.selectedIds) ? parsed.selectedIds : undefined,
    };
  } catch {
    return { whisper: analysis.defaultWhisper };
  }
}

export interface QuickNaturalNoteResult {
  kind: 'glimmer' | 'spend';
  tag: string;
  text: string;
  amount: number;
  merchant?: string;
}

/**
 * Parses a natural-language sentence ("阿宝一句话随手记") cleanly:
 * - Handles mixed refund + spend clauses ("退了 50 块押金，顺便买了杯 20 元咖啡" -> ¥20 咖啡)
 * - Handles AA splits ("吃火锅花了 200，AA 制每人 100" -> ¥100 火锅; "3 个人吃了 120 块，我付了 40" -> ¥40)
 * - Pure refund phrases stay as ¥0 glimmer notes.
 */
export function parseNaturalQuickInput(input: string): QuickNaturalNoteResult {
  const trimmed = input.trim();
  const clauses = trimmed
    .split(/[，,。；;！!?\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  // Separate refund clauses from spend clauses so mixed sentences don't drop real spending
  const spendClauses = clauses.filter((c) => !/(退款|退回|报销了|退了\s*\d)/.test(c));
  if (spendClauses.length === 0) {
    return {
      kind: 'glimmer',
      tag: '记下一笔回款',
      text: trimmed,
      amount: 0,
    };
  }

  const activeText = spendClauses.join('，');
  const selfPayMatch = activeText.match(
    /(?:我付了|实付|我出了|人均|每人|AA后|AA制(?:每人)?|摊下来)\s*[¥￥]?\s*(\d+(?:\.\d{1,2})?)\s*(?:元|块|rmb)?/i
  );
  const genericAmtMatch =
    activeText.match(/(?:花了|买了|付了|喝了|吃了|点了|花掉|¥|￥)\s*(?:一[杯碗份个顿张盒])?\s*(\d+(?:\.\d{1,2})?)\s*(?:元|块|rmb)?/i) ||
    activeText.match(/(\d+(?:\.\d{1,2})?)\s*(?:元|块|rmb)/i) ||
    activeText.match(/[¥￥]\s*(\d+(?:\.\d{1,2})?)/);

  const chosenMatch = selfPayMatch || genericAmtMatch;
  const amount = chosenMatch ? Number(chosenMatch[1]) : 0;

  if (amount > 0) {
    // Extract noun phrase right after the currency amount (avoiding leading people-count digits like "3 个人")
    const afterCurrencyMatch = activeText.match(
      /(?:[¥￥]\s*\d+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?\s*(?:元|块|rmb))\s*(?:的)?\s*([\u4e00-\u9fa5A-Za-z0-9·]{2,14})/i
    );
    const afterLabel = afterCurrencyMatch?.[1]
      ?.replace(/^(买了|花了|喝了|吃了|点了|一杯|一碗|一份|一个|一顿|的)/, '')
      .trim();

    const actionNounMatch = activeText.match(
      /(?:吃|喝|买|点|去|逛|看)(?:了)?(?:一[杯碗份个顿场张盒])?\s*([\u4e00-\u9fa5A-Za-z·]{2,12})/
    );
    const actionLabel = actionNounMatch?.[1]
      ?.replace(/(花了|付了|用了|一共|大概|左右|块|元).*$/, '')
      .trim();

    const candidate =
      (afterLabel && afterLabel.length >= 2 && !/^(我付|实付|每人|人均|AA)/i.test(afterLabel)
        ? afterLabel
        : actionLabel && actionLabel.length >= 2
          ? actionLabel
          : '随手小记');

    return {
      kind: 'spend',
      tag: '日常开销',
      merchant: candidate.slice(0, 16),
      text: trimmed,
      amount,
    };
  }

  let tag = '微光时刻';
  if (/晚霞|日落|夕阳|黄昏/.test(trimmed)) tag = '晚霞';
  else if (/阳光|晒太阳|晴/.test(trimmed)) tag = '午后阳光';
  else if (/晚风|吹风|散步|走路/.test(trimmed)) tag = '吹了会儿晚风';
  else if (/做饭|煮|煲汤|下厨/.test(trimmed)) tag = '自己煮了热饭';
  else if (/猫|狗|小动物/.test(trimmed)) tag = '遇见路边小猫';
  else if (/睡|懒觉|午休/.test(trimmed)) tag = '好好睡了一觉';

  return {
    kind: 'glimmer',
    tag,
    text: trimmed,
    amount: 0,
  };
}
