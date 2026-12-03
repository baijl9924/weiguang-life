import type { BillRecord, CityFootprintAnalysis, CityTrip, CityWanderSpot, SeasonId } from '../types';
import { getSeasonFromDate, SEASON_META } from '../data/sampleLedger';

/**
 * Strip ubiquitous Chinese regional dish / brand names BEFORE scanning for city coordinates
 * so eating "兰州拉面" or "重庆小面" or "三明治" never triggers a phantom flight!
 */
const DISH_BRAND_NOISE_RE =
  /(三明治|大理石|开封菜|德州扑克|兰州拉面|兰州牛肉面|重庆小面|重庆老火锅|重庆火锅|重庆鸡公煲|北京烤鸭|老北京|上海青|长沙臭豆腐|武汉热干面|柳州螺蛳粉|桂林米粉|扬州炒饭|南京盐水鸭|南京鸭血粉丝|哈尔滨红肠|东北烤冷面|东北饺子|新疆炒米粉|新疆大盘鸡|成都冒菜|成都串串|四川麻辣烫|杭州小笼包|天津煎饼|潮汕牛肉|广式早茶|云南米线|云南过桥米线|陕西肉夹馍|西安凉皮|西安肉夹馍|河南烩面|河南胡辣汤|南昌拌粉|绵阳米粉|乐山钵钵鸡|乐山跷脚牛肉|宜宾燃面|内江牛肉面|贵阳酸汤|台湾手抓饼|澳门豆捞|香港蛋仔|海南鸡饭|大连焖子|青岛啤酒|燕京啤酒|泸州老窖|绍兴黄酒|金华火腿|德州扒鸡|阜阳格拉条|徐州烧烤|淄博烧烤|延边冷面|衢州鸭头|温州瘦肉丸|沙县小吃|衡阳鱼粉|常德牛肉粉|正新鸡排)/g;

/**
 * Online / internet / fintech / e-commerce corporate registration prefixes that contain
 * headquarters city names (e.g. "深圳市腾讯计算机系统", "北京三快在线科技", "上海寻梦信息", "杭州网易").
 * Excluding these prevents online orders from pretending you flew to Shenzhen or Beijing!
 */
const ONLINE_CORPORATE_RE =
  /(科技|网络|信息|电子|商务|传媒|软件|系统|有限|公司|腾讯|财付通|微信支付|支付宝|美团|三快|拉扎斯|寻梦|拼多多|淘宝|天猫|京东|抖音|字节|快手|网易|哔哩|中铁网络|携程|去哪儿|同程|飞猪|饿了么|云计算|数据|支付|保险|证券|银行|基金|资管|小额贷款|消费金融|通信|运营商)/;

/** Physical transit & unmistakable venue exceptions (even if company name includes 有限/公司) */
const PHYSICAL_LOCAL_CUE_RE =
  /(地铁|公交|轨道|通卡|天府通|羊城通|深圳通|武汉通|长安通|一卡通|机场|火车站|客运站|迪士尼|海洋乐园|游乐场|欢乐谷|长隆|景区|公园|博物|美术馆|酒店|民宿|青旅|咖啡|书店|菜市场|早点|涮肉|拉面|鲜花|便利店|超市|食堂|大学|学院|医院)/;

