import type {
  AnnualFilmMeta,
  BillRecord,
  BudgetPlan,
  CategorySpendItem,
  CityFootprintAnalysis,
  DuplicateChargeAlert,
  FavoritePlaceHighlight,
  FirstTimeMoment,
  GlimmerNote,
  JoyHighlightMoment,
  LateNightCare,
  LatestNightOrder,
  LifeAnalysis,
  MonthlySpendPoint,
  PracticalInsights,
  QuietDayEntry,
  ReceiptLine,
  RecurringSubscription,
  ReunionMoment,
  SeasonChapter,
  SeasonId,
  SmallHabitItem,
  TopExpenseItem,
  WeekdayStat,
} from '../types';
import { getSeasonFromDate, SEASON_META, SEASON_ORDER } from '../data/sampleLedger';
import { analyzeCityFootprints } from './cityFootprint';
import { composeOfflineWhisper, extractLocalInsightCandidates } from './localInsightEngine';

const PERHAPS_PROMPTS: Record<SeasonId, Array<{ full: string; short: string }>> = {
  spring: [
    {
      full: '或许消费了一整个下午的春风与阳光。',
      short: '或许消费了一下午春风与阳光',
    },
    {
      full: '或许在家把窗台收拾干净，听见楼下刚冒芽的树声。',
      short: '或许在窗边晒了一下午暖阳',
    },
    {
      full: '或许沿着熟悉的街道慢慢走了两公里，什么也没急着买。',
      short: '或许沿着春风慢慢走了两公里',
    },
  ],
  summer: [
    {
      full: '或许躲在树荫下，消费了免费的蝉鸣与一阵穿堂风。',
      short: '或许在树荫下消费了免费蝉鸣',
    },
    {
      full: '或许傍晚在阳台吹了会儿凉风，看天色一点点暗下来。',
      short: '或许在阳台吹了会儿夏日凉风',
    },
    {
      full: '或许在家切了冰西瓜，安静地读完半本书。',
      short: '或许窝在家里安安静静读了半本书',
    },
  ],
  autumn: [
    {
      full: '或许今天消费了晚风，或许正好抬头遇见了晚霞。',
      short: '或许今天消费了晚风与晚霞',
    },
    {
      full: '或许在回家的路上停了三分钟，闻到拐角飘来的桂花香。',
      short: '或许在拐角闻见一阵桂花香',
    },
    {
      full: '或许自己煮了一锅热腾腾的晚饭，把手机放到了很远的地方。',
      short: '或许在家安静煮了一顿热晚饭',
    },
  ],
  winter: [
    {
      full: '或许窝在暖灯下，消费了一个什么都不用想的安稳懒觉。',
      short: '或许在暖灯下睡了个安稳懒觉',
    },
    {
      full: '或许泡了一杯热茶，听见窗外起风却觉得屋里很踏实。',
      short: '或许泡了杯热茶听窗外起风',
    },
    {
      full: '或许早早洗完热水澡，把这一天轻轻合上了。',
      short: '或许早早洗完热水澡安稳歇下',
    },
  ],
};

const WEEKDAY_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

const SUBSCRIPTION_HINT_RE =
  /(自动续费|连续包月|月卡|云空间|云端相册|相册空间|iCloud|VIP|订阅|黑胶音乐|视频会员|音乐会员|网盘会员|联合会员|影视超清会员|包月|腾讯视频|爱奇艺|优酷|芒果TV|哔哩哔哩|百度网盘|夸克网盘|WPS|网易云音乐|QQ音乐|喜马拉雅|知乎盐选|ChatGPT|Claude)/i;
const EXPLICIT_SUBSCRIPTION_RE = /(自动续费|连续包月|月卡|包月会员|超级空间包月)/i;
const RETAIL_CLUB_NOISE_RE = /(超市|山姆|盒马|奥乐齐|商超|百货|补给|家庭补给|开市客|Costco)/i;
const UTILITY_NOISE_RE =
  /(中国电信|中国移动|中国联通|话费|流量充值|电费|水费|燃气|物业|宽带|复印|打印|图文|快印|广告|装订|照相|证件照|快递|顺丰|菜鸟|丰巢|驿站|中通|圆通|韵达|申通|极兔|停车|ETC|社保|医保|税务|保险|还呗|借呗|白条|花呗|美团月付|银行卡|加油站|充电桩|医院|诊所|药房|体检|交警|罚款)/i;
const TRANSIT_TICKET_RE =
  /(中铁网络|铁路12306|12306|中国铁路|火车票|高铁|动车|地铁|公交|出行|滴滴|高德打车|T3出行|曹操出行|花小猪|哈啰|青桔|美团单车|天府通|羊城通|深圳通|武汉通|长安通|一卡通|客运|网约车|高速通行)/i;
const BORING_REUNION_RE =
  /(地铁|公交|出行|滴滴|高德打车|哈啰|青桔|美团单车|天府通|羊城通|深圳通|武汉通|长安通|菜站|菜场|生鲜市集|电费|水费|燃气|话费|宽带|物业|自动续费|连续包月|会员|云端|云空间|转账|发红包|红包|群收款|亲属卡|零钱提现|零钱充值|微信转账|中国电信|中国移动|中国联通|复印|打印|图文|快印|广告|快递|顺丰|菜鸟|丰巢|驿站|停车|中铁网络|12306|铁路|火车|高铁)/i;

const RAW_ITEM_NOISE_RE =
  /^(收款方备注[:：]?.*|扫二维码付款.*|二维码收款.*|付款给.*|微信支付.*|支付宝消费.*|商户消费|12306消费|线上消费|线下消费|商品|消费|\/|-|\s*)$/i;

/** Scrub banking/QR protocol boilerplate so cinema cards always read like warm human memories */
export function formatReadableItem(item: string, merchant: string, amount: number): string {
  const trimmed = (item || '').trim();
  if (
    !trimmed ||
    trimmed === merchant ||
    RAW_ITEM_NOISE_RE.test(trimmed) ||
    /收款方备注|二维码收款|扫二维码/.test(trimmed)
  ) {
    return `当日小记 · ¥${amount.toFixed(2)}`;
  }
  const cleaned = trimmed
    .replace(/^收款方备注[:：]\s*/i, '')
    .replace(/^商户消费[-\s:]*/i, '')
    .trim();
  if (!cleaned || RAW_ITEM_NOISE_RE.test(cleaned)) {
    return `当日小记 · ¥${amount.toFixed(2)}`;
  }
  return cleaned;
}

function isPersonalTransfer(r: BillRecord): boolean {
  return /(转账|红包|群收款|亲属卡)/.test(`${r.category} ${r.item}`);
}

const PLATFORM_AGGREGATOR_RE =
  /^(美团|美团外卖|美团点评|饿了么|拼多多|淘宝|天猫|京东|抖音|滴滴|高德|携程|去哪儿|同程|飞猪|支付宝|微信支付|云闪付|财付通|网联|中铁网络|中国铁路|12306|中国电信|中国移动|中国联通|上海拉扎斯|北京三快|深圳腾讯)$/i;

function isUtilityOrBoilerplate(r: BillRecord): boolean {
  return UTILITY_NOISE_RE.test(`${r.merchant} ${r.item} ${r.category}`);
}

function isCommuteOrTicketNoise(r: BillRecord): boolean {
  return (
    r.category === '日常通勤' ||
    TRANSIT_TICKET_RE.test(`${r.merchant} ${r.item} ${r.category}`) ||
    PLATFORM_AGGREGATOR_RE.test(r.merchantNormalized)
  );
}

/** Unified 6-bucket Chinese spending taxonomy shared by analyzer, budget planner & clean CSV export */
export function classifySpendBucket(r: BillRecord): string {
  if (isPersonalTransfer(r)) return '个人转账';
  if (/(餐饮|美食|小食|夜宵|外卖|咖啡|奶茶|饮品)/.test(`${r.category} ${r.merchant}`)) {
    return '餐饮吃喝';
  }
  if (
    !RETAIL_CLUB_NOISE_RE.test(`${r.merchant} ${r.item}`) &&
    (r.category === '数字订阅' || SUBSCRIPTION_HINT_RE.test(`${r.merchant} ${r.item}`))
  ) {
    return '数字订阅';
  }
  if (/(通勤|出行|地铁|公交|12306|铁路|打车)/.test(`${r.category} ${r.merchant}`)) {
    return '交通出行';
  }
  if (/(旅行|游玩|门票|演出|文化|观影|书店|鲜花|兴趣|悦己|购物|服饰)/.test(`${r.category} ${r.merchant}`)) {
    return '旅行与悦己';
  }
  if (/(生鲜|柴米油盐|买菜|超市|山姆|盒马|补给|菜场|菜站)/.test(`${r.category} ${r.merchant}`)) {
    return '买菜居家';
  }
  return '生活日用';
}

