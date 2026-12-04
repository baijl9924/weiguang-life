export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';

export type SamplePersonaId = 'worker' | 'saver' | 'wanderer' | 'creator' | 'family';

export type LensId = 'prologue' | 'seasons' | 'firsts' | 'reunions' | 'gentle' | 'receipt';

export interface DuplicateChargeAlert {
  id: string;
  date: string;
  merchant: string;
  amount: number;
  times: string[];
  count: number;
  gapMinutes: number;
  note: string;
}

export interface BudgetPlan {
  fixedMonthly: number;
  flexibleMonthly: number;
  suggestedWeeklyCap: number;
  reclaimableMonthly: number;
  selfCareGoal: string;
}

export interface BillExplorerFilter {
  query?: string;
  month?: string; // YYYY-MM or 'all'
  category?: string; // bucket name or 'all'
  source?: 'all' | 'wechat' | 'alipay' | 'sample' | 'manual';
  sort?: 'amount-desc' | 'date-desc';
}

export interface AnnualAuraColor {
  name: string;
  hexPrimary: string;
  hexSecondary: string;
  hexGlow: string;
  poem: string;
}

export interface AnnualFilmMeta {
  filmTitle: string;
  altFilmTitles: string[];
  personaTag: string;
  personaLine: string;
  soundtrackNote: string;
  aura: AnnualAuraColor;
}

export type PrivacyMode = 'local-only' | 'ai-summary';

export interface BillRecord {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  timeSec?: string; // HH:mm:ss
  orderHash?: string; // 32-bit FNV1a hash for safe re-import dedup
  merchant: string;
  merchantNormalized: string;
  item: string;
  category: string;
  amount: number;
  source: 'sample' | 'alipay' | 'wechat' | 'manual';
  /** Optional gentle reflection note written by user */
  userNote?: string;
  /** User-pinned first-time marker (helpful for short-span bills) */
  manualFirst?: boolean;
  /** User-pinned reunion marker */
  manualReunion?: boolean;
}

export interface QuietDayEntry {
  date: string; // YYYY-MM-DD
  season: SeasonId;
  /** Always phrased gently with "或许……", never fabricated as fact */
  perhapsText: string;
  /** Concise complete sentence for thermal receipt without mid-clause truncation */
  perhapsShort: string;
  /** If user taps to write what really happened that day */
  customText?: string;
}

export interface GlimmerNote {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  tag: string;
  text: string;
  season: SeasonId;
}

export interface SeasonMeta {
  id: SeasonId;
  name: string;
  shortTitle: string;
  poeticLine: string;
  accentHex: string;
  monthLabel: string;
}

export interface FirstTimeMoment {
  id: string;
  record: BillRecord;
  season: SeasonId;
  stampLabel: string;
  headline: string;
  gentleNote: string;
  manual: boolean;
}

export interface ReunionMoment {
  id: string;
  merchantDisplay: string;
  previous: BillRecord;
  latest: BillRecord;
  gapDays: number;
  visitCount: number;
  seasonFrom: SeasonId;
  seasonTo: SeasonId;
  gentleNote: string;
  manual: boolean;
}

export interface RecurringSubscription {
  id: string;
  name: string;
  avgAmount: number;
  occurrences: number;
  annualEstimate: number;
  latestDate: string;
  /** Verified YYYY-MM deduction months for user audit */
  chargeMonths: string[];
  /** Estimated next auto-renewal date (YYYY-MM-DD) for .ics calendar reminder */
  nextEstimatedDate: string;
  source: 'sample' | 'alipay' | 'wechat' | 'manual';
  friendlyEquiv: string;
}

export interface LatestNightOrder {
  date: string;
  time: string;
  weekday: string;
  merchant: string;
  item: string;
  amount: number;
  isLateNight: boolean;
}

export interface LateNightCare {
  count: number;
  totalAmount: number;
  peakWeekday: string;
  peakHourWindow: string;
  gentleMessage: string;
  microSuggestion: string;
  samples: BillRecord[];
  topMerchants: Array<{ name: string; count: number }>;
  /** Exact latest-in-the-night real order (NetEase signature emotional highlight) */
  latestOrder: LatestNightOrder | null;
}

export interface FavoritePlaceHighlight {
  name: string;
  visitCount: number;
  totalAmount: number;
  avgEveryDays: number;
  firstDate: string;
  lastDate: string;
  topItem: string;
  punchLine: string;
}

export interface CityTrip {
  id: string;
  city: string;
  startDate: string;
  endDate: string;
  days: number;
  recordCount: number;
  season: SeasonId;
  holidayName: string | null;
  isLikelyHome: boolean;
  sampleMerchant: string;
}

export interface CityWanderSpot {
  city: string;
  days: number;
  tripCount: number;
  isBase: boolean;
  holidayName: string | null;
  firstDate: string;
  lastDate: string;
  season: SeasonId;
  sampleMerchant: string;
  /** Always humble, poetic "或许……" reflection — never presuming hometown vs travel */
  perhapsStory: string;
}

export interface CityFootprintAnalysis {
  baseCity: string | null;
  baseDays: number;
  visitedCities: CityWanderSpot[];
  trips: CityTrip[];
  /** True when user spent the whole year rooted in one city (or no cross-city coords) */
  stayedRooted: boolean;
  /** Seasonal distribution of days in base city for rooted-year storytelling */
  rootedSeasonCounts: Record<SeasonId, number>;
  headline: string;
  subtitle: string;
  rootedPoem: string;
}

