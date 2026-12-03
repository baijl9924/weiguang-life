import type { AiRefinement, LifeAnalysis, PrivacyMode } from '../types';

export interface ServerAiStatus {
  configured: boolean;
  provider?: string;
  model?: string;
}

let cachedStatus: ServerAiStatus | null = null;

export async function checkServerAiStatus(): Promise<ServerAiStatus> {
  if (cachedStatus) return cachedStatus;
  try {
    const res = await fetch('./api/ai/status', { method: 'GET' });
    if (!res.ok) {
      cachedStatus = { configured: false };
      return cachedStatus;
    }
    const data = (await res.json()) as ServerAiStatus;
    cachedStatus = {
      configured: Boolean(data.configured),
    };
    return cachedStatus;
  } catch {
    cachedStatus = { configured: false };
    return cachedStatus;
  }
}

/**
 * Generates a warm, non-cliché personal whisper strictly from anonymized summary stats.
 * NEVER sends raw transaction rows, names, accounts, or order IDs.
 * Respects `privacyMode === 'local-only'` with zero network calls.
 */
export async function requestGentleRefinement(
  analysis: LifeAnalysis,
  privacyMode: PrivacyMode
): Promise<AiRefinement> {
  if (privacyMode === 'local-only') {
    return { whisper: analysis.defaultWhisper };
  }

  const status = await checkServerAiStatus();
  if (!status.configured) {
    return { whisper: analysis.defaultWhisper };
  }

  // Strictly anonymized thematic summary (zero PII, zero raw ledger)
  const summaryLines = [
    `时间跨度：${analysis.spanDays} 天`,
    `真实零消费安静日：${analysis.totalQuietDays} 天`,
    `初遇体验标签：${analysis.firstTimes.slice(0, 3).map((f) => f.stampLabel).join('、') || '日常探索'}`,
    `久违重逢间隔：${analysis.reunions[0]?.gapDays ? `${analysis.reunions[0].gapDays} 天` : '暂无长间隔'}`,
    `深夜消费次数：${analysis.lateNight.count} 次（多在${analysis.lateNight.peakWeekday}）`,
    `持续扣费订阅项数：${analysis.subscriptions.length} 项`,
  ].join('\n');

  try {
    const res = await fetch('./api/ai/task', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        task: 'whisper',
        payload: { summary: summaryLines },
      }),
    });

    if (!res.ok) return { whisper: analysis.defaultWhisper };
    const data = await res.json();
    const content: string = data?.content || '';
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return { whisper: analysis.defaultWhisper };

    const parsed = JSON.parse(jsonMatch[0]) as { whisper?: string; careNote?: string };
    return {
      whisper: parsed.whisper?.trim() || analysis.defaultWhisper,
      careNote: parsed.careNote?.trim() || undefined,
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
 * Parses a natural-language sentence ("阿宝一句话随手记") cleanly, stripping emotional lead-ins
 * like "被老板气哭买了杯 19 元热拿铁" -> merchant "热拿铁", amount ¥19.00.
 * Handles AA split ("吃了 120 块火锅，我付了 60" -> ¥60) and ignores refund phrasing as glimmer.
 */
export function parseNaturalQuickInput(input: string): QuickNaturalNoteResult {
  const trimmed = input.trim();

  // If user explicitly mentions a refund/reimbursement, do not log as new spending
  if (/(退款|退回|报销了|退了\s*\d)/.test(trimmed)) {
    return {
      kind: 'glimmer',
      tag: '记下一笔回款',
      text: trimmed,
      amount: 0,
    };
  }

  // Prefer user's actual share if AA / "我付了" / "实付" is explicitly mentioned
  const selfPayMatch = trimmed.match(
    /(?:我付了|实付|我出了|人均|AA后)\s*[¥￥]?\s*(\d+(?:\.\d{1,2})?)\s*(?:元|块|rmb)?/i
  );
  const amountMatch =
    selfPayMatch ||
    trimmed.match(/(?:花了|买了|付了|喝了|吃了|点了|花掉|¥|￥)?\s*(\d+(?:\.\d{1,2})?)\s*(?:元|块|rmb)/i) ||
    trimmed.match(/[¥￥]\s*(\d+(?:\.\d{1,2})?)/);
  const amount = amountMatch ? Number(amountMatch[1]) : 0;

  if (amount > 0) {
    const afterAmtMatch = trimmed.match(/\d+(?:\.\d{1,2})?\s*(?:元|块|rmb)?\s*(?:的)?\s*([\u4e00-\u9fa5A-Za-z0-9·]{2,14})/i);
    const afterLabel = afterAmtMatch?.[1]
      ?.replace(/^(买了|花了|喝了|吃了|点了|一杯|一碗|一份|一个|一顿|的)/, '')
      .trim();

    const fallbackLabel = trimmed
      .replace(/^.*?(?:买了|花了|喝了|吃了|点了|去了|在)\s*(?:一杯|一碗|一份|一个|杯|碗|份|顿)?/u, '')
      .replace(/(?:[¥￥]?\s*\d+(?:\.\d{1,2})?\s*(?:元|块|rmb)?)/gi, '')
      .replace(/^[的了]\s*/, '')
      .trim();

    const merchant = (afterLabel && afterLabel.length >= 2 ? afterLabel : fallbackLabel || '随手小记').slice(0, 16);
    return {
      kind: 'spend',
      tag: '日常开销',
      merchant,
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