/** Transit card & unmistakable landmark aliases -> Canonical Chinese city name */
const ALIAS_CITY_MAP: Array<[RegExp, string]> = [
  [/(天府通|成都地铁|双流机场|天府国际机场|春熙路|宽窄巷子|锦里)/, '成都'],
  [/(羊城通|广州地铁|白云机场|珠江新城)/, '广州'],
  [/(深圳通|深圳地铁|宝安机场|福田口岸)/, '深圳'],
  [/(上海地铁|上海迪士尼|虹桥机场|浦东机场|陆家嘴|静安寺|外滩)/, '上海'],
  [/(北京地铁|京津冀一卡通|首都机场|大兴机场|北京环球|中关村|三里屯)/, '北京'],
  [/(杭州地铁|杭港地铁|萧山机场|西湖景区|灵隐寺)/, '杭州'],
  [/(南京地铁|禄口机场|夫子庙|新街口)/, '南京'],
  [/(武汉通|武汉地铁|天河机场|黄鹤楼|光谷)/, '武汉'],
  [/(长安通|西安地铁|咸阳机场|大唐不夜城|兵马俑)/, '西安'],
  [/(重庆轨道|重庆地铁|江北机场|洪崖洞|解放碑)/, '重庆'],
  [/(长沙地铁|黄花机场|橘子洲|五一广场)/, '长沙'],
  [/(青岛地铁|胶东机场|八大关|栈桥|崂山|青岛北)/, '青岛'],
  [/(环球融创海洋乐园|仁寿|眉山)/, '眉山'],
  [/(苏州地铁|姑苏|平江路|金鸡湖)/, '苏州'],
  [/(厦门地铁|高崎机场|鼓浪屿|曾厝垵)/, '厦门'],
  [/(昆明地铁|长水机场|滇池)/, '昆明'],
  [/(郑州地铁|新郑机场)/, '郑州'],
  [/(天津地铁|滨海机场)/, '天津'],
  [/(沈阳地铁|桃仙机场)/, '沈阳'],
  [/(哈尔滨地铁|太平机场|冰雪大世界|中央大街)/, '哈尔滨'],
  [/(大连地铁|周水子机场|星海广场)/, '大连'],
  [/(长春地铁|龙嘉机场|长春站)/, '长春'],
  [/(吉林站|吉林市)/, '吉林'],
  [/(合肥地铁|新桥机场)/, '合肥'],
  [/(福州地铁|长乐机场|三坊七巷)/, '福州'],
  [/(济南地铁|遥墙机场|趵突泉|大明湖)/, '济南'],
  [/(南宁地铁|吴圩机场)/, '南宁'],
  [/(贵阳地铁|龙洞堡机场)/, '贵阳'],
  [/(南昌地铁|昌北机场|滕王阁)/, '南昌'],
  [/(太原地铁|武宿机场)/, '太原'],
  [/(石家庄地铁|正定机场)/, '石家庄'],
  [/(兰州地铁|中川机场)/, '兰州'],
  [/(乌鲁木齐地铁|地窝堡机场)/, '乌鲁木齐'],
  [/(三亚凤凰|亚龙湾|蜈支洲|三亚)/, '三亚'],
  [/(海口美兰|海口市)/, '海口'],
  [/(大理古城|洱海)/, '大理'],
  [/(丽江古城|玉龙雪山|丽江)/, '丽江'],
  [/(布达拉宫|拉萨)/, '拉萨'],
];

const MAJOR_CITIES = [
  '北京', '上海', '广州', '深圳', '成都', '杭州', '重庆', '武汉', '西安', '苏州',
  '南京', '长沙', '天津', '郑州', '东莞', '青岛', '沈阳', '宁波', '昆明', '无锡',
  '佛山', '合肥', '大连', '福州', '厦门', '哈尔滨', '济南', '温州', '南宁', '长春',
  '泉州', '石家庄', '贵阳', '南昌', '金华', '常州', '南通', '嘉兴', '太原', '徐州',
  '惠州', '珠海', '中山', '台州', '烟台', '兰州', '绍兴', '海口', '扬州', '汕头',
  '湖州', '盐城', '潍坊', '保定', '镇江', '洛阳', '泰州', '乌鲁木齐', '临沂', '唐山',
  '漳州', '赣州', '廊坊', '呼和浩特', '芜湖', '桂林', '银川', '揭阳', '三亚', '遵义',
  '江门', '济宁', '莆田', '湛江', '绵阳', '淮安', '连云港', '淄博', '宜昌', '邯郸',
  '上饶', '柳州', '舟山', '咸阳', '九江', '衡阳', '威海', '宁德', '阜阳', '株洲',
  '丽水', '南阳', '襄阳', '大庆', '沧州', '信阳', '岳阳', '商丘', '肇庆', '清远',
  '滁州', '龙岩', '荆州', '蚌埠', '新乡', '鞍山', '湘潭', '马鞍山', '三明', '潮州',
  '梅州', '秦皇岛', '南平', '吉林', '安庆', '泰安', '宿迁', '包头', '郴州', '韶关',
  '邢台', '茂名', '德阳', '宜宾', '泸州', '南充', '达州', '乐山', '眉山', '内江',
  '自贡', '遂宁', '广安', '广元', '雅安', '攀枝花', '西昌', '丽江', '大理', '拉萨',
  '西宁', '日照', '东营', '聊城', '德州', '滨州', '菏泽', '枣庄', '开封', '安阳',
  '焦作', '许昌', '周口', '驻马店', '平顶山', '北海', '玉林', '曲靖', '玉溪',
  '宝鸡', '渭南', '汉中', '延安', '大同', '长治', '运城', '晋中', '承德', '张家口',
  '衡水', '锦州', '营口', '盘锦', '丹东', '延吉', '齐齐哈尔', '牡丹江', '佳木斯',
  '黄山', '六安', '宣城', '铜陵', '淮南', '景德镇', '萍乡', '宜春', '抚州', '吉安',
  '衢州', '常德', '益阳', '邵阳', '怀化', '娄底', '永州', '张家界', '十堰', '黄冈',
  '孝感', '荆门', '咸宁', '恩施', '香港', '澳门',
];