// Curated heartwarming "第一次" rules — strictly life experiences, NEVER boring train tickets or copy shops!
const FIRST_TIME_RULES: Array<{ re: RegExp; stamp: string; headline: (r: BillRecord) => string; note: string; weight: number }> = [
  {
    re: /(迪士尼|环球影城|乐园|游乐场|欢乐谷|长隆|海洋馆|水族馆|动物园|嘉年华|马戏)/i,
    stamp: '童话初遇',
    headline: (r) => `第一次踏进「${r.merchantNormalized}」`,
    note: '大人也需要允许自己偶尔钻进一场不讲道理的烟花与童话里。',
    weight: 100,
  },
  {
    re: /(演唱会|Livehouse|音乐节|话剧|脱口秀|音乐会|剧院|剧场|美术馆|博物馆|展览|艺术馆)/i,
    stamp: '现场回响',
    headline: (r) => `第一次奔赴「${r.merchantNormalized}」`,
    note: '灯光暗下来的那一刻，现实的杂音忽然退到了很远的地方。',
    weight: 96,
  },
  {
    re: /(陶艺|手作|油画|画室|花艺|烘焙课|吉他|乐器|潜水|攀岩|滑雪|冲浪|射箭|马术|工坊|体验课)/i,
    stamp: '新奇手艺',
    headline: (r) => `第一次尝试「${r.merchantNormalized}」`,
    note: '为一项全新的好奇心付钱，是送给自己最轻盈的礼物。',
    weight: 94,
  },
  {
    re: /(民宿|度假|温泉|露营|海岛|古镇|景区|国家公园|航空|机票|滑雪场)/i,
    stamp: '远方落脚',
    headline: (r) => `第一次落脚在「${r.merchantNormalized}」`,
    note: '在陌生风景的窗口醒来，连清晨的风都多了一点松弛的新鲜感。',
    weight: 91,
  },
  {
    re: /(鲜花|花店|花事|绿植|植物园|郁金香|盆栽)/i,
    stamp: '一点草木',
    headline: (r) => `第一次在「${r.merchantNormalized}」带回草木`,
    note: '屋子里多出一小束花，空气好像都跟着柔和了几分。',
    weight: 88,
  },
  {
    re: /(书店|独立书店|影城|电影院|瑜伽|网球|羽毛球|游泳|骑行|咖啡馆|手冲|茶室)/i,
    stamp: '安静片刻',
    headline: (r) => `第一次走进「${r.merchantNormalized}」`,
    note: '关掉消息提示的两个小时，世界重新变回自己的节奏。',
    weight: 84,
  },
  {
    re: /(甜品|蛋糕|烘焙|居酒屋|日料|西餐|烤肉|火锅|小酒馆|烧烤)/i,
    stamp: '风味初尝',
    headline: (r) => `第一次尝鲜「${r.merchantNormalized}」`,
    note: '推开一家没去过的小店，把一个寻常夜晚过出了新鲜滋味。',
    weight: 79,
  },
  {
    re: /(围巾|大衣|风衣|香薰|茶具|咖啡机|跑鞋|相机|胶片|织物|悦己|首饰|香水)/i,
    stamp: '郑重犒劳',
    headline: (r) => `第一次在「${r.merchantNormalized}」郑重犒劳自己`,
    note: '好东西会被用很久，而你值得被认真对待。',
    weight: 76,
  },
];

function parseDateMs(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y || new Date().getFullYear(), (m || 1) - 1, d || 1);
}

function formatDateFromMs(ms: number): string {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function diffDays(a: string, b: string): number {
  return Math.round(Math.abs(parseDateMs(b) - parseDateMs(a)) / 86_400_000);
}

function shortDate(dateStr: string): string {
  const parts = dateStr.split('-');
  return `${parts[1] || '01'}.${parts[2] || '01'}`;
}

function dateHash(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return h;
}

function isWarmHighlight(r: BillRecord): boolean {
  if (SUBSCRIPTION_HINT_RE.test(r.merchant) || SUBSCRIPTION_HINT_RE.test(r.item)) return false;
  if (isPersonalTransfer(r) || isUtilityOrBoilerplate(r)) return false;
  if (r.category === '日常通勤' || BORING_REUNION_RE.test(r.merchant)) return false;
  return true;
}

function pickQuietDays(
  records: BillRecord[],
  customQuietNotes: Record<string, string>
): {
  bySeason: Record<SeasonId, QuietDayEntry[]>;
  countsBySeason: Record<SeasonId, number>;
  totalQuietDays: number;
} {
  const bySeason: Record<SeasonId, QuietDayEntry[]> = {
    spring: [],
    summer: [],
    autumn: [],
    winter: [],
  };
  const countsBySeason: Record<SeasonId, number> = {
    spring: 0,
    summer: 0,
    autumn: 0,
    winter: 0,
  };

  if (records.length === 0) return { bySeason, countsBySeason, totalQuietDays: 0 };

  const activeDates = new Set(records.map((r) => r.date));
  const minMs = parseDateMs(records[0].date);
  const maxMs = parseDateMs(records[records.length - 1].date);
  const span = Math.min(Math.round((maxMs - minMs) / 86_400_000), 370);

  const allQuietBySeason: Record<SeasonId, string[]> = {
    spring: [],
    summer: [],
    autumn: [],
    winter: [],
  };

  let totalQuietDays = 0;
  for (let offset = 1; offset < span; offset++) {
    const dStr = formatDateFromMs(minMs + offset * 86_400_000);
    if (!activeDates.has(dStr)) {
      totalQuietDays++;
      allQuietBySeason[getSeasonFromDate(dStr)].push(dStr);
    }
  }

  for (const season of SEASON_ORDER) {
    const candidates = allQuietBySeason[season];
    countsBySeason[season] = candidates.length;
    if (candidates.length === 0) continue;

    // Prefer dates that already have custom notes first, then well-spaced natural quiet dates
    const picked: string[] = [];
    for (const d of candidates) {
      if (customQuietNotes[d]) picked.push(d);
    }
    // Keep 2026-10-18 if present in autumn for natural resonance, plus evenly sampled dates
    if (season === 'autumn' && candidates.includes('2026-10-18') && !picked.includes('2026-10-18')) {
      picked.push('2026-10-18');
    }
    const step = Math.max(1, Math.floor(candidates.length / 3));
    for (let i = Math.floor(step / 2); i < candidates.length && picked.length < 2; i += step) {
      if (!picked.includes(candidates[i])) picked.push(candidates[i]);
    }

    bySeason[season] = picked.slice(0, 2).map((date) => {
      const prompts = PERHAPS_PROMPTS[season];
      const prompt =
        date === '2026-10-18'
          ? prompts[0]
          : prompts[dateHash(date) % prompts.length];
      return {
        date,
        season,
        perhapsText: prompt.full,
        perhapsShort: prompt.short,
        customText: customQuietNotes[date],
      };
    });
  }

  return { bySeason, countsBySeason, totalQuietDays };
}

function isExcludedFromMemories(r: BillRecord, excluded?: ReadonlySet<string>): boolean {
  if (!excluded || excluded.size === 0) return false;
  return excluded.has(r.merchantNormalized) || excluded.has(r.merchant);
}

function detectFirstTimes(
  records: BillRecord[],
  excluded?: ReadonlySet<string>
): FirstTimeMoment[] {
  const seenMerchant = new Set<string>();
  const scored: Array<{ weight: number; item: FirstTimeMoment }> = [];

  for (const r of records) {
    const key = r.merchantNormalized;
    const isFirstSeen = !seenMerchant.has(key);
    seenMerchant.add(key);

    if (r.manualFirst) {
      scored.push({
        weight: 200,
        item: {
          id: `first-${r.id}`,
          record: r,
          season: getSeasonFromDate(r.date),
          stampLabel: '你点亮的初遇',
          headline: `第一次遇见「${r.merchantNormalized}」`,
          gentleNote: r.userNote || '有些第一次不需要多隆重，只要你记得那天的心情就够了。',
          manual: true,
        },
      });
      continue;
    }

    if (!isFirstSeen) continue;
    if (isExcludedFromMemories(r, excluded)) continue;
    if (isPersonalTransfer(r) || isUtilityOrBoilerplate(r) || isCommuteOrTicketNoise(r)) continue;
    if (SUBSCRIPTION_HINT_RE.test(r.merchant) || SUBSCRIPTION_HINT_RE.test(r.item)) continue;

    const hay = `${r.merchant} ${r.item} ${r.category}`;
    const matched = FIRST_TIME_RULES.find((rule) => rule.re.test(hay));
    if (matched) {
      scored.push({
        weight: matched.weight,
        item: {
          id: `first-${r.id}`,
          record: r,
          season: getSeasonFromDate(r.date),
          stampLabel: matched.stamp,
          headline: matched.headline(r),
          gentleNote: r.userNote || matched.note,
          manual: false,
        },
      });
    }
  }

  // Fallback for real short CSVs that don't match specific keywords: pick notable non-recurring first visits
  if (scored.length < 3) {
    const seen = new Set(scored.map((s) => s.item.record.id));
    const merchantCounts = new Map<string, number>();
    for (const r of records) {
      merchantCounts.set(r.merchantNormalized, (merchantCounts.get(r.merchantNormalized) || 0) + 1);
    }
    const fallbacks = records
      .filter(
        (r) =>
          !seen.has(r.id) &&
          merchantCounts.get(r.merchantNormalized) === 1 &&
          !isExcludedFromMemories(r, excluded) &&
          !isPersonalTransfer(r) &&
          !isUtilityOrBoilerplate(r) &&
          !isCommuteOrTicketNoise(r) &&
          !SUBSCRIPTION_HINT_RE.test(r.merchant) &&
          !BORING_REUNION_RE.test(r.merchant)
      )
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 4 - scored.length);

    for (const r of fallbacks) {
      scored.push({
        weight: 50,
        item: {
          id: `first-${r.id}`,
          record: r,
          season: getSeasonFromDate(r.date),
          stampLabel: '唯一一次',
          headline: `今年唯一一次走近「${r.merchantNormalized}」`,
          gentleNote: r.userNote || '一整段时光里只出现过这一次的名字，也许那天恰好走出了一点不一样的路线。',
          manual: false,
        },
      });
    }
  }

  // Curate top 4 finest first-time stories so pacing stays brisk and every card feels precious
  return scored
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 4)
    .map((s) => s.item);
}

