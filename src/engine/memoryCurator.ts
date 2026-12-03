/**
 * Privacy-Safe Cloud AI Editorial Curator ("回忆杀避雷审片官").
 * - NEVER sends full ledger rows, yuan amounts, exact timestamps, phone numbers, or personal transfers.
 * - Sends ONLY a compact, sanitized list of candidate merchant display names + category tags
 *   so the Cloud AI can judge which everyday administrative / medical / utility / print-shop items
 *   should NOT be romanticized in nostalgic memory scenes ("回忆杀"), while keeping 100% of records
 *   intact in the practical Bill Explorer & accounting totals.
 * - Includes comprehensive deterministic local screening so offline / local-only mode works reliably too.
 */

import type { BillRecord, MemoryCurationReport, MemoryExclusionItem } from '../types';
import { checkServerAiStatus } from './aiCompanion';

interface LocalExclusionRule {
  pattern: RegExp;
  reason: string;
}

const LOCAL_EXCLUSION_RULES: LocalExclusionRule[] = [
  {
    pattern: /图文|打印|复印|快印|文印|打字|照相馆|证件照|印务/,
    reason: '事务性打印复印，留在查账明细就好，不放进回忆杀',
  },
  {
    pattern: /医院|诊所|药房|药店|大药房|口腔|牙科|体检|挂号|门诊|卫生院|医保|中医馆|急救/,
    reason: '医疗健康支出，温柔留在账本里，不放进情感回忆',
  },
  {
    pattern: /物业|水费|电费|水电|燃气|供暖|热力|宽带|话费|联通|移动|电信|广电|充值缴费|生活缴费/,
    reason: '水电物业与通讯基础缴费，属于生活底座而非回忆故事',
  },
  {
    pattern: /快递|驿站|菜鸟|丰巢|顺丰|中通|圆通|韵达|申通|极兔|邮政|ems|寄件/i,
    reason: '快递收发与物流杂费，已温柔移出温情片段',
  },
  {
    pattern: /地铁|公交|天府通|一卡通|乘车码|通卡|单车|哈啰|青桔|停车|etc|加油|石化|石油|充电桩|高速|洗车|修车|汽修|驾校/i,
    reason: '机械通勤与车务通行，不必占据年度高光记忆',
  },
  {
    pattern: /还款|信用卡|花呗|借呗|白条|社保|税务|公积金|保险|罚款|房租|租金|中介|代缴|缴费|政务/,
    reason: '固定账务与行政缴款，仅保留在实用账单统计中',
  },
  {
    pattern: /五金|开锁|管道|疏通|保洁|家政|干洗|维修|配钥匙|家电清洗/,
    reason: '居家修缮杂项，留在查账台核对更合适',
  },
  {
    pattern: /二维码收款|收款方备注|个人转账|微信红包|零钱通|群收款|AA收款/i,
    reason: '缺少场景信息的扫码杂项，已自动规避',
  },
  {
    pattern: /菜站|菜市场|农贸|生鲜超市|生活超市|大润发|永辉|盒马|美团买菜|叮咚买菜/,
    reason: '常规买菜补给，更适合留在柴米油盐预算统计里',
  },
];

export interface SanitizedCandidate {
  name: string;
  category: string;
  visits: number;
  roles: string[];
}

function sanitizeMerchantName(raw: string): string {
  return raw
    .replace(/\d{5,}/g, '') // strip phone/order/card numbers
    .replace(/[（(][^）)]{0,18}[）)]/g, '')
    .trim()
    .slice(0, 22);
}

/**
 * Collect up to 28 sanitized candidate merchant names that could appear in memory slots.
 * ZERO yuan amounts, ZERO dates, ZERO timestamps, ZERO personal identifiers.
 */
