import type {
  AiDirectorActionItem,
  AiDirectorBrief,
  BillRecord,
  LifeAnalysis,
  PrivacyMode,
  SamplePersonaId,
} from '../types';
import { getSampleMetaByPersona } from '../data/sampleLedger';
import { checkServerAiStatus, postServerAiTask } from './aiCompanion';
import { buildLedgerSummaryForAi } from './lifeAgent';
import { scrubSensitivePii } from './piiScrubber';

const DIRECTOR_CACHE = new Map<string, AiDirectorBrief>();

export function buildDirectorCacheKey(
  analysis: LifeAnalysis,
  privacyMode: PrivacyMode,
  samplePersona: SamplePersonaId
): string {
  return [
    privacyMode,
    analysis.isSample ? `sample:${samplePersona}` : 'real',
    analysis.dateStart,
    analysis.dateEnd,
    analysis.totalRecords,
    Math.round(analysis.practical.totalSpend),
    analysis.subscriptions.length,
  ].join('|');
}

/**
 * Instant deterministic local Director Brief so the UI is 100% rich and zero-latency
 * during developing animation, offline mode, or local-only privacy mode.
 */
export function buildLocalDirectorBrief(
  analysis: LifeAnalysis,
  _records: BillRecord[],
  samplePersona: SamplePersonaId = 'worker'
): AiDirectorBrief {
  const p = analysis.practical;
  const fav = analysis.favoritePlace;
  const ln = analysis.lateNight;
  const cf = analysis.cityFootprint;
  const dups = Array.isArray(p.duplicateCharges) ? p.duplicateCharges : [];
  const subTotal = analysis.subscriptions.reduce((s, x) => s + x.annualEstimate, 0);
  const topCat = p.categoryBreakdown[0];
  const topExp = p.topExpenses[0];
  const peakSeason = Object.values(analysis.seasons)
    .map((s) => ({
      name: s.meta.name,
      count: s.recordCount,
      spend: s.records.reduce((acc, r) => acc + r.amount, 0),
    }))
    .sort((a, b) => b.spend - a.spend)[0];

  const openingHook = fav
    ? `${analysis.spanDays} 天里，你反复推开「${fav.name}」${fav.visitCount} 次，也留出了 ${analysis.totalQuietDays} 天安静留白。`
    : `${analysis.spanDays} 天共记下 ${analysis.totalRecords} 笔日常，大头花在「${topCat?.name || '日常吃喝'}」，也留出 ${analysis.totalQuietDays} 天留白。`;

  const personaSummary = `全年花掉 ¥${p.totalSpend.toLocaleString()}，重心在「${topCat?.name || '餐饮'}」（占 ${topCat?.pct || 0}%）；${
    analysis.totalQuietDays >= 45
      ? '克制清爽，懂得把钱花在刀刃上。'
      : cf.visitedCities.length >= 3
        ? '舍得为远方与体验买单，日子过得很鲜活。'
        : '烟火气很稳，平时克制、偶尔犒赏自己。'
  }`;

  const actions: AiDirectorActionItem[] = [];
  if (dups.length > 0) {
    const firstDup = dups[0];
    actions.push({
      title: `先核对「${firstDup.merchant.slice(0, 12)}」重扣`,
      detail: `${firstDup.date.slice(5)} 短时连续扣了 ${firstDup.count} 笔 ¥${firstDup.amount.toFixed(0)}，先查原账单确认是否已退。`,
      impactTag: `核对 ¥${Math.round(firstDup.amount * (firstDup.count - 1))}`,
      kind: 'duplicates',
    });
  }
  if (analysis.subscriptions.length > 0) {
    const topSub = [...analysis.subscriptions].sort((a, b) => b.annualEstimate - a.annualEstimate)[0];
    actions.push({
      title: `盘点 ${analysis.subscriptions.length} 项自动续费`,
      detail: `「${topSub.name.slice(0, 10)}」等连续包月一年合计 ¥${subTotal}，把低频项勾进下方止损清单。`,
      impactTag: `年省 ¥${subTotal}`,
      kind: 'subs',
    });
  }
  if (p.budgetPlan) {
    actions.push({
      title: `下月按周留 ¥${p.budgetPlan.suggestedWeeklyCap} 自由额度`,
      detail: `固定底线 ¥${p.budgetPlan.fixedMonthly}/月不动，弹性吃喝按周看一眼，预计月省 ¥${p.budgetPlan.reclaimableMonthly}。`,
      impactTag: `月省 ¥${p.budgetPlan.reclaimableMonthly}`,
      kind: 'budget',
    });
  }
  if (actions.length < 3 && ln.count > 0) {
    actions.push({
      title: `给${ln.peakWeekday}晚上留缓冲`,
      detail: `全年 ${ln.count} 笔深夜消费多集中在${ln.peakWeekday}（共 ¥${Math.round(ln.totalAmount)}），提前备点热饮更护胃。`,
      impactTag: `减负 ¥${Math.round(ln.totalAmount * 0.4)}`,
      kind: 'late-night',
    });
  }

  let proactiveQuestions: [string, string, string];
  if (analysis.isSample) {
    const meta = getSampleMetaByPersona(samplePersona);
    proactiveQuestions = [...meta.featuredQuestions] as [string, string, string];
  } else {
    const q1 =
      dups.length > 0
        ? `帮我核对 ${dups[0].date.slice(5)}「${dups[0].merchant.slice(0, 8)}」那笔疑似重复扣款和全部自动续费`
        : analysis.subscriptions.length > 0
          ? `盘点我这 ${analysis.subscriptions.length} 项自动续费，哪些最值得先关掉？`
          : '帮我总结一下我今年的花钱风格，有哪些容易忽略的小习惯？';
    const q2 = fav
      ? `我今年去「${fav.name.slice(0, 8)}」${fav.visitCount} 次，吃喝和咖啡一共花了多少？`
      : '今年哪几个月份花得最多？是什么拉高了支出？';
    const q3 = p.budgetPlan
      ? `下个月想无痛多攒 ¥${Math.max(200, p.budgetPlan.reclaimableMonthly)}，每周自由预算怎么留？`
      : '下个月想轻轻松松少花点，每周给自己留多少合适？';
    proactiveQuestions = [q1, q2, q3];
  }

  return {
    source: 'local',
    openingHook,
    filmTitle: analysis.annualFilm.filmTitle,
    filmSubtitle: analysis.annualFilm.personaLine,
    personaSummary,
    sceneNotes: {
      seasons: peakSeason
        ? `${peakSeason.name}季是你今年最舒展的一季，累计记下 ${peakSeason.count} 笔生活切片，把鲜活留在了那时。`
        : '四季更迭间，每一次付款都在悄悄替你记住当时的心情与天气。',
      favorite: fav
        ? `一年推门 ${fav.visitCount} 次的「${fav.name}」，早已不只是果腹，更是忙碌日子里最顺手的安稳锚点。`
        : '你喜欢四处尝鲜，不拘泥于同一家小店，把整座城吃出了新鲜感。',
      midnight:
        ln.count > 0 && ln.latestOrder
          ? `${ln.peakWeekday}夜晚最容易晚归，${ln.latestOrder.time} 的那单「${ln.latestOrder.merchant}」替疲惫兜了底，明年早点歇。`
          : '全年几乎没有十点后的疲惫夜宵，作息克制又踏实，已经胜过很多人。',
      wander:
        cf.visitedCities.length > 0
          ? `常驻${cf.baseCity || '熟悉城市'}，又抽空去过 ${cf.visitedCities.map((c) => c.city).slice(0, 3).join('、')}，在安稳和透气间拿捏得很好。`
          : `把这一年安稳扎根在${cf.baseCity || '熟悉城市'}，熟悉街道的四季变化本身就是一种底气。`,
      milestones:
        analysis.reunions[0]
          ? `时隔 ${analysis.reunions[0].gapDays} 天再走进「${analysis.reunions[0].merchantDisplay}」，有些喜欢的味道隔再久都不会陌生。`
          : `今年勇敢试了 ${analysis.firstTimes.length} 次新鲜体验，每一次第一次都在悄悄拓宽你的生活边界。`,
      highlight: topExp
        ? `把最重的一笔 ¥${Math.round(topExp.amount)} 投在「${topExp.merchant}」，不是冲动，是认真犒劳这一年的自己。`
        : '每一笔舍得花出去的犒赏，都在替你把平凡日子点亮一点点。',
      quiet: `全年 ${analysis.totalQuietDays} 天一分钱没花，不被算法和购物车催促的日子，时间真正属于你自己。`,
    },
    optimizeDiagnosis: {
      headline:
        dups.length > 0
          ? `先核对 ${dups.length} 笔疑似扣重，再松绑 ¥${subTotal}/年隐形续费`
          : subTotal > 0
            ? `松绑 ${analysis.subscriptions.length} 项月扣 + 按周控弹性预算，一年无痛留出 ¥${Math.max(subTotal, (p.budgetPlan?.reclaimableMonthly ?? 0) * 12).toLocaleString()}`
            : '账面很清爽，按周留好自由额度就能更从容地攒钱',
      actions: actions.slice(0, 3),
    },
    whisper: analysis.defaultWhisper,
    careNote:
      subTotal > 0
        ? `有 ${analysis.subscriptions.length} 项自动续费一年悄悄扣走 ¥${subTotal}，挑几个不常用的关掉，省下来正好请自己吃顿好的。`
        : '账单结构很干净，记得给忙碌的夜晚多留一点早睡的余地。',
    proactiveQuestions,
  };
}