function detectReunions(
  records: BillRecord[],
  excluded?: ReadonlySet<string>
): ReunionMoment[] {
  const byMerchant = new Map<string, BillRecord[]>();
  for (const r of records) {
    if (
      isExcludedFromMemories(r, excluded) ||
      isPersonalTransfer(r) ||
      isUtilityOrBoilerplate(r) ||
      isCommuteOrTicketNoise(r) ||
      BORING_REUNION_RE.test(r.merchant) ||
      BORING_REUNION_RE.test(r.item)
    ) {
      continue;
    }
    const list = byMerchant.get(r.merchantNormalized) || [];
    list.push(r);
    byMerchant.set(r.merchantNormalized, list);
  }

  const reunions: ReunionMoment[] = [];

  for (const [merchantDisplay, list] of byMerchant.entries()) {
    if (list.length < 2) continue;
    let bestGap = 0;
    let prevRec: BillRecord | null = null;
    let nextRec: BillRecord | null = null;

    for (let i = 1; i < list.length; i++) {
      const gap = diffDays(list[i - 1].date, list[i].date);
      if (gap >= 45 && gap > bestGap) {
        bestGap = gap;
        prevRec = list[i - 1];
        nextRec = list[i];
      }
    }

    if (prevRec && nextRec && bestGap >= 45) {
      const sFrom = getSeasonFromDate(prevRec.date);
      const sTo = getSeasonFromDate(nextRec.date);
      const crossSeason =
        sFrom !== sTo
          ? `上次推门还是${SEASON_META[sFrom].name}天，再回去已是${SEASON_META[sTo].name}季。熟悉的味道，替你把中间那段奔波接了起来。`
          : `隔了 ${bestGap} 天重新推开同一扇门，有些小店就是这样，不需要天天见，却一直在原地等你。`;

      reunions.push({
        id: `reunion-${merchantDisplay}`,
        merchantDisplay,
        previous: prevRec,
        latest: nextRec,
        gapDays: bestGap,
        visitCount: list.length,
        seasonFrom: sFrom,
        seasonTo: sTo,
        gentleNote: crossSeason,
        manual: false,
      });
    }
  }

  // Include user manually starred reunion entries if short bill
  for (const r of records) {
    if (r.manualReunion && !reunions.some((x) => x.merchantDisplay === r.merchantNormalized)) {
      const s = getSeasonFromDate(r.date);
      reunions.push({
        id: `reunion-manual-${r.id}`,
        merchantDisplay: r.merchantNormalized,
        previous: r,
        latest: r,
        gapDays: 0,
        visitCount: 1,
        seasonFrom: s,
        seasonTo: s,
        gentleNote: r.userNote || '你亲手标出的老地方——哪怕账单里还没记全前尘，你也记得上次来时的样子。',
        manual: true,
      });
    }
  }

  // Curate top 3 warmest reunions so auto-play stays crisp and memorable
  return reunions.sort((a, b) => b.gapDays - a.gapDays).slice(0, 3);
}

/**
 * Advances the subscription billing date month-by-month until it is strictly >= today + 2 days,
 * guaranteeing exported .ics reminders ALWAYS ring in the future even for 2024/2025 historical bills!
 */
function estimateNextBillingDate(latestDate: string): string {
  const [yRaw, mRaw, dRaw] = latestDate.split('-').map(Number);
  let y = yRaw || 2026;
  let m = mRaw || 11;
  const d = Math.min(28, Math.max(1, dRaw || 15));

  const minFuture = new Date();
  minFuture.setHours(0, 0, 0, 0);
  minFuture.setDate(minFuture.getDate() + 3);

  for (let guard = 0; guard < 60; guard++) {
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    const candidate = new Date(y, m - 1, d);
    if (candidate >= minFuture) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function detectSubscriptions(records: BillRecord[]): RecurringSubscription[] {
  const groups = new Map<string, BillRecord[]>();
  for (const r of records) {
    const isExplicitSub =
      r.category === '数字订阅' ||
      EXPLICIT_SUBSCRIPTION_RE.test(r.merchantNormalized) ||
      EXPLICIT_SUBSCRIPTION_RE.test(r.item);
    if (
      isPersonalTransfer(r) ||
      r.category === '日常通勤' ||
      (!isExplicitSub &&
        (/(餐饮美食|日常小食|便利夜宵|柴米油盐|生活日用|居家买菜|鲜花绿植|书店文创)/.test(r.category) ||
          /(地铁|公交|菜站|菜场|生鲜|超市|商超|百货|水果|盒马|山姆|沃尔玛|永辉|叮咚|朴朴|药店|食堂|通勤|豆浆|油条|馄饨|面馆|咖啡|早点|烘焙|便利店|餐厅|奶茶|炸鸡|烧烤)/.test(
            r.merchantNormalized
          )))
    ) {
      continue;
    }
    const key = r.merchantNormalized;
    const list = groups.get(key) || [];
    list.push(r);
    groups.set(key, list);
  }

  const subs: RecurringSubscription[] = [];
  for (const [name, list] of groups.entries()) {
    const distinctMonths = Array.from(new Set(list.map((r) => r.date.slice(0, 7)))).sort();
    const avg = list.reduce((sum, r) => sum + r.amount, 0) / list.length;
    const stableAmount = list.every((r) => Math.abs(r.amount - avg) <= Math.max(3, avg * 0.12));
    const looksLikeSub = SUBSCRIPTION_HINT_RE.test(name) || list.some((r) => SUBSCRIPTION_HINT_RE.test(r.item));

    if ((distinctMonths.length >= 3 && stableAmount) || (looksLikeSub && distinctMonths.length >= 2)) {
      const roundedAvg = Math.round(avg * 100) / 100;
      const annual = Math.round(roundedAvg * 12);
      const bouquets = Math.max(1, Math.round(annual / 35));
      const latestDate = list[list.length - 1].date;
      subs.push({
        id: `sub-${name}`,
        name,
        avgAmount: roundedAvg,
        occurrences: distinctMonths.length,
        annualEstimate: annual,
        latestDate,
        chargeMonths: distinctMonths,
        nextEstimatedDate: estimateNextBillingDate(latestDate),
        source: list[list.length - 1].source,
        friendlyEquiv: `一年下来约 ¥${annual}；如果已经很少打开，停掉它刚好够给明年的自己多买 ${bouquets} 束当季鲜花。`,
      });
    }
  }

  return subs.sort((a, b) => b.annualEstimate - a.annualEstimate).slice(0, 12);
}

function nightMinutesScore(timeStr: string): number {
  const [hhRaw, mmRaw] = (timeStr || '12:00').split(':').map(Number);
  const hh = Number.isFinite(hhRaw) ? hhRaw : 12;
  const mm = Number.isFinite(mmRaw) ? mmRaw : 0;
  // Treat 00:00..04:59 as 24:00..28:59 (latest part of the night!)
  const shiftedHour = hh < 5 ? hh + 24 : hh;
  return shiftedHour * 60 + mm;
}

function detectLateNightCare(
  records: BillRecord[],
  excluded?: ReadonlySet<string>
): LateNightCare {
  const realOrders = records.filter(
    (r) =>
      !isExcludedFromMemories(r, excluded) &&
      !isPersonalTransfer(r) &&
      !SUBSCRIPTION_HINT_RE.test(r.merchant) &&
      !isUtilityOrBoilerplate(r)
  );
  const late = realOrders.filter((r) => {
    const hour = Number(r.time.split(':')[0] || 12);
    return hour >= 22 || hour <= 4;
  });

  // Always extract the single latest order in the entire ledger for the big-tech midnight spotlight!
  let latestRec: BillRecord | null = null;
  let bestNightScore = -1;
  for (const r of late.length > 0 ? late : realOrders) {
    if (r.category === '日常通勤') continue;
    const score = nightMinutesScore(r.time);
    if (score > bestNightScore) {
      bestNightScore = score;
      latestRec = r;
    }
  }

  const latestOrder: LatestNightOrder | null = latestRec
    ? {
        date: latestRec.date,
        time: latestRec.time,
        weekday: WEEKDAY_CN[new Date(parseDateMs(latestRec.date)).getUTCDay()],
        merchant: latestRec.merchantNormalized,
        item: formatReadableItem(latestRec.item, latestRec.merchant, latestRec.amount),
        amount: latestRec.amount,
        isLateNight: late.length > 0,
      }
    : null;

  if (late.length === 0) {
    return {
      count: 0,
      totalAmount: 0,
      peakWeekday: '夜晚',
      peakHourWindow: '22:00 后',
      gentleMessage: '今年几乎没有在十点后下单，你把夜晚稳稳留给了睡眠和自己。',
      microSuggestion: '继续保持这份克制的作息，早睡的人运气都不会太差。',
      samples: [],
      topMerchants: [],
      latestOrder,
    };
  }

  const weekdayCounts = new Map<number, number>();
  const merchantCounts = new Map<string, number>();
  let totalAmount = 0;

  for (const r of late) {
    totalAmount += r.amount;
    const dt = new Date(parseDateMs(r.date));
    const wd = dt.getUTCDay();
    weekdayCounts.set(wd, (weekdayCounts.get(wd) || 0) + 1);
    merchantCounts.set(r.merchantNormalized, (merchantCounts.get(r.merchantNormalized) || 0) + 1);
  }

  let peakWd = 3;
  let peakVal = -1;
  for (const [wd, count] of weekdayCounts.entries()) {
    if (count > peakVal) {
      peakVal = count;
      peakWd = wd;
    }
  }

  const topMerchants = Array.from(merchantCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, count]) => ({ name, count }));

  const peakLabel = WEEKDAY_CN[peakWd];
  return {
    count: late.length,
    totalAmount: Math.round(totalAmount * 100) / 100,
    peakWeekday: peakLabel,
    peakHourWindow: '22:00 — 02:00',
    gentleMessage: `这一年有 ${late.length} 次深夜亮灯，其中「${peakLabel}」最常加班或晚归。再累的夜晚，幸好你还记得给自己点一口热乎的。`,
    microSuggestion: `下个${peakLabel}傍晚如果也觉得紧绷，记得提前半小时收尾，早点回家歇着。`,
    samples: late.slice(-3).reverse(),
    topMerchants,
    latestOrder,
  };
}