const AMBIGUOUS_CITIES = new Set([
  '三明', '南平', '中山', '吉林', '大同', '朝阳', '白银', '和平', '开封', '延安', '日照', '海口', '德州', '金华',
]);

const LOCATION_CUE_RE =
  /(市|区|县|镇|乡|站|北站|东站|南站|西站|机场|地铁|公交|轨道|高速|酒店|宾馆|民宿|景区|公园|乐园|医院|大学|学院|分店|店|广场|路|街|巷|客运|出行|文旅|博物|纪念馆)/;

const CITY_REGEX = new RegExp(`(${MAJOR_CITIES.join('|')})`, 'g');

function detectHolidayName(dateStr: string): string | null {
  const mmdd = dateStr.slice(5);
  if (mmdd >= '01-20' && mmdd <= '02-26') return '春节';
  if (mmdd >= '04-02' && mmdd <= '04-07') return '清明';
  if (mmdd >= '04-30' && mmdd <= '05-06') return '五一';
  if (mmdd >= '05-29' && mmdd <= '06-22') return '端午';
  if (mmdd >= '09-14' && mmdd <= '10-09') return '中秋国庆';
  return null;
}

function parseDateMs(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y || 2026, (m || 1) - 1, d || 1);
}

function diffDays(a: string, b: string): number {
  return Math.round(Math.abs(parseDateMs(b) - parseDateMs(a)) / 86_400_000);
}

export function extractCityFromRecord(r: BillRecord): string | null {
  const fullRaw = `${r.merchant} ${r.item}`;
  // Skip pure online tech/platform companies whose registered HQ city is NOT where the user stood
  if (ONLINE_CORPORATE_RE.test(r.merchant) && !PHYSICAL_LOCAL_CUE_RE.test(fullRaw)) {
    return null;
  }

  const raw = fullRaw.replace(DISH_BRAND_NOISE_RE, ' ');

  for (const [re, city] of ALIAS_CITY_MAP) {
    if (re.test(raw)) return city;
  }

  CITY_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = CITY_REGEX.exec(raw)) !== null) {
    const city = match[1];
    const after = raw.slice(match.index + city.length, match.index + city.length + 6);
    const before = raw.slice(Math.max(0, match.index - 4), match.index);
    const hasCue = LOCATION_CUE_RE.test(after) || LOCATION_CUE_RE.test(before);
    if (AMBIGUOUS_CITIES.has(city) && !hasCue) {
      continue;
    }
    return city;
  }
  return null;
}

