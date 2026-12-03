import type {
  BillRecord,
  LifeAnalysis,
  LocalInsightCandidate,
  RecurringSubscription,
} from '../types';

function stableHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickBySeed<T>(arr: readonly T[], seed: number, offset = 0): T {
  return arr[(seed + offset) % arr.length];
}

function getIsoWeekKey(dateStr: string): string {
  const ms = Date.parse(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(ms)) return 'W01';
  const d = new Date(ms);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const weekNo = Math.max(1, Math.ceil(((ms - yearStart) / 86_400_000 + 1) / 7));
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export interface LocalInsightContext {
  records: BillRecord[];
  spanDays: number;
  totalQuietDays: number;
  seasons: LifeAnalysis['seasons'];
  firstTimes: LifeAnalysis['firstTimes'];
  reunions: LifeAnalysis['reunions'];
  lateNight: LifeAnalysis['lateNight'];
  subscriptions: RecurringSubscription[];
  cityFootprint: LifeAnalysis['cityFootprint'];
}

/**
 * Computes multi-dimensional, strictly anonymized statistical candidates locally
 * (Z-Score anomaly week, merchant Shannon entropy / loyalty ratio, seasonal lift,
 * 5-axis archetype combo, quiet rhythm, milestone gap, and gentle care signals).
 * Zero merchant names, zero PII, zero raw rows are included in candidate text so
 * these candidates can be safely curated by Cloud AI OR composed 100% offline.
 */
export function extractLocalInsightCandidates(ctx: LocalInsightContext): LocalInsightCandidate[] {
  const {
    records,
    spanDays,
    totalQuietDays,
    seasons,
    firstTimes,
    reunions,
    lateNight,
    subscriptions,
    cityFootprint,
  } = ctx;

  const candidates: LocalInsightCandidate[] = [];

  // 1. Z-Score Weekly Pulse Anomaly
  const weekTotals = new Map<string, { spend: number; count: number; month: number }>();
  for (const r of records) {
    const wk = getIsoWeekKey(r.date);
    const cur = weekTotals.get(wk) || { spend: 0, count: 0, month: Number(r.date.slice(5, 7)) || 1 };
    cur.spend += r.amount;
    cur.count += 1;
    weekTotals.set(wk, cur);
  }
  const weekArr = Array.from(weekTotals.entries());
  if (weekArr.length >= 4) {
    const mean = weekArr.reduce((s, [, v]) => s + v.spend, 0) / weekArr.length;
    const variance =
      weekArr.reduce((s, [, v]) => s + Math.pow(v.spend - mean, 2), 0) / weekArr.length;
    const std = Math.sqrt(variance);
    if (std > 10 && mean > 10) {
      let best: { wk: string; z: number; ratio: number; month: number } | null = null;
      for (const [wk, v] of weekArr) {
        const z = (v.spend - mean) / std;
        if (z >= 1.65 && (!best || z > best.z)) {
          best = { wk, z, ratio: v.spend / mean, month: v.month };
        }
      }
      if (best) {
        candidates.push({
          id: 'z-spike',
          kind: 'anomaly',
          score: Math.min(98, Math.round(70 + best.z * 8)),
          headline: `${best.month}月消费脉冲周（高于平时 ${best.ratio.toFixed(1)} 倍）`,
          fact: `在${best.month}月有格外热闹的一周，投入达到了日常周均的 ${best.ratio.toFixed(1)} 倍（Z=${best.z.toFixed(1)}），像是在认真犒劳或奔赴一场重要安排。`,
        });
      }
    }
  }

  // 2. Merchant Concentration vs Explorer Shannon Entropy
  const merchantCounts = new Map<string, number>();
  for (const r of records) {
    const k = r.merchantNormalized || r.merchant;
    if (k) merchantCounts.set(k, (merchantCounts.get(k) || 0) + 1);
  }
  const uniqueMerchants = merchantCounts.size;
  const totalTx = Math.max(1, records.length);
  const topMerchantCount = Math.max(0, ...Array.from(merchantCounts.values()));
  let entropy = 0;
  for (const c of merchantCounts.values()) {
    const p = c / totalTx;
    entropy -= p * Math.log2(p);
  }
  const maxEntropy = uniqueMerchants > 1 ? Math.log2(uniqueMerchants) : 1;
  const normalizedEntropy = uniqueMerchants > 1 ? entropy / maxEntropy : 0;

  if (topMerchantCount >= 6 && topMerchantCount / totalTx >= 0.08) {
    candidates.push({
      id: 'loyalty-regular',
      kind: 'rhythm',
      score: 88,
      headline: `长情回头客（单店最高重逢 ${topMerchantCount} 次）`,
      fact: `面对 ${uniqueMerchants} 个去处，依然把最偏爱的一家反复光顾了 ${topMerchantCount} 次，偏爱熟悉带来的踏实感。`,
    });
  } else if (uniqueMerchants >= 18 && normalizedEntropy >= 0.78) {
    candidates.push({
      id: 'explorer-entropy',
      kind: 'rhythm',
      score: 86,
      headline: `高探索熵漫游者（打卡 ${uniqueMerchants} 个不同去处）`,
      fact: `这一年一共解锁了 ${uniqueMerchants} 个不重样的生活坐标，消费分布广而舒展，总愿意给新鲜体验留一点预算。`,
    });
  }

  // 3. Seasonal Lift (Strongest vs Quietest active season)
  const activeSeasons = Object.values(seasons)
    .map((s) => ({
      label: s.meta.name,
      recordCount: s.recordCount,
      totalSpend: s.records.reduce((sum, r) => sum + r.amount, 0),
    }))
    .filter((s) => s.recordCount > 0 && s.totalSpend > 0);
  if (activeSeasons.length >= 2) {
    const sorted = [...activeSeasons].sort((a, b) => b.totalSpend - a.totalSpend);
    const peak = sorted[0];
    const low = sorted[sorted.length - 1];
    const ratio = low.totalSpend > 0 ? peak.totalSpend / low.totalSpend : 1;
    if (ratio >= 1.45) {
      candidates.push({
        id: 'season-lift',
        kind: 'season',
        score: Math.min(92, Math.round(68 + ratio * 6)),
        headline: `${peak.label}生活温度最高（是${low.label}的 ${ratio.toFixed(1)} 倍）`,
        fact: `四季里你在「${peak.label}」最舍得投入，花费是「${low.label}」的 ${ratio.toFixed(1)} 倍，把一整年最鲜活的节奏留在了那个季节。`,
      });
    }
  }

  // 4. Quiet Zero-Spend Rhythm
  const quietRatio = Math.round((totalQuietDays / Math.max(1, spanDays)) * 100);
  if (totalQuietDays >= 5) {
    candidates.push({
      id: 'quiet-rhythm',
      kind: 'quiet',
      score: quietRatio >= 25 ? 85 : 74,
      headline: `真实零消费安静日 ${totalQuietDays} 天（占比 ${quietRatio}%）`,
      fact: `在 ${spanDays} 天跨度里留出了 ${totalQuietDays} 个一毛没花的安静日子（占 ${quietRatio}%），不用靠买单也能把时间过得很稳。`,
    });
  }

  // 5. Milestone Gap (First Times + Reunion)
  if (reunions[0] && !reunions[0].manual && reunions[0].gapDays >= 30) {
    candidates.push({
      id: 'milestone-gap',
      kind: 'milestone',
      score: 84,
      headline: `相隔 ${reunions[0].gapDays} 天的久违重逢`,
      fact: `一边敢迈出 ${firstTimes.length} 次「人生第一次」的新鲜步子，一边又在隔了 ${reunions[0].gapDays} 天后回到熟悉的老地方坐坐。`,
    });
  } else if (firstTimes.length >= 2) {
    candidates.push({
      id: 'first-times-count',
      kind: 'milestone',
      score: 78,
      headline: `解锁 ${firstTimes.length} 次人生初遇`,
      fact: `这一年留下了 ${firstTimes.length} 次全新的初遇体验，在重复的日常缝隙里替自己打开了新窗口。`,
    });
  }

  // 6. City Footprint
  const wanderCities = cityFootprint.visitedCities.filter((c: { isBase?: boolean }) => !c.isBase);
  if (wanderCities.length >= 2) {
    candidates.push({
      id: 'city-wander',
      kind: 'wander',
      score: 83,
      headline: `跨城足迹 ${wanderCities.length} 座城`,
      fact: `除了常驻生活的节奏，还带着好奇心去往了 ${wanderCities.length} 座远方城市，把地图走成了自己的私藏影集。`,
    });
  }

  // 7. Gentle Care Signal (Late-night + Subscriptions)
  if (lateNight.count >= 3 || subscriptions.length >= 2) {
    const nightPart =
      lateNight.count >= 3
        ? `深夜亮灯 ${lateNight.count} 次（多集中在${lateNight.peakWeekday}）`
        : '夜间作息很稳';
    const subPart =
      subscriptions.length >= 1
        ? `有 ${subscriptions.length} 项持续自动续费可顺手松绑`
        : '订阅非常精简';
    candidates.push({
      id: 'care-signal',
      kind: 'care',
      score: lateNight.count >= 5 || subscriptions.length >= 3 ? 87 : 72,
      headline: `温柔提醒：${nightPart} · ${subPart}`,
      fact: `${nightPart}，同时${subPart}——把漏掉的小钱和晚归的疲惫收回来，留给真正让自己发光的时刻。`,
    });
  }

  // 8. 5-Axis Continuous Archetype Combo
  const nightScore = Math.min(100, lateNight.count * 12);
  const loyaltyScore = Math.min(100, Math.round((topMerchantCount / totalTx) * 380));
  const quietScore = Math.min(100, quietRatio * 2);
  const wanderScore = Math.min(100, wanderCities.length * 28 + Math.round(normalizedEntropy * 35));
  const axes = [
    { key: '深夜守灯人', score: nightScore },
    { key: '老店长情派', score: loyaltyScore },
    { key: '留白生活家', score: quietScore },
    { key: '城市漫游者', score: wanderScore },
  ].sort((a, b) => b.score - a.score);

  if (axes[0].score >= 25) {
    const combo = axes[1].score >= 25 ? `${axes[0].key} × ${axes[1].key}` : axes[0].key;
    candidates.push({
      id: 'archetype-combo',
      kind: 'archetype',
      score: 80,
      headline: `年度生活底色：${combo}`,
      fact: `综合全年节律，你的底色偏向「${combo}」，在热气腾腾的奔忙与安静独处之间找到了自己的平衡。`,
    });
  }

  return candidates.sort((a, b) => b.score - a.score);
}

/**
 * Deterministic Grammar Composer (inspired by RosaeNLG / Tracery):
 * Composes a genuinely personalized, non-cliché offline whisper from the top
 * statistically salient facts, seeded deterministically by the user's ledger stats.
 */
export function composeOfflineWhisper(
  candidates: LocalInsightCandidate[],
  fallbackQuietDays: number,
  seedKey: string
): string {
  const seed = stableHash(seedKey);
  const openers = [
    '翻完这一年的细碎坐标，',
    '不必拿金额丈量这一年，',
    '把一整年的流水摊开在暖灯下，',
    '在快节奏的日子缝隙里，',
  ] as const;
  const closers = [
    '零零碎碎的日常，合起来就是你认真照顾自己的证据。',
    '省下与花出去的每一笔，都在替你托住真正热爱的时刻。',
    '愿新的一年继续按自己的步速，把日子过得温热又踏实。',
  ] as const;

  const nonCare = candidates.filter((c) => c.kind !== 'care' && c.kind !== 'archetype');
  const primary = nonCare[0];
  const secondary = nonCare.find((c) => c.kind !== primary?.kind);

  if (primary && secondary) {
    return `${pickBySeed(openers, seed, 0)}${primary.fact.replace(/。$/, '')}；同时${secondary.fact.replace(/。$/, '')}。${pickBySeed(closers, seed, 1)}`;
  }
  if (primary) {
    return `${pickBySeed(openers, seed, 0)}${primary.fact}${pickBySeed(closers, seed, 2)}`;
  }
  return `${pickBySeed(openers, seed, 1)}那些认真吃下的热饭，还有一毛没花的 ${fallbackQuietDays} 个安静日子，都在证明你有好好照顾自己。`;
}