/**
 * NetEase "Single Song on Repeat" equivalent for real life bills:
 * Finds the #1 warmest physical/food/coffee/lifestyle shop visited most frequently.
 */
function detectFavoritePlace(
  records: BillRecord[],
  spanDays: number,
  excluded?: ReadonlySet<string>
): FavoritePlaceHighlight | null {
  const groups = new Map<string, BillRecord[]>();
  for (const r of records) {
    if (
      isExcludedFromMemories(r, excluded) ||
      !isWarmHighlight(r) ||
      PLATFORM_AGGREGATOR_RE.test(r.merchantNormalized) ||
      isCommuteOrTicketNoise(r)
    ) {
      continue;
    }
    const key = r.merchantNormalized;
    const list = groups.get(key) || [];
    list.push(r);
    groups.set(key, list);
  }

  let bestName: string | null = null;
  let bestList: BillRecord[] = [];
  for (const [name, list] of groups.entries()) {
    if (list.length > bestList.length) {
      bestName = name;
      bestList = list;
    }
  }

  if (!bestName || bestList.length < 2) return null;

  const visitCount = bestList.length;
  const totalAmount = Math.round(bestList.reduce((s, r) => s + r.amount, 0));
  const avgEveryDays = Math.max(1, Math.round(Math.max(spanDays, 14) / visitCount));
  const topRec = bestList[bestList.length - 1];
  const topItem = formatReadableItem(topRec.item, topRec.merchant, topRec.amount);
  const punchLine =
    avgEveryDays <= 7
      ? `算下来差不多每周都会见一面——它早就不是一家店，是你今年的精神据点。`
      : avgEveryDays <= 25
        ? `平均每 ${avgEveryDays} 天就会再推一次门，熟悉的味道总能把日子稳稳接住。`
        : `四季轮换里一共光顾了 ${visitCount} 回，每次路过都还是觉得这家最合心意。`;

  return {
    name: bestName,
    visitCount,
    totalAmount,
    avgEveryDays,
    firstDate: bestList[0].date,
    lastDate: bestList[bestList.length - 1].date,
    topItem,
    punchLine,
  };
}

function parseTimeToMinutes(timeStr: string): number | null {
  const match = /^(\d{1,2}):(\d{2})/.exec((timeStr || '').trim());
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
}

/**
 * Detects suspected same-day duplicate charges:
 * Same date + same normalized merchant + exact same amount (>= ¥5) occurring within <= 30 minutes.
 * Excludes personal transfers and daily transit/commute tickets to stay calm and accurate.
 */
export function detectDuplicateCharges(records: BillRecord[]): DuplicateChargeAlert[] {
  const groups = new Map<string, Array<{ record: BillRecord; mins: number }>>();

  for (const r of records) {
    if (
      r.amount < 5 ||
      isPersonalTransfer(r) ||
      r.category === '日常通勤' ||
      TRANSIT_TICKET_RE.test(`${r.merchant} ${r.item} ${r.category}`)
    ) {
      continue;
    }
    const mins = parseTimeToMinutes(r.time);
    if (mins === null) continue;
    const key = `${r.date}|${r.merchantNormalized}|${r.amount.toFixed(2)}`;
    const list = groups.get(key) || [];
    list.push({ record: r, mins });
    groups.set(key, list);
  }

  const alerts: DuplicateChargeAlert[] = [];

  for (const entries of groups.values()) {
    if (entries.length < 2) continue;
    entries.sort((a, b) => a.mins - b.mins);

    let cluster: Array<{ record: BillRecord; mins: number }> = [entries[0]];

    const flushCluster = () => {
      if (cluster.length < 2) return;
      const first = cluster[0];
      const last = cluster[cluster.length - 1];
      const gapMinutes = Math.max(0, last.mins - first.mins);
      const amount = Math.round(first.record.amount * 100) / 100;
      const count = cluster.length;
      const times = cluster.map((x) => x.record.time);
      const merchant = first.record.merchantNormalized;
      const date = first.record.date;
      const note =
        gapMinutes === 0
          ? `同天同一分钟内出现 ${count} 笔相同金额（¥${amount.toFixed(2)}），可核对是否重复扫码或漏退款。`
          : `同天 ${gapMinutes} 分钟内出现 ${count} 笔相同金额（¥${amount.toFixed(2)}），可核对是否重复扫码或漏退款。`;

      alerts.push({
        id: `dup-${date}-${merchant}-${amount.toFixed(2)}-${times[0]}`,
        date,
        merchant,
        amount,
        times,
        count,
        gapMinutes,
        note,
      });
    };

    for (let i = 1; i < entries.length; i++) {
      if (entries[i].mins - cluster[0].mins <= 30) {
        cluster.push(entries[i]);
      } else {
        flushCluster();
        cluster = [entries[i]];
      }
    }
    flushCluster();
  }

  return alerts
    .sort((a, b) => b.date.localeCompare(a.date) || (b.times[0] || '').localeCompare(a.times[0] || ''))
    .slice(0, 6);
}

/**
 * Computes an actionable, strictly honest Fixed vs Flexible monthly budget baseline,
 * a weekly discretionary cap rounded to ¥10, and a warm self-care savings framing.
 */