/**
 * Safely merges Cloud AI JSON into a guaranteed-complete AiDirectorBrief.
 */
export function parseAiDirectorBrief(rawContent: string, fallback: AiDirectorBrief): AiDirectorBrief {
  try {
    const match = rawContent.match(/\{[\s\S]*\}/);
    if (!match) return fallback;
    const parsed = JSON.parse(match[0]) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const pick = (v: unknown, fb: string, minLen = 4): string =>
      typeof v === 'string' && v.trim().length >= minLen ? v.trim() : fb;

    const rawTitle = pick(parsed.filmTitle, fallback.filmTitle, 2);
    const filmTitle = rawTitle.startsWith('《') ? rawTitle : `《${rawTitle.replace(/[《》]/g, '')}》`;

    const sn = (parsed.sceneNotes && typeof parsed.sceneNotes === 'object'
      ? parsed.sceneNotes
      : {}) as Record<string, unknown>;
    const od = (parsed.optimizeDiagnosis && typeof parsed.optimizeDiagnosis === 'object'
      ? parsed.optimizeDiagnosis
      : {}) as Record<string, unknown>;

    const rawActions = Array.isArray(od.actions) ? od.actions : [];
    const validKinds = new Set(['subs', 'duplicates', 'budget', 'late-night', 'general']);
    const inferKind = (title: string, detail: string, rawKind: unknown): AiDirectorActionItem['kind'] => {
      const t = title || '';
      const txt = `${t} ${detail}`;
      if (/重复扣|扣重|同日两笔|申诉|重复入账/.test(t) || /重复扣|扣重|同日两笔|申诉|重复入账/.test(txt)) return 'duplicates';
      if (/预算|每周|额度/.test(t)) return 'budget';
      if (/续费|包月|会员|订阅/.test(t)) return 'subs';
      if (/深夜|熬夜|晚归|夜宵/.test(t)) return 'late-night';
      if (/预算|每周|额度/.test(txt)) return 'budget';
      if (/续费|包月|会员|订阅/.test(txt)) return 'subs';
      if (/深夜|熬夜|晚归|夜宵/.test(txt)) return 'late-night';
      return typeof rawKind === 'string' && validKinds.has(rawKind)
        ? (rawKind as AiDirectorActionItem['kind'])
        : 'general';
    };
    const parsedActions: AiDirectorActionItem[] = rawActions
      .slice(0, 3)
      .map((item) => {
        const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const title = typeof obj.title === 'string' ? obj.title.trim() : '';
        const detail = typeof obj.detail === 'string' ? obj.detail.trim() : '';
        return {
          title,
          detail,
          impactTag: typeof obj.impactTag === 'string' ? obj.impactTag.trim() : '立即可做',
          kind: inferKind(title, detail, obj.kind),
        };
      })
      .filter((a) => a.title.length >= 3 && a.detail.length >= 6);

    const rawQs = Array.isArray(parsed.proactiveQuestions)
      ? parsed.proactiveQuestions.filter((x): x is string => typeof x === 'string' && x.trim().length >= 6).map((x) => x.trim())
      : [];
    const proactiveQuestions: [string, string, string] = [
      rawQs[0] || fallback.proactiveQuestions[0],
      rawQs[1] || fallback.proactiveQuestions[1],
      rawQs[2] || fallback.proactiveQuestions[2],
    ];

    return {
      source: 'cloud',
      openingHook: pick(parsed.openingHook, fallback.openingHook, 10),
      filmTitle,
      filmSubtitle: pick(parsed.filmSubtitle, fallback.filmSubtitle, 6),
      personaSummary: pick(parsed.personaSummary, fallback.personaSummary, 10),
      sceneNotes: {
        seasons: pick(sn.seasons, fallback.sceneNotes.seasons, 10),
        favorite: pick(sn.favorite, fallback.sceneNotes.favorite, 10),
        midnight: pick(sn.midnight, fallback.sceneNotes.midnight, 10),
        wander: pick(sn.wander, fallback.sceneNotes.wander, 10),
        milestones: pick(sn.milestones, fallback.sceneNotes.milestones, 10),
        highlight: pick(sn.highlight, fallback.sceneNotes.highlight, 10),
        quiet: pick(sn.quiet, fallback.sceneNotes.quiet, 10),
      },
      optimizeDiagnosis: {
        headline: pick(od.headline, fallback.optimizeDiagnosis.headline, 8),
        actions: parsedActions.length >= 2 ? parsedActions : fallback.optimizeDiagnosis.actions,
      },
      whisper: pick(parsed.whisper, fallback.whisper, 16),
      careNote: pick(parsed.careNote, fallback.careNote, 10),
      proactiveQuestions,
    };
  } catch {
    return fallback;
  }
}