export function extractSanitizedMemoryCandidates(records: BillRecord[]): SanitizedCandidate[] {
  const map = new Map<
    string,
    {
      name: string;
      category: string;
      visits: number;
      roles: Set<string>;
      firstDate: string;
      lastDate: string;
      maxAmt: number;
      hasLate: boolean;
    }
  >();

  for (const r of records) {
    const key = r.merchantNormalized || r.merchant;
    if (!key) continue;
    const clean = sanitizeMerchantName(key);
    if (!clean) continue;

    const existing = map.get(key);
    const hour = Number((r.time || '12:00').slice(0, 2));
    const isLate = hour >= 22 || hour < 5;

    if (!existing) {
      map.set(key, {
        name: clean,
        category: r.category || '其他',
        visits: 1,
        roles: new Set<string>(),
        firstDate: r.date,
        lastDate: r.date,
        maxAmt: r.amount,
        hasLate: isLate,
      });
    } else {
      existing.visits += 1;
      if (r.date < existing.firstDate) existing.firstDate = r.date;
      if (r.date > existing.lastDate) existing.lastDate = r.date;
      if (r.amount > existing.maxAmt) existing.maxAmt = r.amount;
      if (isLate) existing.hasLate = true;
    }
  }

  const all = Array.from(map.values());
  const selected = new Map<string, SanitizedCandidate>();

  const addWithRole = (item: (typeof all)[number], role: string) => {
    const cur = selected.get(item.name);
    if (cur) {
      if (!cur.roles.includes(role)) cur.roles.push(role);
      return;
    }
    if (selected.size >= 34) return;
    selected.set(item.name, {
      name: item.name,
      category: item.category,
      visits: item.visits,
      roles: [role],
    });
  };

  // 0. Flagged administrative/print/medical/utility items so Cloud AI writes tailored editorial reasons
  all
    .filter((x) => /图文|打印|复印|快印|医院|药房|药店|诊所|物业|水电|燃气|快递|驿站|食堂/.test(x.name))
    .slice(0, 6)
    .forEach((x) => addWithRole(x, '待审候选'));

  // 1. High-frequency candidates (potential Season warmestShop & Favorite Place)
  [...all]
    .sort((a, b) => b.visits - a.visits)
    .slice(0, 10)
    .forEach((x) => addWithRole(x, '常去小店'));

  // 2. Multi-visit spread candidates (potential Reunion)
  all
    .filter((x) => x.visits >= 2 && x.firstDate !== x.lastDate)
    .slice(0, 10)
    .forEach((x) => addWithRole(x, '久违重逢'));

  // 3. High-investment candidates (potential Joy Highlights — NOT revealing amounts to cloud!)
  [...all]
    .sort((a, b) => b.maxAmt - a.maxAmt)
    .slice(0, 8)
    .forEach((x) => addWithRole(x, '高光犒赏'));

  // 4. Late-night candidates
  all
    .filter((x) => x.hasLate)
    .slice(0, 6)
    .forEach((x) => addWithRole(x, '深夜亮灯'));

  // 5. Notable single-visit candidates (potential First Times)
  all
    .filter((x) => x.visits === 1)
    .slice(0, 8)
    .forEach((x) => addWithRole(x, '勇敢初遇'));

  return Array.from(selected.values());
}

function sortExcludedForDisplay(items: MemoryExclusionItem[]): MemoryExclusionItem[] {
  const priority = (item: MemoryExclusionItem): number => {
    const m = item.merchant;
    if (/图文|打印|复印|快印|文印/.test(m)) return 0;
    if (/医院|药房|药店|诊所|体检|门诊/.test(m)) return 1;
    if (/物业|水费|电费|燃气|宽带|话费/.test(m)) return 2;
    if (/食堂|驿站|快递/.test(m)) return 3;
    return item.source === 'cloud-ai' ? 4 : 5;
  };
  return [...items].sort((a, b) => priority(a) - priority(b));
}

/** Deterministic local editorial filter (instant, 100% offline-capable). */
export function curateMemoriesLocally(records: BillRecord[]): MemoryCurationReport {
  const candidates = extractSanitizedMemoryCandidates(records);
  const excluded: MemoryExclusionItem[] = [];
  const seen = new Set<string>();

  // Scan ALL unique merchants in records with deterministic non-memory rules so nothing awkward slips through
  const uniqueMerchants = new Map<string, string>();
  for (const r of records) {
    const key = r.merchantNormalized || r.merchant;
    if (key && !uniqueMerchants.has(key)) {
      uniqueMerchants.set(key, r.category || '其他');
    }
  }

  for (const [merchant, category] of uniqueMerchants.entries()) {
    for (const rule of LOCAL_EXCLUSION_RULES) {
      if (rule.pattern.test(merchant)) {
        if (!seen.has(merchant)) {
          seen.add(merchant);
          excluded.push({
            merchant,
            reason: rule.reason,
            source: 'local-rule',
            category,
          });
        }
        break;
      }
    }
  }

  const keptCount = Math.max(0, candidates.length - excluded.filter((e) => candidates.some((c) => c.name === e.merchant)).length);
  const summary =
    excluded.length > 0
      ? `已替你把 ${excluded.length} 项事务性、缴费或非温情消费温柔请出「回忆杀」，只留下真正有温度的生活瞬间。`
      : '你的账单候选画面都很温柔干净，每一幕都值得放进今年的回忆杀。';

  return {
    excluded: sortExcludedForDisplay(excluded),
    keptCount,
    curatorSummary: summary,
    usedCloudAi: false,
    highlightQuote: '省钱从来不是委屈自己，而是把省下的小钱，留给真正让你发光的时刻。',
  };
}

/**
 * Privacy-safe Cloud AI Editorial Curation:
 * Sends ONLY sanitized merchant names & category labels (ZERO amounts, ZERO dates, ZERO full rows)
 * to `/api/ai/chat/completions`, merging Cloud AI's nuanced semantic judgment with deterministic safety rules.
 */