export function computeBudgetPlan(
  records: BillRecord[],
  totalSpend: number,
  spanDays: number,
  subs: RecurringSubscription[],
  smallHabits: SmallHabitItem[],
  discretionaryAnnualTotal: number,
  lateNight: LateNightCare,
  duplicateCharges: DuplicateChargeAlert[]
): BudgetPlan {
  const effectiveMonths = Math.max(1, spanDays / 30.4375);
  const fixedBuckets = new Set(['买菜居家', '交通出行', '生活日用', '数字订阅']);

  let fixedAnnualTotal = 0;
  for (const r of records) {
    if (isPersonalTransfer(r)) continue;
    if (fixedBuckets.has(classifySpendBucket(r))) {
      fixedAnnualTotal += r.amount;
    }
  }

  const avgMonthlyTotal = Math.round(totalSpend / effectiveMonths);
  const fixedMonthly = Math.round(fixedAnnualTotal / effectiveMonths);
  const flexibleMonthly = Math.max(0, avgMonthlyTotal - fixedMonthly);

  const monthlySubs = subs.reduce((sum, sub) => sum + sub.avgAmount, 0);
  const flexibleBaseMonthly =
    flexibleMonthly > 0 ? flexibleMonthly : discretionaryAnnualTotal / effectiveMonths;
  const monthlyLateNight = lateNight.totalAmount / effectiveMonths;

  const reclaimableRaw = monthlySubs + flexibleBaseMonthly * 0.15 + monthlyLateNight * 0.35;
  const maxReclaimable = Math.round((totalSpend / effectiveMonths) * 0.3);
  const reclaimableMonthly = Math.max(0, Math.min(Math.round(reclaimableRaw), maxReclaimable));

  const suggestedWeeklyCap = Math.max(
    80,
    Math.round(Math.max(120, flexibleMonthly - reclaimableMonthly) / 4.33 / 10) * 10
  );

  const annualSaved = reclaimableMonthly * 12;
  const habitMention =
    smallHabits.length > 0 && duplicateCharges.length > 0
      ? `（顺手核对掉 ${duplicateCharges.length} 笔疑似重复扣费，还能再找回一点意外小确幸。）`
      : duplicateCharges.length > 0
        ? `（顺手核对掉 ${duplicateCharges.length} 笔疑似重复扣费，也能轻松追回一笔额外零花。）`
        : '';

  const selfCareGoal =
    reclaimableMonthly <= 0
      ? '你现在的花销节奏已经很轻盈克制，不用刻意拧紧日子，把这份从容留给好好吃饭与散步就好。'
      : annualSaved >= 1800
        ? `每月收拢的 ¥${reclaimableMonthly}，一年多出 ¥${annualSaved}——正好拿去换一趟看海长周末，或给认真生活的自己留一个心愿小荷包。${habitMention}`
        : `每月轻轻收拢 ¥${reclaimableMonthly}，一年也能攒下 ¥${annualSaved}——够换几束当季鲜花、两场喜欢的演出，把细碎流失变成更爱自己的底气。${habitMention}`;

  return {
    fixedMonthly,
    flexibleMonthly,
    suggestedWeeklyCap,
    reclaimableMonthly,
    selfCareGoal,
  };
}

function analyzePracticalInsights(
  records: BillRecord[],
  spanDays: number,
  subscriptions: RecurringSubscription[],
  lateNight: LateNightCare
): PracticalInsights {
  // 1. Small frequent "latte factor / 碎银子" habits (<= ¥35 per order, >= 3 times, real merchants)
  const smallMap = new Map<string, { count: number; total: number }>();
  for (const r of records) {
    if (
      r.amount > 35 ||
      r.category === '日常通勤' ||
      isPersonalTransfer(r) ||
      isUtilityOrBoilerplate(r) ||
      SUBSCRIPTION_HINT_RE.test(r.merchant) ||
      /(地铁|公交|菜站|天府通|羊城通|深圳通|单车|出行)/.test(r.merchant)
    ) {
      continue;
    }
    const prev = smallMap.get(r.merchantNormalized) || { count: 0, total: 0 };
    prev.count += 1;
    prev.total += r.amount;
    smallMap.set(r.merchantNormalized, prev);
  }

  const smallHabits: SmallHabitItem[] = Array.from(smallMap.entries())
    .filter(([, v]) => v.count >= 3 && v.total >= 30)
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 4)
    .map(([name, v]) => {
      const total = Math.round(v.total);
      const avg = Math.round((v.total / v.count) * 10) / 10;
      const note =
        v.count >= 12
          ? `高频日常小确幸，平均每次 ¥${avg}，不知不觉已陪伴了你 ${v.count} 次。`
          : `零碎但熟悉的小开销，平均每次 ¥${avg}。`;
      return { name, count: v.count, totalAmount: total, avgAmount: avg, friendlyNote: note };
    });

  const smallHabitsTotal = smallHabits.reduce((s, h) => s + h.totalAmount, 0);

  // 2. Monday..Sunday spend cadence & 24-hour circadian heartbeat
  const monSunCounts = [0, 0, 0, 0, 0, 0, 0];
  const hourlyCounts = Array.from({ length: 24 }, () => 0);
  const MON_SUN_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  for (const r of records) {
    if (r.category === '日常通勤' || SUBSCRIPTION_HINT_RE.test(r.merchant)) continue;
    const utcDay = new Date(parseDateMs(r.date)).getUTCDay(); // 0=Sun..6=Sat
    const monIdx = utcDay === 0 ? 6 : utcDay - 1;
    monSunCounts[monIdx] += 1;
    const hh = Number((r.time || '12:00').split(':')[0]);
    if (Number.isFinite(hh) && hh >= 0 && hh < 24) {
      hourlyCounts[hh] += 1;
    }
  }
  let peakHour = 19;
  let maxHourCount = -1;
  for (let h = 0; h < 24; h++) {
    if (hourlyCounts[h] > maxHourCount) {
      maxHourCount = hourlyCounts[h];
      peakHour = h;
    }
  }

  const maxDayCount = Math.max(1, ...monSunCounts);
  const weekdayRhythm: WeekdayStat[] = monSunCounts.map((count, dayIndex) => ({
    dayIndex,
    label: MON_SUN_LABELS[dayIndex],
    count,
    ratio: count / maxDayCount,
  }));

  let peakIdx = 0;
  let calmIdx = 0;
  for (let i = 1; i < 7; i++) {
    if (monSunCounts[i] > monSunCounts[peakIdx]) peakIdx = i;
    if (monSunCounts[i] < monSunCounts[calmIdx]) calmIdx = i;
  }

  const peakWeekdayLabel = MON_SUN_LABELS[peakIdx];
  const calmestWeekdayLabel = MON_SUN_LABELS[calmIdx];
  const rhythmNote =
    peakIdx >= 4
      ? `「${peakWeekdayLabel}」是你最常敞开心扉犒劳自己的日子，而「${calmestWeekdayLabel}」最安静克制。`
      : `「${peakWeekdayLabel}」是你最容易用小零食或热饭替自己续命的工作日，「${calmestWeekdayLabel}」则最清爽留白。`;

  const wechatCount = records.filter((r) => r.source === 'wechat').length;
  const alipayCount = records.filter((r) => r.source === 'alipay').length;

  // 3. Honest Annual Spending Truth (Total spend, monthly fluctuations & peak month driver)
  let totalSpend = 0;
  const monthMap = new Map<string, { total: number; count: number; merchants: Map<string, number> }>();
  const activeDateSet = new Set<string>();
  for (const r of records) {
    activeDateSet.add(r.date);
    if (isPersonalTransfer(r)) continue;
    totalSpend += r.amount;
    const ym = r.date.slice(0, 7);
    const entry = monthMap.get(ym) || { total: 0, count: 0, merchants: new Map<string, number>() };
    entry.total += r.amount;
    entry.count += 1;
    entry.merchants.set(r.merchantNormalized, (entry.merchants.get(r.merchantNormalized) || 0) + r.amount);
    monthMap.set(ym, entry);
  }

  const monthlyTotals: MonthlySpendPoint[] = Array.from(monthMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, v]) => ({
      month,
      label: `${Number(month.slice(5, 7))}月`,
      total: Math.round(v.total),
      count: v.count,
    }));

  let peakSpendMonth: PracticalInsights['peakSpendMonth'] = null;
  for (const [month, v] of monthMap.entries()) {
    if (!peakSpendMonth || v.total > peakSpendMonth.total) {
      let topMerchant = '日常支出';
      let topAmt = -1;
      for (const [mName, mAmt] of v.merchants.entries()) {
        if (mAmt > topAmt) {
          topAmt = mAmt;
          topMerchant = mName;
        }
      }
      peakSpendMonth = {
        month,
        label: `${Number(month.slice(5, 7))}月`,
        total: Math.round(v.total),
        topMerchant,
      };
    }
  }

  // 4. Top 3 Biggest Single Expenses & Honest Category Breakdown
  const nonTransfers = records.filter((r) => !isPersonalTransfer(r));
  const topExpenses: TopExpenseItem[] = [...nonTransfers]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3)
    .map((r) => ({
      id: r.id,
      date: r.date,
      merchant: r.merchantNormalized,
      item: formatReadableItem(r.item, r.merchant, r.amount),
      amount: r.amount,
      category: r.category || '日常消费',
    }));

  const bucketMap = new Map<string, { total: number; count: number }>();
  let discretionaryAnnualTotal = 0;
  for (const r of nonTransfers) {
    const bucket = classifySpendBucket(r);
    if (bucket === '餐饮吃喝') {
      discretionaryAnnualTotal += r.amount;
    } else if (bucket === '旅行与悦己') {
      discretionaryAnnualTotal += r.amount * 0.5;
    }
    const prev = bucketMap.get(bucket) || { total: 0, count: 0 };
    prev.total += r.amount;
    prev.count += 1;
    bucketMap.set(bucket, prev);
  }
  const roundedTotalSpend = Math.round(totalSpend);
  const safeTotal = Math.max(1, totalSpend);
  const sortedBuckets = Array.from(bucketMap.entries()).sort((a, b) => b[1].total - a[1].total);
  const topFive = sortedBuckets.slice(0, 5);
  const overflowBuckets = sortedBuckets.slice(5);
  if (overflowBuckets.length > 0) {
    const otherTotal = overflowBuckets.reduce((s, [, v]) => s + v.total, 0);
    const otherCount = overflowBuckets.reduce((s, [, v]) => s + v.count, 0);
    if (otherTotal > 0) {
      topFive.push(['其他支出', { total: otherTotal, count: otherCount }]);
    }
  }

  // Exact financial reconciliation: guarantee sum(total) === roundedTotalSpend and sum(pct) === 100
  const categoryBreakdown: CategorySpendItem[] = topFive.map(([name, v]) => ({
    name,
    total: Math.round(v.total),
    count: v.count,
    pct: Math.max(1, Math.round((v.total / safeTotal) * 100)),
  }));
  if (categoryBreakdown.length > 0 && roundedTotalSpend > 0) {
    const sumTotals = categoryBreakdown.reduce((s, c) => s + c.total, 0);
    const totalDiff = roundedTotalSpend - sumTotals;
    if (totalDiff !== 0) {
      const targetIdx = categoryBreakdown.findIndex((c) => c.name === '其他支出');
      const adjustIdx = targetIdx >= 0 ? targetIdx : 0;
      categoryBreakdown[adjustIdx].total = Math.max(0, categoryBreakdown[adjustIdx].total + totalDiff);
    }
    const sumPcts = categoryBreakdown.reduce((s, c) => s + c.pct, 0);
    const pctDiff = 100 - sumPcts;
    if (pctDiff !== 0) {
      // Adjust the largest bucket cleanly so percentages strictly reconcile to 100%
      categoryBreakdown[0].pct = Math.max(1, categoryBreakdown[0].pct + pctDiff);
    }
  }

  // 5. Exact zero-spend quiet days & dates per calendar month (0..11) for interactive heatmap
  const quietDaysByMonth = Array.from({ length: 12 }, () => 0);
  const quietDatesByMonth: string[][] = Array.from({ length: 12 }, () => []);
  if (records.length >= 2) {
    const minMs = parseDateMs(records[0].date);
    const maxMs = parseDateMs(records[records.length - 1].date);
    const span = Math.min(Math.round((maxMs - minMs) / 86_400_000), 370);
    for (let offset = 1; offset < span; offset++) {
      const dStr = formatDateFromMs(minMs + offset * 86_400_000);
      if (!activeDateSet.has(dStr)) {
        const mIdx = Math.max(0, Math.min(11, Number(dStr.slice(5, 7)) - 1));
        quietDaysByMonth[mIdx] += 1;
        quietDatesByMonth[mIdx].push(dStr);
      }
    }
  }

  // 6. Duplicate charge protection & Monthly Fixed/Flexible Budget Plan
  const duplicateCharges = detectDuplicateCharges(records);
  const budgetPlan = computeBudgetPlan(
    records,
    totalSpend,
    spanDays,
    subscriptions,
    smallHabits,
    discretionaryAnnualTotal,
    lateNight,
    duplicateCharges
  );

  return {
    smallHabits,
    smallHabitsTotal,
    weekdayRhythm,
    hourlyCounts,
    peakHour,
    peakWeekdayLabel,
    calmestWeekdayLabel,
    rhythmNote,
    totalSpend: Math.round(totalSpend),
    monthlyTotals,
    peakSpendMonth,
    topExpenses,
    categoryBreakdown,
    quietDaysByMonth,
    quietDatesByMonth,
    discretionaryAnnualTotal: Math.round(discretionaryAnnualTotal),
    duplicateCharges,
    budgetPlan,
    dualSourceMerged: wechatCount > 0 && alipayCount > 0,
    wechatCount,
    alipayCount,
  };
}