/**
 * Fetches full Cloud AI Director Brief (regex-scrubbing phones/bank cards/IDs/emails/order IDs)
 * with in-memory caching and seamless local fallback.
 */
export async function requestAiDirectorBrief(
  analysis: LifeAnalysis,
  records: BillRecord[],
  markedSubs: Record<string, boolean>,
  privacyMode: PrivacyMode,
  samplePersona: SamplePersonaId = 'worker',
  signal?: AbortSignal
): Promise<AiDirectorBrief> {
  const fallback = buildLocalDirectorBrief(analysis, records, samplePersona);
  if (privacyMode === 'local-only') {
    return fallback;
  }

  const cacheKey = buildDirectorCacheKey(analysis, privacyMode, samplePersona);
  const cached = DIRECTOR_CACHE.get(cacheKey);
  if (cached) return cached;

  const status = await checkServerAiStatus();
  if (!status.configured) return fallback;

  const summary = buildLedgerSummaryForAi(analysis, records, markedSubs);
  const seasonLine = Object.values(analysis.seasons)
    .map((s) => `${s.meta.name}季${s.recordCount}笔/¥${Math.round(s.records.reduce((a, r) => a + r.amount, 0))}`)
    .join('、');
  const firstsLine = analysis.firstTimes
    .slice(0, 3)
    .map((f) => `${f.stampLabel}「${f.record.merchant}」`)
    .join('、');
  const reunionLine = analysis.reunions[0]
    ? `时隔${analysis.reunions[0].gapDays}天重逢「${analysis.reunions[0].merchantDisplay}」`
    : '暂无跨百天重逢';
  const extraSignals = scrubSensitivePii(
    [
      `四季分布：${seasonLine}`,
      `初遇亮点：${firstsLine || '日常探索'}`,
      `久违重逢：${reunionLine}`,
      analysis.favoritePlace
        ? `最偏爱老店：「${analysis.favoritePlace.name}」${analysis.favoritePlace.visitCount}次（累计¥${analysis.favoritePlace.totalAmount}，常点${analysis.favoritePlace.topItem}）`
        : '偏爱老店：消费分布分散',
    ].join('\n')
  ).text;

  try {
    const res = await postServerAiTask(
      'director-brief',
      {
        ledgerSummary: summary.text,
        extraSignals,
      },
      signal
    );
    if (!res.ok || !res.content) return fallback;
    const merged = parseAiDirectorBrief(res.content, fallback);
    if (merged.source === 'cloud') {
      DIRECTOR_CACHE.set(cacheKey, merged);
    }
    return merged;
  } catch {
    return fallback;
  }
}