export interface SmallHabitItem {
  name: string;
  count: number;
  totalAmount: number;
  avgAmount: number;
  friendlyNote: string;
}

export interface WeekdayStat {
  dayIndex: number; // 0=Mon .. 6=Sun
  label: string;
  count: number;
  ratio: number; // 0..1 relative to peak
}

export interface MonthlySpendPoint {
  month: string; // YYYY-MM
  label: string; // e.g. '10月'
  total: number;
  count: number;
}

export interface TopExpenseItem {
  id: string;
  date: string;
  merchant: string;
  item: string;
  amount: number;
  category: string;
}

export interface CategorySpendItem {
  name: string;
  total: number;
  count: number;
  pct: number;
}

export interface PracticalInsights {
  smallHabits: SmallHabitItem[];
  smallHabitsTotal: number;
  weekdayRhythm: WeekdayStat[];
  /** Real 24-hour activity counts (0..23) for the luminous clock dial */
  hourlyCounts: number[];
  peakHour: number;
  peakWeekdayLabel: string;
  calmestWeekdayLabel: string;
  rhythmNote: string;
  /** Transparent annual spending truth (never hides total spend!) */
  totalSpend: number;
  monthlyTotals: MonthlySpendPoint[];
  peakSpendMonth: { month: string; label: string; total: number; topMerchant: string } | null;
  /** Top 3 biggest single real expenses for anomaly / splurge checkup */
  topExpenses: TopExpenseItem[];
  /** Category spending structure breakdown */
  categoryBreakdown: CategorySpendItem[];
  /** Exact zero-spend quiet days count per calendar month (index 0..11) */
  quietDaysByMonth: number[];
  /** Exact quiet date strings (YYYY-MM-DD) grouped by calendar month (0..11) for interactive heatmap */
  quietDatesByMonth: string[][];
  /** Monthly discretionary dining/drink spend for mathematically honest savings simulation */
  discretionaryAnnualTotal: number;
  /** Suspected same-day duplicate charges (same merchant + exact amount within short window) */
  duplicateCharges: DuplicateChargeAlert[];
  /** Actionable Fixed vs Flexible monthly baseline + suggested weekly cap */
  budgetPlan: BudgetPlan;
  dualSourceMerged: boolean;
  wechatCount: number;
  alipayCount: number;
}

export interface ReceiptLine {
  id: string;
  dateShort: string;
  label: string;
  sublabel?: string;
  amount: number;
  isZeroGlimmer: boolean;
  isPerhaps: boolean;
}

export interface SeasonChapter {
  meta: SeasonMeta;
  records: BillRecord[];
  highlights: BillRecord[];
  quietDays: QuietDayEntry[];
  glimmers: GlimmerNote[];
  warmestShop: string | null;
  recordCount: number;
  quietDayCount: number;
}

export interface MemoryExclusionItem {
  merchant: string;
  reason: string;
  source: 'cloud-ai' | 'local-rule' | 'user';
  category?: string;
}

export interface MemoryCurationReport {
  excluded: MemoryExclusionItem[];
  keptCount: number;
  curatorSummary: string;
  usedCloudAi: boolean;
  model?: string;
  highlightQuote?: string;
  moodLine?: string;
}

export interface JoyHighlightMoment {
  record: BillRecord;
  tag: string;
  dateCn: string;
  storyLine: string;
}

export interface LifeAnalysis {
  sourceLabel: string;
  isSample: boolean;
  dateStart: string;
  dateEnd: string;
  spanDays: number;
  isShortSpan: boolean;
  totalRecords: number;
  totalQuietDays: number;
  seasons: Record<SeasonId, SeasonChapter>;
  firstTimes: FirstTimeMoment[];
  reunions: ReunionMoment[];
  joyHighlights: JoyHighlightMoment[];
  subscriptions: RecurringSubscription[];
  lateNight: LateNightCare;
  favoritePlace: FavoritePlaceHighlight | null;
  cityFootprint: CityFootprintAnalysis;
  practical: PracticalInsights;
  receiptLines: ReceiptLine[];
  defaultWhisper: string;
  localInsights?: LocalInsightCandidate[];
  sealText: string;
  annualFilm: AnnualFilmMeta;
}

export interface LocalInsightCandidate {
  id: string;
  kind: 'anomaly' | 'rhythm' | 'season' | 'quiet' | 'milestone' | 'wander' | 'care' | 'archetype';
  score: number;
  headline: string;
  fact: string;
}

export interface AiRefinement {
  whisper: string;
  seasonNotes?: Partial<Record<SeasonId, string>>;
  careNote?: string;
  model?: string;
  selectedInsightIds?: string[];
}

export interface AiDirectorActionItem {
  title: string;
  detail: string;
  impactTag: string;
  kind?: 'subs' | 'duplicates' | 'budget' | 'late-night' | 'general';
}

export interface AiDirectorBrief {
  source: 'cloud' | 'local';
  openingHook: string;
  filmTitle: string;
  filmSubtitle: string;
  personaSummary: string;
  sceneNotes: {
    seasons: string;
    favorite: string;
    midnight: string;
    wander: string;
    milestones: string;
    highlight: string;
    quiet: string;
  };
  optimizeDiagnosis: {
    headline: string;
    actions: AiDirectorActionItem[];
  };
  whisper: string;
  careNote: string;
  proactiveQuestions: [string, string, string];
}