function buildReceiptLines(
  seasons: Record<SeasonId, SeasonChapter>,
  firstTimes: FirstTimeMoment[],
  reunions: ReunionMoment[],
  glimmers: GlimmerNote[],
  totalQuietDays: number
): ReceiptLine[] {
  const lines: ReceiptLine[] = [];

  // 1. Add user's own ¥0.00 glimmers first (100% real!)
  for (const g of glimmers.slice(0, 2)) {
    lines.push({
      id: `rc-g-${g.id}`,
      dateShort: shortDate(g.date),
      label: g.text,
      sublabel: g.tag,
      amount: 0,
      isZeroGlimmer: true,
      isPerhaps: false,
    });
  }

  // 2. Add 1-2 representative first times & reunions
  if (firstTimes[0]) {
    const r = firstTimes[0].record;
    lines.push({
      id: `rc-f-${r.id}`,
      dateShort: shortDate(r.date),
      label: `${firstTimes[0].stampLabel} · ${r.merchantNormalized}`,
      sublabel: r.item,
      amount: r.amount,
      isZeroGlimmer: false,
      isPerhaps: false,
    });
  }

  if (reunions[0] && !reunions[0].manual) {
    const r = reunions[0].latest;
    lines.push({
      id: `rc-r-${r.id}`,
      dateShort: shortDate(r.date),
      label: `隔 ${reunions[0].gapDays} 天重逢 · ${reunions[0].merchantDisplay}`,
      sublabel: r.item,
      amount: r.amount,
      isZeroGlimmer: false,
      isPerhaps: false,
    });
  }

  // 3. Add a warm late-night or curated life-memory highlight (strictly avoiding weekday lunch bowls!)
  const isSpecialMemory = (r: BillRecord) =>
    r.time >= '22:00' ||
    /(鲜花绿植|书店文创|现场演出|文化艺术|旅行游玩|休闲门票|便利夜宵)/.test(r.category) ||
    /(花店|鲜花|书店|咖啡|烘焙|酒馆|Livehouse|演出|影城|展览|乐园|热汤|老鸭粉丝汤|馄饨|火锅)/.test(
      r.merchantNormalized
    );
  const autumnWarm =
    seasons.autumn.highlights.find((r) => isSpecialMemory(r) && !lines.some((l) => l.id.includes(r.id))) ||
    seasons.winter.highlights.find((r) => isSpecialMemory(r) && !lines.some((l) => l.id.includes(r.id))) ||
    seasons.autumn.highlights[0];
  if (autumnWarm && !lines.some((l) => l.id.includes(autumnWarm.id))) {
    lines.push({
      id: `rc-w-${autumnWarm.id}`,
      dateShort: shortDate(autumnWarm.date),
      label: `${autumnWarm.time >= '22:00' ? '夜归热食 · ' : ''}${autumnWarm.merchantNormalized}`,
      sublabel: autumnWarm.item,
      amount: autumnWarm.amount,
      isZeroGlimmer: false,
      isPerhaps: false,
    });
  }

  // 4. Add 1 real zero-spend quiet day with honest "或许……" phrasing (or user's edited real note)
  const quietCandidate =
    seasons.autumn.quietDays[0] ||
    seasons.spring.quietDays[0] ||
    seasons.summer.quietDays[0] ||
    seasons.winter.quietDays[0];

  if (quietCandidate) {
    const shortPerhaps = quietCandidate.customText
      ? quietCandidate.customText
      : quietCandidate.perhapsShort;
    lines.push({
      id: `rc-q-${quietCandidate.date}`,
      dateShort: shortDate(quietCandidate.date),
      label: shortPerhaps,
      sublabel: quietCandidate.customText ? '零消费安静日 · 亲手补记' : '真实零消费日 · 留白一瞥',
      amount: 0,
      isZeroGlimmer: true,
      isPerhaps: !quietCandidate.customText,
    });
  }

  // 5. Add a gentle seasonal treat (prefer curated flower/book/cafe/trip moments over plain weekday lunch)
  const springFlower =
    seasons.spring.highlights.find((r) => isSpecialMemory(r) && !lines.some((l) => l.id.includes(r.id))) ||
    seasons.summer.highlights.find((r) => isSpecialMemory(r) && !lines.some((l) => l.id.includes(r.id))) ||
    seasons.spring.highlights.find((r) => !lines.some((l) => l.id.includes(r.id)));
  if (springFlower && lines.length < 5) {
    lines.push({
      id: `rc-sp-${springFlower.id}`,
      dateShort: shortDate(springFlower.date),
      label: springFlower.merchantNormalized,
      sublabel: springFlower.item,
      amount: springFlower.amount,
      isZeroGlimmer: false,
      isPerhaps: false,
    });
  }

  // Sort chronologically by dateShort for neat receipt reading
  lines.sort((a, b) => a.dateShort.localeCompare(b.dateShort));

  if (totalQuietDays > 0) {
    lines.push({
      id: 'rc-quiet-summary',
      dateShort: '全年',
      label: `一分钱也没花的安静日子 · 共 ${totalQuietDays} 天`,
      sublabel: '那些日子留给了风、休息与自己',
      amount: 0,
      isZeroGlimmer: true,
      isPerhaps: false,
    });
  }

  return lines;
}