function buildWanderStory(
  city: string,
  baseCity: string | null,
  trip: CityTrip,
  tripCount: number
): string {
  const dateLabel =
    trip.startDate === trip.endDate
      ? trip.startDate.slice(5).replace('-', '.')
      : `${trip.startDate.slice(5).replace('-', '.')} — ${trip.endDate.slice(5).replace('-', '.')}`;
  const seasonName = SEASON_META[trip.season].name;

  if (trip.holidayName === '春节') {
    return `春节前后（${dateLabel}），账单坐标从「${baseCity || '日常'}」切到了「${city}」——或许是回了趟家，或许是去见了很久没见的人。`;
  }
  if (trip.holidayName === '中秋国庆' || trip.holidayName === '清明') {
    return `${trip.holidayName}那几天（${dateLabel}），你在「${city}」留下了脚步——或许是赴一场久违的团聚，或许只是换一座城吹吹风。`;
  }
  if (trip.holidayName === '五一' || trip.holidayName === '端午') {
    return `${trip.holidayName}小长假（${dateLabel}），坐标落在了「${city}」——或许是攒了很久的一次散心，把日常的疲惫轻轻卸了下来。`;
  }
  if (tripCount >= 2) {
    return `这一年里，你在不同季节 ${tripCount} 次走近「${city}」——或许那里有让你牵挂的人，或许有不用看导航也能找到的熟悉街角。`;
  }
  return `${seasonName}天里（${dateLabel}），你的坐标在「${city}」停留过——或许是一场说走就走的游走，或许是一次忙里偷闲的偶遇。`;
}

/**
 * Pure local city-wander footprint analyzer.
 * Celebrates real physical travel with humble "或许……" reflections (never forcing "老家" labels!),
 * and switches to a warm rooted-life narrative when the user spent the whole year in one place.
 */