export async function curateMemoriesWithCloudAi(
  records: BillRecord[],
  options: { allowCloudAi: boolean }
): Promise<MemoryCurationReport> {
  const localReport = curateMemoriesLocally(records);
  if (!options.allowCloudAi) {
    return localReport;
  }

  const status = await checkServerAiStatus();
  if (!status.configured) {
    return localReport;
  }

  const candidates = extractSanitizedMemoryCandidates(records);
  if (candidates.length === 0) {
    return localReport;
  }

  // Send ONLY clean merchant names & category/role tags — ZERO amounts, ZERO dates, ZERO PII
  const compactList = candidates
    .map((c) => `- ${c.name}（分类：${c.category}｜候选幕：${c.roles.join('/')}）`)
    .join('\n');

  const prompt = `你是《微光慢账》2026 年度生活报告的情感主编。下面是一组已经完全脱敏（不含金额、日期、流水）的候选商户名单。
请凭真实生活常识审片：挑出哪些商户【不应该】放进温情、治愈的「回忆杀」画面（例如：打印复印图文店、医院诊所药房体检、物业水电燃气话费宽带、快递驿站、通勤地铁公交、修车五金、还款税务房租保险、无意义二维码收款、纯工具会员/超市机械采购等——避免出现“和打印店/医院久违重逢”的尴尬！），同时保留真正有生活温度的小馆、咖啡、书店、旅行、电影、鲜花、礼物、甜品、聚餐。

候选名单：
${compactList}

请严格返回合法 JSON（不要 Markdown 代码块）：
{
  "exclude": [
    { "name": "必须与名单中商户名完全一致", "reason": "12~24字温柔克制的过滤理由" }
  ],
  "curatorSummary": "25~45字温和朋友口吻的审片说明，告知用户已帮他避开哪些扫兴消费",
  "highlightQuote": "22~38字送给用户「为热爱买单的高光时刻」的一句暖心批注"
}`;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 11_000);

  try {
    const res = await fetch('./api/ai/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        temperature: 0.25,
        messages: [
          {
            role: 'system',
            content:
              '你是一位温柔克制、懂中国真实日常生活语境的年度报告情感主编。严格输出合法 JSON 对象，禁止 Markdown 包裹。',
          },
          { role: 'user', content: prompt },
        ],
      }),
    });

    if (!res.ok) return localReport;
    const data = await res.json();
    const content: string = data?.choices?.[0]?.message?.content || '';
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return localReport;

    const parsed = JSON.parse(jsonMatch[0]) as {
      exclude?: Array<{ name?: string; reason?: string }>;
      curatorSummary?: string;
      highlightQuote?: string;
    };

    const candidateByClean = new Map<string, SanitizedCandidate>();
    candidates.forEach((c) => candidateByClean.set(c.name, c));

    // Map back cleanly to actual merchantNormalized names in records
    const mergedMap = new Map<string, MemoryExclusionItem>();

    // Prioritize Cloud AI's nuanced reasons first
    if (Array.isArray(parsed.exclude)) {
      for (const item of parsed.exclude) {
        const rawName = (item?.name || '').trim();
        if (!rawName) continue;
        // Match against actual records' merchantNormalized so exclusion strictly applies
        const matchedRec = records.find(
          (r) =>
            r.merchantNormalized === rawName ||
            r.merchant === rawName ||
            sanitizeMerchantName(r.merchantNormalized) === rawName
        );
        const exactKey = matchedRec?.merchantNormalized || rawName;
        if (!candidateByClean.has(rawName) && !matchedRec) continue;
        mergedMap.set(exactKey, {
          merchant: exactKey,
          reason: (item?.reason || '事务性或非情感日常消费，已温柔移出回忆杀').trim().slice(0, 34),
          source: 'cloud-ai',
          category: matchedRec?.category || candidateByClean.get(rawName)?.category,
        });
      }
    }

    // Merge deterministic local safety rules for any non-candidate edge cases
    for (const loc of localReport.excluded) {
      if (!mergedMap.has(loc.merchant)) {
        mergedMap.set(loc.merchant, loc);
      }
    }

    const excluded = sortExcludedForDisplay(Array.from(mergedMap.values()));
    return {
      excluded,
      keptCount: Math.max(0, candidates.length - excluded.length),
      curatorSummary:
        parsed.curatorSummary?.trim() ||
        `云端 AI 主编已审片完成，替你把 ${excluded.length} 项不适合放进回忆杀的日常杂项移回查账明细。`,
      usedCloudAi: true,
      model: status.model,
      highlightQuote: parsed.highlightQuote?.trim() || localReport.highlightQuote,
    };
  } catch {
    return localReport;
  } finally {
    window.clearTimeout(timeoutId);
  }
}