function computeAnnualFilm(
  totalQuietDays: number,
  firstTimes: FirstTimeMoment[],
  reunions: ReunionMoment[],
  lateNight: LateNightCare,
  cityFootprint: CityFootprintAnalysis,
  seasons: Record<SeasonId, SeasonChapter>,
  subscriptions: RecurringSubscription[],
  favoritePlace: FavoritePlaceHighlight | null,
  practical: PracticalInsights
): AnnualFilmMeta {
  const hasFireworksOrTrip = firstTimes.some((f) => /童话|现场|远方/.test(f.stampLabel));
  const hasLongReunion = (reunions[0]?.gapDays || 0) >= 120;
  const wanderCount = cityFootprint.visitedCities.filter((c) => !c.isBase).length;
  const latestHour = lateNight.latestOrder
    ? Number((lateNight.latestOrder.time || '12:00').split(':')[0])
    : 12;
  const hasPostMidnightOrder = lateNight.count > 0 && Number.isFinite(latestHour) && latestHour < 5;
  const homeGroceryPct =
    practical.categoryBreakdown
      .filter((c) => c.name === '买菜居家' || c.name === '生活日用')
      .reduce((sum, c) => sum + c.pct, 0) || 0;

  // Determine dominant season to synthesize a genuine personal Annual Aura Color
  const dominantSeason = SEASON_ORDER.reduce<SeasonId>(
    (best, sid) => (seasons[sid].recordCount > seasons[best].recordCount ? sid : best),
    'autumn'
  );
  const auraMap: Record<SeasonId, AnnualFilmMeta['aura']> = {
    spring: {
      name: '绯樱初霁粉',
      hexPrimary: '#F296A8',
      hexSecondary: '#5EEAD4',
      hexGlow: '#FCE8BA',
      poem: '像四月刚拂过河面的风，轻盈、舒展，对世界仍保有第一眼的好奇。',
    },
    summer: {
      name: '碧海晴空靛',
      hexPrimary: '#38BDF8',
      hexSecondary: '#A78BFA',
      hexGlow: '#FDE68A',
      poem: '像盛夏傍晚的海岸天色，自由、透亮，总愿意为一次出走留出勇气。',
    },
    autumn: {
      name: '琥珀晚霞橘',
      hexPrimary: '#F48453',
      hexSecondary: '#FBBF24',
      hexGlow: '#FCE8BA',
      poem: '像十月拐角的一抹落日余晖，温热、从容，把奔波酿成了人间烟火。',
    },
    winter: {
      name: '初雪月光蓝',
      hexPrimary: '#818CF8',
      hexSecondary: '#38BDF8',
      hexGlow: '#FCE8BA',
      poem: '像冬夜窗棂旁的一盏暖灯，克制、笃定，安静里藏着照顾自己的力量。',
    },
  };
  const celadonAura: AnnualFilmMeta['aura'] = {
    name: '春溪青瓷绿',
    hexPrimary: '#34D399',
    hexSecondary: '#5EEAD4',
    hexGlow: '#FCE8BA',
    poem: '像雨后刚洗过的青瓷与溪风，清爽、克制，把底气留给更远的以后。',
  };
  const aura = auraMap[dominantSeason];

  const baseCandidates: string[] = [
    '《晚风、烟花与重逢》',
    cityFootprint.baseCity && wanderCount >= 1
      ? `《从${cityFootprint.baseCity}出发的风》`
      : '《把平凡过成慢电影》',
    lateNight.count >= 4 ? '《夜色里的那一盏热汤》' : '《认真生活的一年》',
    '《隔着时令再推门》',
  ];

  const makeAlts = (primary: string) =>
    [primary, ...baseCandidates.filter((t) => t !== primary)].slice(0, 3);

  if (wanderCount >= 4 && cityFootprint.baseCity) {
    const filmTitle = '《山海、微醺与远方》';
    return {
      filmTitle,
      altFilmTitles: makeAlts(filmTitle),
      personaTag: '漫游城市生活家',
      personaLine: `以「${cityFootprint.baseCity}」为原点走过 ${wanderCount + 1} 座城，见过山海与演出，也把风味酿进日常。`,
      soundtrackNote: '配乐：铁道窗风、手冲香气与深夜爵士',
      aura: auraMap.summer,
    };
  }
  if ((hasPostMidnightOrder && lateNight.count >= 8) || (lateNight.count >= 12 && subscriptions.length >= 4)) {
    const filmTitle = '《凌晨一点的微光手记》';
    return {
      filmTitle,
      altFilmTitles: makeAlts(filmTitle),
      personaTag: '深夜灵感捕手',
      personaLine: '在凌晨台灯与黑胶唱针之间打捞灵感，也记得去海边和窑火旁给自己留一口慢呼吸。',
      soundtrackNote: '配乐：深夜键盘声、黑胶沙响与凌晨热汤面',
      aura: auraMap.winter,
    };
  }
  if (cityFootprint.stayedRooted && totalQuietDays >= 45) {
    const filmTitle = '《把日子过轻的一年》';
    return {
      filmTitle,
      altFilmTitles: makeAlts(filmTitle),
      personaTag: '清风留白生活家',
      personaLine: `把「${cityFootprint.baseCity || '日常'}」过得克制又舒展，留出 ${totalQuietDays} 个零消费安静日，稳稳攒下底气。`,
      soundtrackNote: '配乐：单车铃声、旧书页响与湖面晚风',
      aura: celadonAura,
    };
  }
  if (
    practical.totalSpend >= 24000 &&
    lateNight.count <= 4 &&
    (homeGroceryPct >= 42 || (favoritePlace !== null && favoritePlace.visitCount >= 32 && homeGroceryPct >= 30))
  ) {
    const filmTitle = '《烟火、晚饭与小家》';
    return {
      filmTitle,
      altFilmTitles: makeAlts(filmTitle),
      personaTag: '暖灯人间经营家',
      personaLine: '把清晨吐司、菜场时蔬与周末微风都酿成安稳暖意，一屋灯火就是最好的远方。',
      soundtrackNote: '配乐：吐司炉香、晚饭汤锅声与湖畔微风',
      aura: auraMap.autumn,
    };
  }
  if (totalQuietDays >= 20 && hasFireworksOrTrip && hasLongReunion) {
    const filmTitle = '《晚风、烟花与重逢》';
    return {
      filmTitle,
      altFilmTitles: makeAlts(filmTitle),
      personaTag: '慢热生活收藏家',
      personaLine: '既敢奔赴远方的烟花与海，也懂得在安静无消费的日子里把心放慢。',
      soundtrackNote: '配乐：晚风、热汤与偶遇的街角灯光',
      aura: auraMap.spring,
    };
  }
  if (wanderCount >= 2 && cityFootprint.baseCity) {
    const filmTitle = '《带着风去见几座城》';
    return {
      filmTitle,
      altFilmTitles: makeAlts(filmTitle),
      personaTag: '山海游走生活家',
      personaLine: `以「${cityFootprint.baseCity}」为原点走过 ${wanderCount + 1} 座城，见过不同的晚霞，也总能稳稳落脚。`,
      soundtrackNote: '配乐：铁道微光与久别重逢的晚风',
      aura,
    };
  }
  if (hasFireworksOrTrip && firstTimes.length >= 3) {
    const filmTitle = '《出发去见新风景》';
    return {
      filmTitle,
      altFilmTitles: makeAlts(filmTitle),
      personaTag: '山海初遇冒险家',
      personaLine: '这一年你不断推开没走过的门，用好奇心替平淡日子点亮了好几束光。',
      soundtrackNote: '配乐：窗外的风与夏夜烟花',
      aura,
    };
  }
  if (lateNight.count >= 5) {
    const filmTitle = '《夜色里的那一盏热汤》';
    return {
      filmTitle,
      altFilmTitles: makeAlts(filmTitle),
      personaTag: '温柔夜归治愈派',
      personaLine: '再晚收尾的奔波，你也没忘了用一碗热食或一杯暖饮好好接住自己。',
      soundtrackNote: '配乐：深夜便利店铃声与暖黄台灯',
      aura,
    };
  }
  if (hasLongReunion) {
    const filmTitle = '《隔着时令再推门》';
    return {
      filmTitle,
      altFilmTitles: makeAlts(filmTitle),
      personaTag: '长情老店重逢者',
      personaLine: '不需要每天相见，那些让你安心的熟悉味道，一直替你把四季连在一起。',
      soundtrackNote: '配乐：雨后青石板与推门风铃',
      aura,
    };
  }
  const filmTitle = '《好好照顾自己的一年》';
  return {
    filmTitle,
    altFilmTitles: makeAlts(filmTitle),
    personaTag: '人间烟火慢行者',
    personaLine: '不靠声势浩大的数字定义快乐，把每一顿热饭与留白都过得踏实舒展。',
    soundtrackNote: '配乐：午后日光与纸页微响',
    aura,
  };
}