export function analyzeCityFootprints(records: BillRecord[]): CityFootprintAnalysis {
  const hitsByCity = new Map<string, BillRecord[]>();
  const allSeasonDays: Record<SeasonId, Set<string>> = {
    spring: new Set(),
    summer: new Set(),
    autumn: new Set(),
    winter: new Set(),
  };

  for (const r of records) {
    allSeasonDays[getSeasonFromDate(r.date)].add(r.date);
    const city = extractCityFromRecord(r);
    if (!city) continue;
    const list = hitsByCity.get(city) || [];
    list.push(r);
    hitsByCity.set(city, list);
  }

  const fallbackSeasonCounts: Record<SeasonId, number> = {
    spring: allSeasonDays.spring.size,
    summer: allSeasonDays.summer.size,
    autumn: allSeasonDays.autumn.size,
    winter: allSeasonDays.winter.size,
  };

  if (hitsByCity.size === 0) {
    const activeDays = new Set(records.map((r) => r.date)).size;
    return {
      baseCity: null,
      baseDays: activeDays,
      visitedCities: [],
      trips: [],
      stayedRooted: true,
      rootedSeasonCounts: fallbackSeasonCounts,
      headline: '这一年，把日子安稳地过在熟悉的风里',
      subtitle: '不必总在远方才算风景，把身边的三餐四季过踏实，本身就是很温柔的一趟旅程。',
      rootedPoem: `账单里没有频繁跨城奔波的喧嚣，却稳稳记下了 ${activeDays} 个有烟火气的日常。或许你正悄悄把生活扎根在最顺心的半径里。`,
    };
  }

  const strictFilter = records.length > 80;
  const cityStats: Array<{
    city: string;
    records: BillRecord[];
    distinctDays: string[];
    trips: CityTrip[];
  }> = [];

  for (const [city, list] of hitsByCity.entries()) {
    const sorted = [...list].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    const daySet = Array.from(new Set(sorted.map((r) => r.date))).sort();

    if (strictFilter && daySet.length === 1 && sorted.length === 1) {
      const sample = sorted[0];
      const strongContext =
        /(地铁|机场|火车站|迪士尼|海洋乐园|景区|酒店|民宿|公园|博物|八大关|青岛北|不夜城|古城|老街|洪崖洞|鼓浪屿|沙茶面|宽窄|春熙|外滩|西湖|长安|大唐)/.test(
          `${sample.merchant} ${sample.item}`
        );
      if (!strongContext) continue;
    }

    const trips: CityTrip[] = [];
    let segStart = daySet[0];
    let segEnd = daySet[0];
    let segRecs: BillRecord[] = [];

    const pushSeg = () => {
      const holiday =
        detectHolidayName(segStart) ||
        detectHolidayName(segEnd) ||
        segRecs.map((x) => detectHolidayName(x.date)).find(Boolean) ||
        null;
      trips.push({
        id: `trip-${city}-${segStart}`,
        city,
        startDate: segStart,
        endDate: segEnd,
        days: Math.max(1, diffDays(segStart, segEnd) + 1),
        recordCount: segRecs.length,
        season: getSeasonFromDate(segStart),
        holidayName: holiday,
        isLikelyHome: false,
        sampleMerchant: segRecs[0]?.merchantNormalized || city,
      });
    };

    for (const r of sorted) {
      if (segRecs.length === 0) {
        segStart = r.date;
        segEnd = r.date;
        segRecs = [r];
      } else if (diffDays(segEnd, r.date) <= 5) {
        segEnd = r.date;
        segRecs.push(r);
      } else {
        pushSeg();
        segStart = r.date;
        segEnd = r.date;
        segRecs = [r];
      }
    }
    if (segRecs.length > 0) pushSeg();

    cityStats.push({ city, records: sorted, distinctDays: daySet, trips });
  }

  cityStats.sort((a, b) => b.distinctDays.length - a.distinctDays.length || b.records.length - a.records.length);

  const base = cityStats[0];
  const baseCity = base?.city || null;
  const baseDays = base?.distinctDays.length || 0;

  const baseSeasonSets: Record<SeasonId, Set<string>> = {
    spring: new Set(),
    summer: new Set(),
    autumn: new Set(),
    winter: new Set(),
  };
  for (const d of base?.distinctDays || []) {
    baseSeasonSets[getSeasonFromDate(d)].add(d);
  }
  const rootedSeasonCounts: Record<SeasonId, number> = {
    spring: baseSeasonSets.spring.size || fallbackSeasonCounts.spring,
    summer: baseSeasonSets.summer.size || fallbackSeasonCounts.summer,
    autumn: baseSeasonSets.autumn.size || fallbackSeasonCounts.autumn,
    winter: baseSeasonSets.winter.size || fallbackSeasonCounts.winter,
  };

  const nonBaseTrips: CityTrip[] = [];
  for (const cs of cityStats) {
    if (cs.city === baseCity) continue;
    nonBaseTrips.push(...cs.trips);
  }
  nonBaseTrips.sort((a, b) => a.startDate.localeCompare(b.startDate));

  const visitedCities: CityWanderSpot[] = cityStats.slice(0, 6).map((cs) => {
    const primaryTrip =
      cs.trips.find((t) => t.holidayName === '春节') ||
      cs.trips.find((t) => t.holidayName === '中秋国庆') ||
      cs.trips.find((t) => Boolean(t.holidayName)) ||
      cs.trips[0];

    const isBase = cs.city === baseCity;
    const perhapsStory = isBase
      ? `你在「${cs.city}」认真走过了 ${cs.distinctDays.length} 个有烟火气的日子，熟悉的风与街灯一直在原地陪你。`
      : buildWanderStory(cs.city, baseCity, primaryTrip, cs.trips.length);

    return {
      city: cs.city,
      days: cs.distinctDays.length,
      tripCount: cs.trips.length,
      isBase,
      holidayName: primaryTrip.holidayName,
      firstDate: cs.distinctDays[0],
      lastDate: cs.distinctDays[cs.distinctDays.length - 1],
      season: primaryTrip.season,
      sampleMerchant: primaryTrip.sampleMerchant,
      perhapsStory,
    };
  });

  const destinations = visitedCities.filter((c) => !c.isBase);
  const stayedRooted = destinations.length === 0;

  if (stayedRooted) {
    return {
      baseCity,
      baseDays,
      visitedCities,
      trips: [],
      stayedRooted: true,
      rootedSeasonCounts,
      headline: `这一年，你把「${baseCity}」的四季走得很深`,
      subtitle: '没有频繁奔波的远行，却把熟悉的街巷和日常过成了最安稳的风景。',
      rootedPoem: `在「${baseCity}」留下 ${baseDays} 个热气腾腾的日子——或许外面的世界很热闹，但把脚下这座城过出归属感，本身就很难得。`,
    };
  }

  return {
    baseCity,
    baseDays,
    visitedCities,
    trips: nonBaseTrips.slice(0, 8),
    stayedRooted: false,
    rootedSeasonCounts,
    headline: `从「${baseCity}」出发，和 ${destinations.length} 座城的风景打过照面`,
    subtitle: '每一次坐标的短暂切换，或许是一场奔赴，或许只是去异乡吹一会儿风。',
    rootedPoem: '',
  };
}