/**
 * Generates a rich, scene-specific prompt when the user taps "让 AI 深挖这一幕" on any scene.
 */
export function buildSceneDeepDivePrompt(sceneIndex: number, analysis: LifeAnalysis): string {
  const fav = analysis.favoritePlace;
  const ln = analysis.lateNight;
  const cf = analysis.cityFootprint;
  const topExp = analysis.practical.topExpenses[0];

  switch (sceneIndex) {
    case 1:
      return '结合我春夏秋冬四个季度的花销起伏，分析哪一季最花钱、为什么会有这个波动？';
    case 2:
      return fav
        ? `我今年反复去了「${fav.name}」${fav.visitCount} 次（累计 ¥${fav.totalAmount}），帮我分析我的吃喝和日常小店偏好，顺便看看餐饮占比高不高？`
        : '帮我拆解一下我今年的吃喝和常去小店分布，有哪些小额高频习惯？';
    case 3:
      return ln.count > 0
        ? `结合我全年 ${ln.count} 笔深夜消费（高峰在${ln.peakWeekday}），分析我什么情况下最容易熬夜下单，给我一条不痛苦的调整建议。`
        : '我全年几乎没有深夜消费，结合我的作息和整体花销帮我点评一下今年的生活状态。';
    case 4:
      return cf.visitedCities.length > 0
        ? `结合我去过的 ${cf.visitedCities.map((c) => c.city).slice(0, 3).join('、')} 这些跨城记录，算算我今年旅行与出行花了多少，明年怎么提前攒旅行基金？`
        : `我今年一直扎根在${cf.baseCity || '熟悉城市'}，帮我算算通勤和本地生活花销，如果明年想安排一次短途旅行怎么留预算？`;
    case 5:
      return '结合我今年的初遇体验和久违重逢，点评一下我在「尝鲜」和「怀旧」上的花钱风格。';
    case 6:
      return topExp
        ? `我今年最大一笔是在「${topExp.merchant}」花了 ¥${Math.round(topExp.amount)}，帮我盘点前 3 笔大额支出，评估下是理性悦己还是冲动消费？`
        : '帮我盘点今年最大的几笔单次开销，看看钱花得值不值？';
    case 7:
      return `我今年有 ${analysis.totalQuietDays} 天一分钱没花，结合我的零消费留白规律和月度波动，帮我总结我的消费克制力。`;
    case 8:
      return '针对我今年的自动续费、疑似重复扣款和弹性吃喝，给我排一个最先该动手的止损顺序，并算算下个月每周留多少预算最合适。';
    default:
      return '帮我总结一下我这一年的花钱风格，给我一条最实在的建议。';
  }
}