/**
 * Curates the top 3 heartfelt "为热爱买单的高光时刻" (Joy Highlights):
 * Strictly skips excluded non-memory items (hospitals, utilities, print shops, rent, transfers),
 * celebrating the investments that genuinely nourished joy, travel, culture, or self-care.
 */
function detectJoyHighlights(
  records: BillRecord[],
  excluded?: ReadonlySet<string>
): JoyHighlightMoment[] {
  const scored: Array<{ score: number; record: BillRecord; tag: string; storyLine: string }> = [];
  const seenMerchant = new Set<string>();

  for (const r of records) {
    if (
      r.amount < 45 ||
      isExcludedFromMemories(r, excluded) ||
      isPersonalTransfer(r) ||
      isUtilityOrBoilerplate(r) ||
      isCommuteOrTicketNoise(r) ||
      SUBSCRIPTION_HINT_RE.test(r.merchant) ||
      SUBSCRIPTION_HINT_RE.test(r.item) ||
      BORING_REUNION_RE.test(r.merchant) ||
      /超市|菜站|菜市场|生鲜|山姆|买菜|大润发|永辉|盒马/.test(r.merchant)
    ) {
      continue;
    }

    const hay = `${r.merchant} ${r.item} ${r.category}`;
    let bonus = 0;
    let tag = '自我犒赏';
    let storyLine = '有些钱花出去的瞬间，换来的是很久以后回想起来还会嘴角上扬的记忆。';

    if (/迪士尼|度假|酒店|民宿|机票|景区|门票|帆船|海洋|音乐节|演唱会|演出|话剧|旅游|游玩/.test(hay)) {
      bonus = 240;
      tag = '远行与烟火';
      storyLine = '把奔波按下暂停键，亲手给自己买了一张通往广阔世界与快乐的入场券。';
    } else if (/陶艺|书店|影城|电影|画展|美术馆|乐器|鲜花|摄影|手作|课程|吉他|胶片/.test(hay)) {
      bonus = 210;
      tag = '精神滋养';
      storyLine = '为眼睛、耳朵和心里的热爱留了一块自留地，这笔投入比任何账单都值。';
    } else if (/围巾|礼盒|礼物|数码|耳机|键盘|相机|护肤|香薰|手表|悦己|运动|跑鞋|装备/.test(hay)) {
      bonus = 185;
      tag = '认真爱自己';
      storyLine = '辛苦了这么久，挑一件真正喜欢的好物送给自己，你完全值得这份偏爱。';
    } else if (/铜锅|火锅|聚餐|日料|法餐|西餐|蛋糕|烤肉|海鲜|咖啡|茶馆|大餐/.test(hay)) {
      bonus = 155;
      tag = '热气腾腾';
      storyLine = '和重要的人——或者认真对待自己的那一天，好好吃下了一顿发光的饭。';
    } else {
      bonus = 95;
    }

    const score = bonus + Math.min(260, Math.sqrt(r.amount) * 9);
    scored.push({ score, record: r, tag, storyLine });
  }

  scored.sort((a, b) => b.score - a.score);
  const picked: JoyHighlightMoment[] = [];
  const usedTags = new Set<string>();
  const usedDates = new Set<string>();

  // First pass: ensure 3 diverse dimensions of self-love (distinct tag & date, zero repeated story copy)
  for (const cand of scored) {
    if (seenMerchant.has(cand.record.merchantNormalized)) continue;
    if (usedTags.has(cand.tag) || usedDates.has(cand.record.date)) continue;
    seenMerchant.add(cand.record.merchantNormalized);
    usedTags.add(cand.tag);
    usedDates.add(cand.record.date);
    const d = cand.record.date;
    const dateCn = `${Number(d.slice(5, 7))} 月 ${Number(d.slice(8, 10))} 日`;
    picked.push({
      record: cand.record,
      tag: cand.tag,
      dateCn,
      storyLine: cand.storyLine,
    });
    if (picked.length >= 3) break;
  }

  // Fallback pass if ledger has fewer than 3 distinct tags
  if (picked.length < 3) {
    for (const cand of scored) {
      if (seenMerchant.has(cand.record.merchantNormalized)) continue;
      seenMerchant.add(cand.record.merchantNormalized);
      const d = cand.record.date;
      const dateCn = `${Number(d.slice(5, 7))} 月 ${Number(d.slice(8, 10))} 日`;
      picked.push({
        record: cand.record,
        tag: cand.tag,
        dateCn,
        storyLine: cand.storyLine,
      });
      if (picked.length >= 3) break;
    }
  }

  return picked;
}

export function analyzeLifeLedger(
  recordsInput: BillRecord[],
  glimmers: GlimmerNote[],
  customQuietNotes: Record<string, string>,
  options: {
    sourceLabel: string;
    isSample: boolean;
    excludedMerchants?: ReadonlySet<string>;
  }
): LifeAnalysis {
  const excludedMerchants = options.excludedMerchants;
  const records = [...recordsInput].sort((a, b) =>
    `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
  );

  const dateStart = records[0]?.date || '2026-01-01';
  const dateEnd = records[records.length - 1]?.date || '2026-12-02';
  const spanDays = records.length > 1 ? Math.max(1, diffDays(dateStart, dateEnd)) : 1;
  const isShortSpan = spanDays < 45;

  const {
    bySeason: quietBySeason,
    countsBySeason: quietCountsBySeason,
    totalQuietDays,
  } = pickQuietDays(records, customQuietNotes);

  const seasons = {} as Record<SeasonId, SeasonChapter>;
  const usedWarmestShops = new Set<string>();
  for (const season of SEASON_ORDER) {
    const sRecords = records.filter((r) => getSeasonFromDate(r.date) === season);
    const sHighlights = sRecords.filter(isWarmHighlight);
    const shopCounts = new Map<string, number>();
    for (const r of sHighlights) {
      if (
        isExcludedFromMemories(r, excludedMerchants) ||
        BORING_REUNION_RE.test(r.merchant) ||
        PLATFORM_AGGREGATOR_RE.test(r.merchantNormalized)
      ) {
        continue;
      }
      shopCounts.set(r.merchantNormalized, (shopCounts.get(r.merchantNormalized) || 0) + 1);
    }
    let warmestShop: string | null = null;
    let bestCount = 0;
    for (const [shop, c] of shopCounts.entries()) {
      if (
        c > bestCount ||
        (c === bestCount &&
          c > 0 &&
          warmestShop !== null &&
          usedWarmestShops.has(warmestShop) &&
          !usedWarmestShops.has(shop))
      ) {
        bestCount = c;
        warmestShop = shop;
      }
    }
    if (warmestShop) usedWarmestShops.add(warmestShop);

    seasons[season] = {
      meta: SEASON_META[season],
      records: sRecords,
      highlights: sHighlights,
      quietDays: quietBySeason[season],
      glimmers: glimmers.filter((g) => g.season === season),
      warmestShop,
      recordCount: sHighlights.length,
      quietDayCount: quietCountsBySeason[season],
    };
  }

  const firstTimes = detectFirstTimes(records, excludedMerchants);
  const reunions = detectReunions(records, excludedMerchants);
  const joyHighlights = detectJoyHighlights(records, excludedMerchants);
  const subscriptions = detectSubscriptions(records);
  const lateNight = detectLateNightCare(records, excludedMerchants);
  const favoritePlace = detectFavoritePlace(records, spanDays, excludedMerchants);
  const cityFootprint = analyzeCityFootprints(records);
  const practical = analyzePracticalInsights(records, spanDays, subscriptions, lateNight);
  const receiptLines = buildReceiptLines(seasons, firstTimes, reunions, glimmers, totalQuietDays);

  const localInsights = extractLocalInsightCandidates({
    records,
    spanDays,
    totalQuietDays,
    seasons,
    firstTimes,
    reunions,
    lateNight,
    subscriptions,
    cityFootprint,
  });
  const defaultWhisper = composeOfflineWhisper(
    localInsights,
    totalQuietDays,
    `${records.length}|${spanDays}|${totalQuietDays}|${dateStart}|${dateEnd}`
  );

  const annualFilm = computeAnnualFilm(
    totalQuietDays,
    firstTimes,
    reunions,
    lateNight,
    cityFootprint,
    seasons,
    subscriptions,
    favoritePlace,
    practical
  );

  return {
    sourceLabel: options.sourceLabel,
    isSample: options.isSample,
    dateStart,
    dateEnd,
    spanDays,
    isShortSpan,
    totalRecords: records.length,
    totalQuietDays,
    seasons,
    firstTimes,
    reunions,
    joyHighlights,
    subscriptions,
    lateNight,
    favoritePlace,
    cityFootprint,
    practical,
    receiptLines,
    defaultWhisper,
    localInsights,
    sealText: '好好生活',
    annualFilm,
  };
}
