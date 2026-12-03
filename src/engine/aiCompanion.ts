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
      provider: data.provider,
      model: data.model,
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

  const prompt = `你是一位温和、克制、有日系生活志编辑气质的朋友。请根据下面这份完全脱敏的个人生活节律摘要，写两段极简短的中文文字（绝不说教、绝不鸡汤、绝不编造摘要里没有的具体事件）：
1. "whisper"：一句 45~65 字印在热敏小票底部的温柔寄语，肯定用户好好照顾自己的节奏；
2. "careNote"：一句 35~55 字对深夜疲惫或持续订阅的轻松善意提醒。

摘要：
${summaryLines}

请只返回纯 JSON：{"whisper":"...","careNote":"..."}`;

  try {
    const res = await fetch('./api/ai/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        temperature: 0.72,
        messages: [
          {
            role: 'system',
            content: '你擅长温润平和的中文纸媒短句写作。严格返回合法 JSON，不要附带任何 Markdown 代码块。',
          },
          { role: 'user', content: prompt },
        ],
      }),
    });

    if (!res.ok) return { whisper: analysis.defaultWhisper };
    const data = await res.json();
    const content: string = data?.choices?.[0]?.message?.content || '';
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return { whisper: analysis.defaultWhisper };

    const parsed = JSON.parse(jsonMatch[0]) as { whisper?: string; careNote?: string };
    return {
      whisper: parsed.whisper?.trim() || analysis.defaultWhisper,
      careNote: parsed.careNote?.trim() || undefined,
      model: status.model,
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
 */
export function parseNaturalQuickInput(input: string): QuickNaturalNoteResult {
  const trimmed = input.trim();
  const amountMatch =
    trimmed.match(/(?:花了|买了|付了|喝了|吃了|点了|花掉|¥|￥)?\s*(\d+(?:\.\d{1,2})?)\s*(?:元|块|rmb)/i) ||
    trimmed.match(/[¥￥]\s*(\d+(?:\.\d{1,2})?)/);
  const amount = amountMatch ? Number(amountMatch[1]) : 0;

  if (amount > 0) {
    // Prefer the noun phrase immediately following the amount ("买了杯 19 元热拿铁" -> "热拿铁")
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
