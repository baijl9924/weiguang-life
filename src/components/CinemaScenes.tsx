import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Compass,
  Copy,
  Download,
  Feather,
  FileSpreadsheet,
  FileText,
  Flower2,
  Heart,
  MapPin,
  Play,
  RefreshCw,
  RotateCcw,
  Scissors,
  Search,
  Send,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import type {
  BillExplorerFilter,
  LifeAnalysis,
  MemoryCurationReport,
  PrivacyMode,
  SamplePersonaId,
  SeasonId,
} from '../types';
import { SAMPLE_PERSONAS, SEASON_META, SEASON_ORDER } from '../data/sampleLedger';
import { parseNaturalQuickInput } from '../engine/aiCompanion';
import { formatReadableItem } from '../engine/lifeAnalyzer';
import { renderReceiptPosterDataUrl, type PosterFinishId } from '../engine/receiptCanvas';
import type {
  CareChapterId,
  HelperTabId,
  JourneyChapterId,
} from '../engine/cinemaTimeline';
import { useDreamyMontage } from '../hooks/useDreamyMontage';
import { RollingNumber } from './RollingNumber';
import { CinemaParticles, type ParticleTheme } from './CinemaParticles';
import { MidnightAnalogClock, SunlitLeafShadows } from './CinemaProps';

const SEASON_ART: Record<SeasonId, { src: string; alt: string }> = {
  spring: {
    src: './art/season-spring.webp',
    alt: '春日晨光木窗台，玻璃瓶里的珊瑚色郁金香与窗外樱花河畔',
  },
  summer: {
    src: './art/season-summer.webp',
    alt: '夏日海边法式蓝木窗外碧青大海与冰咖啡木桌',
  },
  autumn: {
    src: './art/season-autumn.webp',
    alt: '秋日绚烂晚霞下的老街拐角，金黄银杏与红枫映着暖灯小面馆',
  },
  winter: {
    src: './art/season-winter.webp',
    alt: '冬夜飘雪木窗边的暖黄台灯，热气腾腾的粗陶茶杯与燕麦色羊毛围巾',
  },
};

const QUICK_CHIPS = [
  '今晚下班看见一片橘子色晚霞',
  '加班回家买了碗热豆浆 8 元',
  '周末窝在阳台晒了一下午太阳',
];

const BARCODE_WIDTHS = [
  3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 4, 2, 1, 3, 1, 2, 3, 1, 2, 4, 1, 2, 3, 1, 2, 1, 3, 2,
];

const CARE_CHAPTER_TABS: Array<{ id: CareChapterId; label: string }> = [
  { id: 'favorite', label: '偏爱老店' },
  { id: 'midnight', label: '最晚那一单' },
];

const JOURNEY_CHAPTER_TABS: Array<{ id: JourneyChapterId; label: string }> = [
  { id: 'wander', label: '城市游走' },
  { id: 'firsts', label: '勇敢初遇' },
  { id: 'reunions', label: '久违重逢' },
];

const CATEGORY_BAR_COLORS = ['#2A7A5F', '#C48A3F', '#C46D53', '#4E7496', '#7B6380'];

const FALLBACK_EXTRA_PERSONAS: Array<{ id: SamplePersonaId; label: string; tagline: string }> = [
  { id: 'creator', label: '深夜创作者', tagline: '灵感咖啡 · 深夜热汤 · 器材投入' },
  { id: 'family', label: '新手小家', tagline: '菜场烟火 · 周末采购 · 温暖烟火' },
];

const SCENE_RESUME_LABELS = ['启封', '四季', '照顾', '足迹', '高光', '留白', '省心', '终幕'] as const;

interface BackdropProps {
  src: string;
  alt: string;
  particleTheme: ParticleTheme;
  isActive: boolean;
  tintScrim?: string;
}

const CinemaBackdrop: React.FC<BackdropProps> = React.memo(({
  src,
  alt,
  particleTheme,
  isActive,
  tintScrim,
}) => {
  const [currPlate, setCurrPlate] = useState({ src, alt });
  const [prevPlate, setPrevPlate] = useState<{ src: string; alt: string } | null>(null);
  const clearTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (src === currPlate.src) return;
    setPrevPlate(currPlate);
    setCurrPlate({ src, alt });
    if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
    clearTimerRef.current = window.setTimeout(() => {
      setPrevPlate(null);
    }, 760);
    return () => {
      if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
    };
  }, [src, alt]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="stage-parallax-bg pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Continuous Ken-Burns frame separated from opacity plates -> ZERO scale snap on plate swaps! */}
      <div className="cinema-backdrop-img absolute -inset-2">
        {prevPlate && (
          <img
            src={prevPlate.src}
            alt={prevPlate.alt}
            width={1376}
            height={768}
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        )}
        <img
          key={currPlate.src}
          src={currPlate.src}
          alt={currPlate.alt}
          width={1376}
          height={768}
          decoding="async"
          className={`absolute inset-0 h-full w-full object-cover object-center ${
            prevPlate ? 'liquid-plate-in' : ''
          }`}
        />
      </div>

      <div
        className="absolute inset-0"
        style={{
          background:
            tintScrim ||
            'linear-gradient(to bottom, rgba(10, 7, 18, 0.56) 0%, rgba(10, 7, 18, 0.24) 38%, rgba(10, 7, 18, 0.78) 100%)',
        }}
      />
      {isActive && <CinemaParticles theme={particleTheme} />}
    </div>
  );
});

export interface CinemaScenesProps {
  sceneIndex: number;
  isActive?: boolean;
  jumpFade?: boolean;
  particleTheme: ParticleTheme;
  analysis: LifeAnalysis;
  samplePersona: SamplePersonaId;
  activeSeason: SeasonId;
  activeCareTab: HelperTabId;
  activeCareChapter: CareChapterId;
  activeJourneyChapter: JourneyChapterId;
  activeFilmTitle: string;
  autoPlay: boolean;
  autoSubIndex: number;
  currentSubDurationMs: number;
  interludeActive: boolean;
  whisper: string;
  aiCareNote?: string;
  aiLoading: boolean;
  privacyMode: PrivacyMode;
  aiAvailable: boolean;
  markedSubs: Record<string, boolean>;
  posterFinish: PosterFinishId;
  finaleRevealed: boolean;
  curationReport?: MemoryCurationReport | null;
  excludedCount?: number;
  chosenMoodLine?: string;
  resumeSceneIndex?: number | null;
  onOpenCuratorModal?: () => void;
  onToggleMarkSub: (subId: string) => void;
  onDownloadSubsIcs: () => void;
  onDownloadMarkdown: () => void;
  onDownloadCleanCsv: () => void;
  onSetPosterFinish: (finish: PosterFinishId) => void;
  onRevealFinale: (revealed: boolean) => void;
  onSelectPersona: (persona: SamplePersonaId) => void;
  onSelectSeason: (season: SeasonId) => void;
  onSelectCareTab: (tab: HelperTabId) => void;
  onSelectCareChapter: (ch: CareChapterId) => void;
  onSelectJourneyChapter: (ch: JourneyChapterId) => void;
  onSelectFilmTitle: (title: string) => void;
  onSeekSubStep: (subIdx: number) => void;
  onHoverPauseChange: (paused: boolean) => void;
  onStartScreening: () => void;
  onGoToScene: (idx: number) => void;
  onOpenImportDrawer: () => void;
  onOpenLedgerSheet: () => void;
  onOpenBillExplorer: (filter?: BillExplorerFilter) => void;
  onSaveQuietNote: (date: string, text: string) => void;
  onSaveRecordNote: (recordId: string, note: string) => void;
  onQuickAddSentence: (sentence: string) => void;
  onRefreshAiWhisper: () => void;
  onNotify: (msg: string) => void;
  onEditingChange: (editing: boolean) => void;
}

export const CinemaScenes: React.FC<CinemaScenesProps> = React.memo(({
  sceneIndex,
  isActive = true,
  jumpFade = false,
  particleTheme,
  analysis,
  samplePersona,
  activeSeason,
  activeCareTab,
  activeCareChapter,
  activeJourneyChapter,
  activeFilmTitle,
  autoPlay,
  autoSubIndex,
  currentSubDurationMs,
  interludeActive,
  whisper,
  aiCareNote,
  aiLoading,
  privacyMode,
  aiAvailable,
  markedSubs,
  posterFinish,
  finaleRevealed,
  curationReport = null,
  excludedCount = 0,
  chosenMoodLine = '',
  resumeSceneIndex = null,
  onOpenCuratorModal,
  onToggleMarkSub,
  onDownloadSubsIcs,
  onDownloadMarkdown,
  onDownloadCleanCsv,
  onSetPosterFinish,
  onRevealFinale,
  onSelectPersona,
  onSelectSeason,
  onSelectCareTab,
  onSelectCareChapter,
  onSelectJourneyChapter,
  onSelectFilmTitle,
  onSeekSubStep,
  onHoverPauseChange,
  onStartScreening,
  onGoToScene,
  onOpenImportDrawer,
  onOpenLedgerSheet,
  onOpenBillExplorer,
  onSaveQuietNote,
  onSaveRecordNote,
  onQuickAddSentence,
  onRefreshAiWhisper,
  onNotify,
  onEditingChange,
}) => {
  const yearStr = analysis.dateEnd.slice(0, 4) || '2026';
  const stageAnimClass = jumpFade && isActive ? 'scene-jump-fade' : '';

  const coverPersonas = useMemo(() => {
    const existingIds = new Set(SAMPLE_PERSONAS.map((p) => p.id));
    return [
      ...SAMPLE_PERSONAS,
      ...FALLBACK_EXTRA_PERSONAS.filter((p) => !existingIds.has(p.id)),
    ];
  }, []);

  const [hoverPaused, setHoverPaused] = useState(false);
  useEffect(() => {
    if (!isActive && hoverPaused) {
      setHoverPaused(false);
    }
  }, [isActive, hoverPaused]);
  const setCardHover = (paused: boolean) => {
    setHoverPaused(paused);
    onHoverPauseChange(paused);
  };
  const cardHoverHandlers = {
    onPointerMove: (e: React.PointerEvent) => {
      if (isActive && e.pointerType === 'mouse' && !hoverPaused) setCardHover(true);
    },
    onPointerLeave: () => {
      if (hoverPaused) setCardHover(false);
    },
  };

  // Scene 1 (Four Seasons) calm single-layer editorial cross-dissolve (no jarring sweep or double pop-in)
  const [displaySeason, setDisplaySeason] = useState<SeasonId>(activeSeason);
  const [seasonPhase, setSeasonPhase] = useState<'idle' | 'exiting' | 'entering'>('idle');
  const seasonExitRef = useRef<number | null>(null);
  const seasonEnterRef = useRef<number | null>(null);

  useEffect(() => {
    if (activeSeason === displaySeason) return;

    if (seasonExitRef.current) window.clearTimeout(seasonExitRef.current);
    if (seasonEnterRef.current) window.clearTimeout(seasonEnterRef.current);

    setSeasonPhase('exiting');
    seasonExitRef.current = window.setTimeout(() => {
      setDisplaySeason(activeSeason);
      setSeasonPhase('entering');
      seasonEnterRef.current = window.setTimeout(() => {
        setSeasonPhase('idle');
      }, 330);
    }, 130);

    return () => {
      if (seasonExitRef.current) window.clearTimeout(seasonExitRef.current);
      if (seasonEnterRef.current) window.clearTimeout(seasonEnterRef.current);
    };
  }, [activeSeason, displaySeason]);

  // Scene 3 (Journey 3-Chapter Story Act) direction tracking for horizontal glide
  const prevJourneyIdxRef = useRef(0);
  const activeJourneyIdx = Math.max(
    0,
    JOURNEY_CHAPTER_TABS.findIndex((t) => t.id === activeJourneyChapter)
  );
  const journeyDir: 1 | -1 = activeJourneyIdx >= prevJourneyIdxRef.current ? 1 : -1;
  useEffect(() => {
    prevJourneyIdxRef.current = activeJourneyIdx;
  }, [activeJourneyIdx]);

  // Scene 3 Chapter A (City Wander) montage — autonomous inside its chapter
  const allOtherCities = useMemo(
    () => analysis.cityFootprint.visitedCities.filter((c) => !c.isBase),
    [analysis.cityFootprint.visitedCities]
  );
  const wanderDestinations = useMemo(() => allOtherCities.slice(0, 5), [allOtherCities]);
  const wanderMontage = useDreamyMontage(
    wanderDestinations.length,
    3400,
    isActive &&
      sceneIndex === 3 &&
      activeJourneyChapter === 'wander' &&
      !analysis.cityFootprint.stayedRooted,
    hoverPaused || interludeActive,
    null
  );

  // Scene 3 Chapter B (First Times) montage — autonomous inside its chapter
  const [editingFirstNote, setEditingFirstNote] = useState(false);
  const [firstDraft, setFirstDraft] = useState('');
  const firstMontage = useDreamyMontage(
    analysis.firstTimes.length,
    3200,
    isActive && sceneIndex === 3 && activeJourneyChapter === 'firsts',
    hoverPaused || editingFirstNote || interludeActive,
    null
  );

  // Scene 3 Chapter C (Reunions) montage — autonomous inside its chapter
  const reunionMontage = useDreamyMontage(
    analysis.reunions.length,
    3400,
    isActive && sceneIndex === 3 && activeJourneyChapter === 'reunions',
    hoverPaused || interludeActive,
    null
  );

  // Scene 4 (Quiet Days) montage — synced cleanly to global autoPlay sub-steps!
  const allQuietDays = useMemo(() => {
    const merged = [
      ...analysis.seasons.autumn.quietDays,
      ...analysis.seasons.spring.quietDays,
      ...analysis.seasons.summer.quietDays,
      ...analysis.seasons.winter.quietDays,
    ];
    merged.sort((a, b) => (b.customText ? 1 : 0) - (a.customText ? 1 : 0));
    return merged.slice(0, 3);
  }, [analysis]);
  const [editingQuiet, setEditingQuiet] = useState(false);
  const [quietDraft, setQuietDraft] = useState('');
  const [selectedQuietMonth, setSelectedQuietMonth] = useState<number | null>(null);
  const quietMontage = useDreamyMontage(
    allQuietDays.length,
    autoPlay ? currentSubDurationMs : 3800,
    isActive && sceneIndex === 5,
    hoverPaused || editingQuiet || interludeActive,
    autoPlay && isActive && sceneIndex === 5 ? autoSubIndex : null
  );

  // Scene 6 (Gentle Checkup & Utility Workbench) local state
  const [expandedSubId, setExpandedSubId] = useState<string | null>(null);
  const [selectedSpendMonth, setSelectedSpendMonth] = useState<string | null>(null);
  const [discretionaryTrimPct, setDiscretionaryTrimPct] = useState(15);
  const [showCancelGuide, setShowCancelGuide] = useState(false);
  const [copiedMemo, setCopiedMemo] = useState(false);
  const [quickInput, setQuickInput] = useState('');

  // Scene 7 (Finale Blind-Box Reveal + 9:16 Poster) local state
  const [savedPoster, setSavedPoster] = useState(false);
  const posterCardRef = useRef<HTMLDivElement | null>(null);
  const holoGlareRef = useRef<HTMLDivElement | null>(null);

  // Auto-flip finale blind-box smoothly if user arrived via hands-free autoplay
  useEffect(() => {
    if (sceneIndex === 7 && isActive && !finaleRevealed && autoPlay) {
      const t = window.setTimeout(() => onRevealFinale(true), 1400);
      return () => window.clearTimeout(t);
    }
  }, [sceneIndex, isActive, finaleRevealed, autoPlay, onRevealFinale]);

  const safeWander = wanderDestinations[wanderMontage.index];
  const safeQuiet = allQuietDays[quietMontage.index];
  const safeFirst = analysis.firstTimes[firstMontage.index];
  const safeReunion = analysis.reunions[reunionMontage.index];

  const reviewedAnnualSave = analysis.subscriptions.reduce(
    (sum, s) => sum + (markedSubs[s.id] ? s.annualEstimate : 0),
    0
  );
  const previewParsed = quickInput.trim() ? parseNaturalQuickInput(quickInput) : null;

  const handleCopyActionMemo = async () => {
    const pickedSubs = analysis.subscriptions.filter((s) => markedSubs[s.id]);
    const subsSection =
      pickedSubs.length > 0
        ? pickedSubs
            .map((s) => `- ${s.name}（约 ¥${s.avgAmount}/月，年省 ¥${s.annualEstimate}）`)
            .join('\n')
        : analysis.subscriptions.length > 0
          ? analysis.subscriptions
              .slice(0, 3)
              .map((s) => `- [待确认] ${s.name}（连续 ${s.occurrences} 月，约 ¥${s.annualEstimate}/年）`)
              .join('\n')
          : '- 暂无需要关闭的隐形续费';

    const habitsSection =
      analysis.practical.smallHabits.length > 0
        ? analysis.practical.smallHabits
            .map((h) => `- ${h.name}：共 ${h.count} 次，累计 ¥${h.totalAmount}（均价 ¥${h.avgAmount}）`)
            .join('\n')
        : '- 小额习惯很清爽';

    const memo = [
      `【微光慢账 · ${yearStr} 轻盈生活行动备忘】`,
      '',
      '1. 待复查/关闭的自动续费：',
      subsSection,
      '   微信退订：我 → 服务 → 钱包 → 支付设置 → 自动续费',
      '   支付宝退订：我的 → 设置 → 支付设置 → 免密支付/自动扣款',
      '',
      '2. 高频小额「碎银子」觉察：',
      habitsSection,
      `   建议每周自由预算：¥${analysis.practical.budgetPlan.suggestedWeeklyCap}`,
      `   把省下的钱留给：${analysis.practical.budgetPlan.selfCareGoal}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(memo);
      setCopiedMemo(true);
      onNotify('已复制「轻盈生活行动备忘」，可粘贴进备忘录或微信');
      window.setTimeout(() => setCopiedMemo(false), 2600);
    } catch {
      onNotify('浏览器限制了剪贴板权限，可直接截图保存');
    }
  };

  const handleDownloadPoster = async () => {
    const dataUrl = await renderReceiptPosterDataUrl(
      analysis,
      whisper,
      activeSeason,
      activeFilmTitle,
      posterFinish
    );
    if (!dataUrl) {
      onNotify('生成海报时遇到一点小状况，请稍后再试');
      return;
    }
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `微光慢账-${yearStr}年度生活海报-${posterFinish}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setSavedPoster(true);
    onNotify(
      `已保存「${
        posterFinish === 'midnight' ? '暗夜影院' : posterFinish === 'holo' ? '全息典藏' : '暖纸胶片'
      }」9:16 纪念海报`
    );
  };

  const handleCopyMomentsCaption = async () => {
    const favPart = analysis.favoritePlace
      ? `最常去「${analysis.favoritePlace.name}」打卡了 ${analysis.favoritePlace.visitCount} 次，`
      : '';
    const caption = `我的 ${yearStr} 年度生活片名是${activeFilmTitle}（专属光谱色：${analysis.annualFilm.aura.name}）\n${favPart}还有 ${analysis.totalQuietDays} 天一分钱也没花，把时间彻底还给了阳光与晚风。\n认真生活的一年，谢谢自己好好照顾自己。`;
    try {
      await navigator.clipboard.writeText(caption);
      onNotify('已复制朋友圈 / 小红书配文，配海报发刚刚好');
    } catch {
      onNotify('浏览器限制了剪贴板权限，可直接截图分享');
    }
  };

  // ==================== SCENE 0: DUAL-HERO EDITORIAL COVER (EMOTION + PROMINENT BILL IMPORT + UTILITY DIRECT) ====================
  if (sceneIndex === 0) {
    const subAnnualTotal = analysis.subscriptions.reduce((s, x) => s + x.annualEstimate, 0);
    const reclaimableAnnual = Math.max(
      Math.round((analysis.practical.budgetPlan?.reclaimableMonthly ?? 0) * 12),
      subAnnualTotal
    );

    return (
      <section
        key="scene-0-cover"
        className={`${stageAnimClass} world-paper-cover relative flex h-full w-full flex-col justify-center gap-4 overflow-hidden px-5 pt-[60px] pb-6 sm:px-6`}
      >
        {/* Subtle Editorial Paper Framing Accent */}
        <span
          aria-hidden="true"
          className="font-brush pointer-events-none absolute -right-8 -bottom-10 select-none text-[220px] leading-none text-[#B72621]/[0.05]"
        >
          岁
        </span>

        {/* Upper Editorial Masthead + Framed Panorama + 3-Metric Truth Strip */}
        <div className="relative z-10">
          <div className="stage-reveal-1 flex items-end justify-between border-b border-[#2A1C12]/12 pb-2.5">
            <div>
              <p className="font-marquee tabular-nums text-[56px] leading-[0.86] font-semibold tracking-[-0.02em] text-[#B72621] sm:text-[66px]">
                {yearStr}
              </p>
              <h1 className="font-brush mt-1 text-[28px] leading-none tracking-[0.06em] text-[#2A1C12] sm:text-[32px]">
                年度生活报告
              </h1>
            </div>
            <div className="text-right">
              <span className="font-mono-num inline-block rounded-md border border-[#B72621]/30 bg-[#B72621]/8 px-2 py-0.5 text-[10.5px] font-medium text-[#A4201B]">
                走过 {analysis.spanDays} 天
              </span>
              <p className="font-mono-num mt-1 text-[10.5px] text-[#7A614D]">
                {analysis.dateStart.slice(5).replace('-', '.')} — {analysis.dateEnd.slice(5).replace('-', '.')}
              </p>
            </div>
          </div>

          {/* Framed Panoramic Window Still */}
          <div className="stage-reveal-2 relative mt-3 h-[126px] w-full overflow-hidden rounded-2xl shadow-[0_16px_34px_-14px_rgba(68,38,18,0.28)] sm:mt-3.5 sm:h-[154px]">
            <img
              src="./art/prologue-panorama.webp"
              alt="四季木窗全景画卷"
              width={1376}
              height={768}
              className="cinema-backdrop-img h-full w-full object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(to top, rgba(22, 12, 8, 0.82) 0%, rgba(22, 12, 8, 0.24) 48%, transparent 76%)',
              }}
            />
            {analysis.isSample ? (
              <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full border border-[#E6BC72]/45 bg-[#171310]/84 px-2.5 py-0.5 text-[10.5px] font-medium text-[#FCE8BA]">
                <span>示例演示 · 可换真实账单</span>
              </span>
            ) : analysis.practical.dualSourceMerged ? (
              <span className="font-mono-num absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-[#174C3A]/92 px-2.5 py-0.5 text-[10.5px] font-medium text-[#E9FFF5]">
                <Check className="h-3 w-3" />
                <span>
                  微信 {analysis.practical.wechatCount} + 支付宝 {analysis.practical.alipayCount} 笔已合并
                </span>
              </span>
            ) : (
              <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-[#174C3A]/92 px-2.5 py-0.5 text-[10.5px] font-medium text-[#E9FFF5]">
                <Check className="h-3 w-3" />
                <span>你的真实账单 · 仅存本机</span>
              </span>
            )}
            <p className="font-hand absolute right-3.5 bottom-2.5 left-3.5 whitespace-nowrap text-[15px] leading-snug text-[#FFF9EE] sm:text-[17px]">
              “这一年过得真快，账单都替你记着。”
            </p>
          </div>

          {/* 3-Metric Real-Truth Preview Strip */}
          <div className="stage-reveal-2 mt-3 grid grid-cols-3 divide-x divide-[#2A1C12]/12 rounded-2xl border border-[#2A1C12]/10 bg-[#FFFBF3]/82 py-2.5 text-center">
            <div className="px-1.5">
              <p className="text-[10.5px] text-[#7D6450]">全年支出</p>
              <p className="font-mono-num mt-0.5 text-[14px] font-bold text-[#2A1C12] sm:text-[15px]">
                ¥{analysis.practical.totalSpend.toLocaleString()}
              </p>
            </div>
            <div className="px-1.5">
              <p className="text-[10.5px] text-[#7D6450]">零消费留白</p>
              <p className="font-mono-num mt-0.5 text-[14px] font-bold text-[#B72621] sm:text-[15px]">
                {analysis.totalQuietDays} 天
              </p>
            </div>
            <div className="px-1.5">
              <p className="text-[10.5px] text-[#7D6450]">可松绑优化</p>
              <p className="font-mono-num mt-0.5 text-[14px] font-bold text-[#175B43] sm:text-[15px]">
                {reclaimableAnnual > 0 ? `¥${reclaimableAnnual.toLocaleString()}` : '很清爽'}
              </p>
            </div>
          </div>

          {/* 5-Persona Sample Selector Strip (when browsing samples) OR Local Bill Summary */}
          {analysis.isSample ? (
            <div className="stage-reveal-3 mt-2.5">
              <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label="切换体验样本">
                <span className="mr-0.5 text-[10.5px] font-medium text-[#7D6450]">体验样本</span>
                {coverPersonas.map((p) => {
                  const active = samplePersona === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onSelectPersona(p.id)}
                      className={`pressable rounded-full border px-2 py-0.5 text-[10.5px] transition-colors ${
                        active
                          ? 'border-[#2A1C12] bg-[#2A1C12] font-semibold text-[#FCE8BA]'
                          : 'border-[#2A1C12]/14 bg-[#FFFBF4]/76 text-[#5B4535] hover:border-[#B72621]/45 hover:text-[#2A1C12]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="stage-reveal-3 mt-2.5 flex items-center justify-between rounded-xl border border-[#175B43]/18 bg-[#EDF8F3]/85 px-3 py-1.5 text-[11px] text-[#174C3A]">
              <span className="font-mono-num truncate font-medium">
                已载入本地真实账单 · 共 {analysis.totalRecords} 笔
              </span>
              <button
                type="button"
                onClick={() => onOpenBillExplorer()}
                className="pressable shrink-0 font-semibold text-[#175B43] underline underline-offset-2"
              >
                查全明细
              </button>
            </div>
          )}
        </div>

        {/* Center Emotional Bridge Prose (Connects Loving Yourself + Optimizing Daily Leaks!) */}
        <p className="stage-reveal-3 relative z-10 px-0.5 text-[14px] leading-[1.7] text-[#4A3528]">
          那些认真照顾自己的瞬间，和不知不觉漏掉的小钱，都在这本慢账里替你好好记着——先看懂生活，再轻盈地把钱花在真正爱自己的地方。
        </p>

        {/* Lower-Center Subordinate Import Card + Single Primary Red Launch CTA */}
        <div className="stage-reveal-4 relative z-10 space-y-2.5">
          {/* Calm Editorial Local Bill Import Card (zero red-button conflict with primary CTA) */}
          <button
            type="button"
            onClick={onOpenImportDrawer}
            aria-label="导入我的微信或支付宝账单，纯本地不上传"
            className="pressable group relative flex w-full items-center gap-3 rounded-2xl border border-dashed border-[#2A1C12]/24 bg-[#FFFDF8]/92 px-3.5 py-2.5 text-left transition-colors hover:border-[#2A1C12]/52 hover:bg-white"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2A1C12]/8 text-[#4E3A2C] transition-colors group-hover:bg-[#2A1C12] group-hover:text-[#F8F2E4]">
              <Upload className="h-[17px] w-[17px]" strokeWidth={2.1} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold text-[#2A1C12]">
                {analysis.isSample ? '导入我的微信 / 支付宝账单' : '补导或管理微信 / 支付宝账单'}
              </span>
              <span className="mt-0.5 block truncate text-[10.5px] text-[#68503E]">
                微信 .xlsx / 支付宝 .csv · 纯本地不上传
              </span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-[#2A1C12]/24 bg-[#FAF4E8] px-2.5 py-1 text-[11.5px] font-semibold text-[#2A1C12] transition-colors group-hover:border-[#2A1C12] group-hover:bg-[#2A1C12] group-hover:text-[#FCE8BA]">
              <span>{analysis.isSample ? '去导入' : '管理'}</span>
              <ChevronRight className="h-3 w-3" />
            </span>
          </button>

          {/* Dual-Track Launch Bar: Single Solid Vermilion Primary CTA + Secondary Workbench */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onStartScreening}
              className="pressable inline-flex items-center justify-center gap-1.5 rounded-full bg-[#B72621] px-3.5 py-3 text-[13.5px] font-semibold tracking-[0.03em] text-[#FFF9F0] shadow-[0_14px_30px_-10px_rgba(183,38,33,0.48)] hover:bg-[#9B1E1A]"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>{analysis.isSample ? '预览示例放映' : '启封我的年度放映'}</span>
            </button>

            <button
              type="button"
              onClick={() => onGoToScene(6)}
              className="pressable inline-flex items-center justify-center gap-1.5 rounded-full border border-[#2A1C12]/20 bg-[#FFFDF8]/92 px-3 py-3 text-[13px] font-semibold text-[#2A1C12] hover:border-[#174C3A] hover:bg-white hover:text-[#174C3A]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#174C3A]" />
              <span>直达查账优化台</span>
            </button>
          </div>

          {/* Returning-Visitor Resume Bar (only appears if user previously visited Scenes 2–8) */}
          {resumeSceneIndex !== null &&
            resumeSceneIndex >= 1 &&
            resumeSceneIndex < SCENE_RESUME_LABELS.length && (
              <button
                type="button"
                onClick={() => onGoToScene(resumeSceneIndex)}
                className="pressable flex w-full items-center justify-between rounded-xl border border-[#2A1C12]/12 bg-[#FFFBF3]/85 px-3 py-2 text-[12px] text-[#4E3A2C] hover:border-[#B72621]/40 hover:text-[#2A1C12]"
              >
                <span>
                  上次看到第 {resumeSceneIndex + 1} 幕「{SCENE_RESUME_LABELS[resumeSceneIndex]}」
                </span>
                <span className="inline-flex items-center gap-0.5 font-semibold text-[#B72621]">
                  <span>继续观看</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </button>
            )}
        </div>
      </section>
    );
  }

  // ==================== SCENE 1: FOUR SEASONS WINDOW REEL (TRUE 4-PLATE FILM CROSS-DISSOLVE) ====================
  if (sceneIndex === 1) {
    const chapter = analysis.seasons[displaySeason];
    const activeSeasonIdx = Math.max(0, SEASON_ORDER.indexOf(activeSeason));

    return (
      <section
        key="scene-1-seasons"
        className={`${stageAnimClass} relative flex h-full w-full flex-col justify-between overflow-hidden px-5 pt-[70px] pb-[max(56px,7.5dvh)] text-center`}
      >
        {/* Persistent 4-Plate Optical Cross-Dissolve (100% interruptible, zero DOM unmount snap!) */}
        <div className="stage-parallax-bg pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="cinema-backdrop-img absolute -inset-2">
            {SEASON_ORDER.map((sid) => {
              const sArt = SEASON_ART[sid];
              const isCurrent = sid === activeSeason;
              return (
                <img
                  key={sid}
                  src={sArt.src}
                  alt={sArt.alt}
                  width={1376}
                  height={768}
                  decoding="async"
                  className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-[720ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
                    isCurrent ? 'z-[2] opacity-100' : 'z-[1] opacity-0'
                  }`}
                />
              );
            })}
          </div>
          <div
            className="absolute inset-0 z-[3]"
            style={{
              background:
                'linear-gradient(to bottom, rgba(16, 12, 10, 0.72) 0%, rgba(16, 12, 10, 0.48) 34%, rgba(14, 11, 9, 0.14) 56%, rgba(14, 11, 9, 0.22) 76%, rgba(14, 11, 9, 0.78) 100%)',
            }}
          />
          {isActive && (
            <div className="absolute inset-0 z-[4]">
              <CinemaParticles theme={particleTheme} />
            </div>
          )}
        </div>

        {/* Upper-Middle Optical Reading Zone: Restrained Frosted Hairline 4-Season Strip + Hero Typography */}
        <div className="relative z-10 flex flex-col">
          {/* Editorial Frosted Hairline 4-Season Switcher (zero neon glow, exact 25% inner grid alignment!) */}
          <div className="stage-reveal-1 flex justify-center">
            <div className="w-[268px] rounded-full border border-white/14 bg-[#171310]/46 p-1 backdrop-blur-md">
              <div
                className="relative grid grid-cols-4 items-center"
                role="tablist"
                aria-label="切换四季画幕"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-1/4 overflow-hidden rounded-full border border-[#E6BC72]/42 bg-[#FFF8EC]/14 transition-transform duration-[360ms] ease-[cubic-bezier(0.23,1,0.32,1)]"
                  style={{ transform: `translate3d(${activeSeasonIdx * 100}%, 0, 0)` }}
                >
                  {autoPlay ? (
                    <span
                      key={`season-bar-${activeSeason}-${currentSubDurationMs}`}
                      data-paused={hoverPaused}
                      className="montage-dot-fill absolute right-0 bottom-0 left-0 h-[2px] bg-[#E6BC72]"
                      style={{ '--montage-dur': `${currentSubDurationMs}ms` } as React.CSSProperties}
                    />
                  ) : (
                    <span className="absolute bottom-[3px] left-1/2 h-[2px] w-6 -translate-x-1/2 rounded-full bg-[#E6BC72]" />
                  )}
                </span>

                {SEASON_ORDER.map((sid) => {
                  const active = sid === activeSeason;
                  const cnt = analysis.seasons[sid].recordCount;
                  return (
                    <button
                      key={sid}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => onSelectSeason(sid)}
                      className={`pressable relative z-10 inline-flex items-baseline justify-center gap-1 rounded-full py-1.5 transition-colors duration-200 ${
                        active
                          ? 'font-semibold text-[#FFF8EC]'
                          : 'text-[#EDE1CF]/72 hover:text-[#FFF8EC]'
                      }`}
                    >
                      <span className="font-cinema text-[12.5px] leading-none">{SEASON_META[sid].name}</span>
                      <span className="font-mono-num text-[10px] leading-none opacity-75">{cnt}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Optical Upper-Mid Editorial Poster Copy (single calm dissolve, no double kinetic pop-in) */}
          <div className="montage-season mt-6 px-1 text-left" data-phase={seasonPhase}>
            <p className="font-mono-num text-[11px] tracking-[0.14em] text-[#FCE8BA]/92">
              {chapter.meta.monthLabel} · 共 {chapter.recordCount} 笔生活瞬间
            </p>

            <h1 className="font-brush cinema-art-glow mt-1.5 text-[42px] leading-[1.12] tracking-[0.06em] text-[#FFF9EE]">
              {chapter.meta.shortTitle}
            </h1>

            <p className="font-hand cinema-title-shadow mt-2.5 max-w-[336px] text-[20px] leading-[1.58] text-[#FFF5E2] [text-wrap:pretty]">
              {chapter.warmestShop
                ? (() => {
                    const q = chapter.quietDayCount;
                    if (displaySeason === 'spring') {
                      return q > 0
                        ? `“春日最常推开「${chapter.warmestShop}」的门，也把 ${q} 天留给了风与自己。”`
                        : `“春日最常推开「${chapter.warmestShop}」的门，把生机藏进了 ${chapter.recordCount} 笔日常。”`;
                    }
                    if (displaySeason === 'summer') {
                      return q > 0
                        ? `“盛夏最常走近「${chapter.warmestShop}」，还有 ${q} 天零消费替你慢下来。”`
                        : `“盛夏最常走近「${chapter.warmestShop}」，把热气腾腾的夏天过得很满。”`;
                    }
                    if (displaySeason === 'autumn') {
                      return q > 0
                        ? `“秋风里常去「${chapter.warmestShop}」小坐，也把 ${q} 天安安静静留给自己。”`
                        : `“秋风里常去「${chapter.warmestShop}」小坐，收拢了一整季的温和烟火。”`;
                    }
                    return q > 0
                      ? `“冬日最常在「${chapter.warmestShop}」取暖，还有 ${q} 天慢得刚刚好。”`
                      : `“冬日最常在「${chapter.warmestShop}」取暖，把自己稳稳接住。”`;
                  })()
                : `“${chapter.meta.poeticLine}”`}
            </p>
          </div>
        </div>

        {/* Minimal Floating Action Footer Leaving Center Watercolor Window Open */}
        <div
          className="montage-season relative z-10 flex items-center justify-between gap-2 rounded-2xl border border-white/16 bg-[#171310]/74 px-3.5 py-2.5 backdrop-blur-sm"
          data-phase={seasonPhase}
        >
          <p className="min-w-0 truncate text-[12.5px] text-[#EFE2CF]">
            {chapter.warmestShop ? (
              <>
                本季常去 <strong className="text-[#FCE8BA]">「{chapter.warmestShop}」</strong>
              </>
            ) : (
              <>留住 {chapter.recordCount} 帧日常微光</>
            )}
          </p>
          <button
            type="button"
            onClick={onOpenLedgerSheet}
            className="pressable inline-flex shrink-0 items-center gap-1 rounded-full border border-[#FCE8BA]/55 bg-[#FCE8BA]/16 px-3 py-1 text-[11.5px] font-medium text-[#FCE8BA] hover:bg-[#FCE8BA] hover:text-[#1B1208]"
          >
            <BookOpen className="h-3 w-3" />
            <span>本季明细</span>
          </button>
        </div>
      </section>
    );
  }

  // ==================== SCENE 2: 「照顾自己的证据」DUAL-CHAPTER ACT (FAVORITE VERMILION ↔ MIDNIGHT OBSIDIAN) ====================
  if (sceneIndex === 2) {
    const isMidnight = activeCareChapter === 'midnight';
    const fav = analysis.favoritePlace;
    const echoLabel = fav ? fav.name : analysis.annualFilm.personaTag;
    const latest = analysis.lateNight.latestOrder;
    const timeStr = latest?.time || '23:48';
    const dateCn = latest
      ? `${Number(latest.date.slice(5, 7))} 月 ${Number(latest.date.slice(8, 10))} 日 · ${latest.weekday}`
      : '某个安静的夜晚';

    return (
      <section
        key="scene-2-care"
        className={`${stageAnimClass} relative flex h-full w-full flex-col overflow-hidden px-6 pt-[66px] pb-[max(56px,8dvh)]`}
      >
        {/* Dual-World Illustrated Watercolor Backdrops + Vermilion / Obsidian Scrims */}
        <div
          aria-hidden="true"
          className={`world-vermilion-poster pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-500 ${
            isMidnight ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <img
            src="./art/care-cafe-scene.webp"
            alt=""
            decoding="async"
            className="cinema-backdrop-img h-full w-full object-cover opacity-[0.26] mix-blend-soft-light"
          />
        </div>
        <div
          aria-hidden="true"
          className={`world-midnight-spotlight pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-500 ${
            isMidnight ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <img
            src="./art/care-midnight-scene.webp"
            alt=""
            decoding="async"
            className="cinema-backdrop-img h-full w-full object-cover opacity-[0.34]"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(to bottom, rgba(10, 9, 16, 0.72) 0%, rgba(10, 9, 16, 0.56) 45%, rgba(10, 9, 16, 0.88) 100%)',
            }}
          />
        </div>

        {/* Monumental Repeated Background Typography Echo (Full-Bleed Inside Vermilion Chapter Only) */}
        <div
          aria-hidden="true"
          className={`stage-parallax-bg font-brush pointer-events-none absolute inset-0 flex flex-col justify-center gap-3 overflow-hidden select-none transition-opacity duration-500 ${
            isMidnight ? 'opacity-0' : 'opacity-[0.075]'
          }`}
        >
          {[0, 1, 2, 3, 4].map((row) => (
            <p
              key={row}
              className="whitespace-nowrap text-[66px] leading-none tracking-[0.12em] text-[#FFEAD0]"
              style={{ transform: `translate3d(${row % 2 === 0 ? '-18px' : '22px'}, 0, 0)` }}
            >
              {echoLabel} · {echoLabel}
            </p>
          ))}
        </div>

        {isActive && isMidnight && <CinemaParticles theme="dust" />}

        {/* Top Editorial Frosted Hairline 2-Tab Switcher */}
        <div className="stage-reveal-1 relative z-20 flex justify-center">
          <div
            className={`w-[228px] rounded-full border p-1 backdrop-blur-md transition-colors duration-500 ${
              isMidnight
                ? 'border-white/14 bg-[#171310]/52'
                : 'border-[#FFF5E4]/22 bg-[#4A0D0B]/42'
            }`}
          >
            <div
              className="relative grid grid-cols-2 items-center"
              role="tablist"
              aria-label="切换照顾自己的两个瞬间"
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-y-0 left-0 w-1/2 overflow-hidden rounded-full border transition-transform duration-[360ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
                  isMidnight
                    ? 'border-[#E6BC72]/42 bg-[#FFF8EC]/14'
                    : 'border-[#FFF5E2]/42 bg-[#FFF5E2]/18'
                }`}
                style={{ transform: `translate3d(${isMidnight ? 100 : 0}%, 0, 0)` }}
              >
                {autoPlay ? (
                  <span
                    key={`care-ch-bar-${activeCareChapter}-${currentSubDurationMs}`}
                    data-paused={hoverPaused}
                    className="montage-dot-fill absolute right-0 bottom-0 left-0 h-[2px] bg-[#E6BC72]"
                    style={{ '--montage-dur': `${currentSubDurationMs}ms` } as React.CSSProperties}
                  />
                ) : (
                  <span className="absolute bottom-[3px] left-1/2 h-[2px] w-7 -translate-x-1/2 rounded-full bg-[#E6BC72]" />
                )}
              </span>

              {CARE_CHAPTER_TABS.map((tab, idx) => {
                const active = activeCareChapter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      onSelectCareChapter(tab.id);
                      if (autoPlay) onSeekSubStep(idx);
                    }}
                    className={`pressable relative z-10 rounded-full py-1.5 text-[12px] transition-colors duration-200 ${
                      active
                        ? 'font-semibold text-[#FFF8EC]'
                        : 'text-[#FFF4E4]/74 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Chapter Content Stage */}
        {!isMidnight ? (
          <div
            key="care-chapter-favorite"
            className="care-chapter-fade relative z-10 flex flex-1 flex-col justify-center gap-6"
            {...cardHoverHandlers}
          >
            <div>
              <p className="text-[14.5px] tracking-[0.06em] text-[#FFE0C2]">
                {fav ? '有一家店，你今年反复推门' : '这一年，你认真记下了'}
              </p>

              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-marquee tabular-nums text-[88px] leading-[0.88] font-semibold tracking-[-0.03em] text-[#FFF4DC] sm:text-[96px]">
                  <RollingNumber
                    value={fav ? fav.visitCount : analysis.totalRecords}
                    active={isActive && !isMidnight}
                    delayMs={150}
                  />
                </span>
                <span className="font-brush text-[36px] text-[#FFD9A8]">
                  {fav ? '次' : '笔'}
                </span>
              </div>

              <h1 className="font-brush mt-2.5 text-[32px] leading-[1.2] tracking-[0.04em] text-white sm:text-[34px]">
                {fav ? `「${fav.name}」` : '平凡却滚烫的日常'}
              </h1>
            </div>

            <div className="space-y-3.5">
              {fav && (
                <div className="-rotate-[1deg] rounded-2xl bg-[#FFF8EB] p-4 text-[#2A1C12] shadow-[0_22px_44px_-14px_rgba(68,8,10,0.58)]">
                  <div className="flex items-center justify-between border-b border-dashed border-[#2A1C12]/18 pb-2">
                    <span className="font-cinema text-[13px] font-semibold text-[#B72621]">
                      年度偏爱 · 精神据点
                    </span>
                    <span className="font-mono-num text-[11.5px] text-[#6E5643]">
                      累计 ¥{fav.totalAmount}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-[11px] text-[#7D6451]">重逢频率</p>
                      <p className="font-cinema tabular-nums mt-0.5 text-[17px] font-semibold text-[#2A1C12]">
                        约每 {fav.avgEveryDays} 天一次
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#7D6451]">最熟悉的那口</p>
                      <p className="mt-0.5 truncate text-[13.5px] font-semibold text-[#2A1C12]">
                        {fav.topItem}
                      </p>
                    </div>
                  </div>
                  <p className="font-mono-num mt-2 text-[10.5px] text-[#8B725E]">
                    从 {fav.firstDate.slice(5).replace('-', '.')} 一直陪你到{' '}
                    {fav.lastDate.slice(5).replace('-', '.')}
                  </p>
                </div>
              )}

              <p className="font-hand text-[20px] leading-[1.6] text-[#FFF3DF]">
                “{fav ? fav.punchLine : '不必每一顿都盛大，能让你安心推门的日常就是好日子。'}”
              </p>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    onSelectCareChapter('midnight');
                    if (autoPlay) onSeekSubStep(1);
                  }}
                  className="pressable inline-flex items-center gap-1 rounded-full border border-[#FFF4E0]/32 bg-[#5E110E]/45 px-3 py-1 text-[11.5px] font-medium text-[#FFF4E0] hover:bg-[#5E110E]/75"
                >
                  <span>看看最晚那盏灯</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div
            key="care-chapter-midnight"
            className="care-chapter-fade relative z-10 flex flex-1 flex-col justify-center gap-3.5"
            {...cardHoverHandlers}
          >
            {/* Top Spotlight Date + Giant Exact Time */}
            <div className="text-center">
              <p className="font-mono-num text-[12px] tracking-[0.14em] text-[#FFBF7E]">
                {dateCn}
              </p>

              <h1 className="font-marquee tabular-nums mt-0.5 text-[68px] leading-[0.94] font-semibold tracking-[0.02em] text-[#FFF4E0] sm:text-[74px]">
                {timeStr}
              </h1>

              <p className="font-brush mt-1 text-[25px] tracking-[0.08em] text-[#FFD49B] sm:text-[27px]">
                {latest?.isLateNight ? '你还没睡。' : '全年最晚的一笔。'}
              </p>
            </div>

            {/* Live-Swinging Midnight Analog Clock + 24h Ring */}
            <div className="my-0.5 scale-[0.94] sm:scale-100">
              <MidnightAnalogClock
                timeStr={timeStr}
                hourlyCounts={analysis.practical.hourlyCounts}
                active={isActive && isMidnight}
              />
            </div>

            {/* Exact Merchant Memory + Warm Care Message */}
            <div className="space-y-2.5">
              {latest && (
                <div className="rounded-2xl border border-[#FFB86B]/24 bg-[#141320]/88 px-4 py-3 text-left">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="font-cinema truncate text-[16px] text-[#FFF6E6]">
                      {latest.merchant}
                    </p>
                    <span className="font-mono-num shrink-0 text-[13.5px] font-semibold text-[#FFB86B]">
                      ¥{latest.amount.toFixed(2)}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11.5px] text-[#C8BEB0]">{latest.item}</p>
                </div>
              )}

              <p className="font-hand text-center text-[18px] leading-[1.58] text-[#F2E6D5]">
                {analysis.lateNight.count > 0
                  ? `“全年共 ${analysis.lateNight.count} 次深夜亮灯，除了这个${latest?.weekday || '夜晚'}，平时最常晚归的是${analysis.lateNight.peakWeekday}。”`
                  : `“${analysis.lateNight.gentleMessage}”`}
              </p>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    onSelectCareChapter('favorite');
                    if (autoPlay) onSeekSubStep(0);
                  }}
                  className="pressable inline-flex items-center gap-1 rounded-full border border-white/16 bg-white/6 px-3 py-0.5 text-[11px] text-[#DFD3C2] hover:text-white"
                >
                  <ArrowLeft className="h-3 w-3" />
                  <span>回看年度偏爱老店</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    );
  }

  // ==================== SCENE 3: 「走过的路与回头看」3-CHAPTER STORY ACT (WANDER ↔ FIRSTS ↔ REUNIONS) ====================
  if (sceneIndex === 3) {
    const fp = analysis.cityFootprint;
    const maxRooted = Math.max(1, ...SEASON_ORDER.map((s) => fp.rootedSeasonCounts[s]));
    const colorFrom = safeReunion ? SEASON_META[safeReunion.seasonFrom].accentHex : '#84B0FF';
    const colorTo = safeReunion ? SEASON_META[safeReunion.seasonTo].accentHex : '#F48453';

    const moodWashByStamp = (stamp: string) => {
      if (stamp.includes('童话')) return 'linear-gradient(135deg, #27174B 0%, #6D214F 52%, #E17055 100%)';
      if (stamp.includes('现场')) return 'linear-gradient(135deg, #16183D 0%, #3B2880 55%, #C06C84 100%)';
      if (stamp.includes('草木')) return 'linear-gradient(135deg, #10322D 0%, #1F5E52 55%, #7BC9A4 100%)';
      if (stamp.includes('手艺')) return 'linear-gradient(135deg, #2A1B14 0%, #7C3F2C 55%, #E09F5A 100%)';
      return 'linear-gradient(135deg, #131B3A 0%, #273C75 55%, #F2C46D 100%)';
    };

    const nextPeekIdx =
      analysis.firstTimes.length > 1
        ? (firstMontage.index + 1) % analysis.firstTimes.length
        : null;

    return (
      <section
        key="scene-3-journey"
        className={`${stageAnimClass} relative flex h-full w-full flex-col overflow-hidden bg-[#080D24] px-5 pt-[66px] pb-[max(56px,8dvh)]`}
      >
        {/* Dynamic Per-Chapter Atmospheric Backdrop */}
        {activeJourneyChapter === 'wander' && (
          <CinemaBackdrop
            src="./art/journey-wander-scene.webp"
            alt="暮色列车车窗外的跨海大桥与温暖远城灯火"
            particleTheme="starlight"
            isActive={isActive}
            tintScrim="linear-gradient(to bottom, rgba(10, 14, 34, 0.72) 0%, rgba(10, 15, 36, 0.56) 46%, rgba(8, 12, 28, 0.88) 100%)"
          />
        )}

        {activeJourneyChapter === 'firsts' && (
          <CinemaBackdrop
            src="./art/first-times-hero.webp"
            alt="仲夏夜海湾上空盛放的烟花"
            particleTheme="fireworks"
            isActive={isActive}
            tintScrim="linear-gradient(to bottom, rgba(12, 14, 34, 0.62) 0%, rgba(12, 14, 34, 0.38) 44%, rgba(10, 11, 26, 0.86) 100%)"
          />
        )}

        {activeJourneyChapter === 'reunions' && (
          <CinemaBackdrop
            src="./art/reunion-shop-scene.webp"
            alt="蓝调雨夜里透出暖黄灯光的街角咖啡馆"
            particleTheme="rain"
            isActive={isActive}
            tintScrim="linear-gradient(to bottom, rgba(10, 14, 28, 0.64) 0%, rgba(10, 14, 28, 0.36) 40%, rgba(8, 11, 22, 0.88) 100%)"
          />
        )}

        {/* Top Editorial Frosted Hairline 3-Tab Switcher */}
        <div className="stage-reveal-1 relative z-20 flex justify-center">
          <div className="w-[268px] rounded-full border border-white/14 bg-[#0D1322]/48 p-1 backdrop-blur-md">
            <div
              className="relative grid grid-cols-3 items-center"
              role="tablist"
              aria-label="切换足迹故事章节"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-1/3 overflow-hidden rounded-full border border-[#E6BC72]/42 bg-[#FFF8EC]/14 transition-transform duration-[360ms] ease-[cubic-bezier(0.23,1,0.32,1)]"
                style={{ transform: `translate3d(${activeJourneyIdx * 100}%, 0, 0)` }}
              >
                {autoPlay ? (
                  <span
                    key={`journey-bar-${activeJourneyChapter}-${currentSubDurationMs}`}
                    data-paused={hoverPaused}
                    className="montage-dot-fill absolute right-0 bottom-0 left-0 h-[2px] bg-[#E6BC72]"
                    style={{ '--montage-dur': `${currentSubDurationMs}ms` } as React.CSSProperties}
                  />
                ) : (
                  <span className="absolute bottom-[3px] left-1/2 h-[2px] w-7 -translate-x-1/2 rounded-full bg-[#E6BC72]" />
                )}
              </span>

              {JOURNEY_CHAPTER_TABS.map((tab, idx) => {
                const active = activeJourneyChapter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      onSelectJourneyChapter(tab.id);
                      if (autoPlay) onSeekSubStep(idx);
                    }}
                    className={`pressable relative z-10 rounded-full py-1.5 text-[12px] transition-colors duration-200 ${
                      active ? 'font-semibold text-[#FFF8EC]' : 'text-[#EDE2D0]/74 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 3-Chapter Body with Horizontal Direction-Aware Glide */}
        <div
          key={`journey-body-${activeJourneyChapter}`}
          className="journey-chapter-glide relative z-10 flex flex-1 flex-col justify-center gap-3.5"
          style={{ '--jdir': journeyDir } as React.CSSProperties}
        >
          {/* CHAPTER A: CITY WANDER */}
          {activeJourneyChapter === 'wander' && (
            <>
              <div>
                {!fp.stayedRooted && fp.baseCity && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#84B0FF]/40 bg-[#122042]/75 px-2.5 py-0.5 text-[11px] text-[#CFE0FF]">
                    <MapPin className="h-3 w-3 text-[#84B0FF]" />
                    <span className="tabular-nums">
                      常驻原点 · {fp.baseCity}（{fp.baseDays} 天）
                    </span>
                  </span>
                )}

                <h1 className="font-cinema cinema-art-glow mt-2 text-[26px] leading-[1.28] tracking-[0.03em] text-[#FCE8BA] sm:text-[28px]">
                  {!fp.stayedRooted && fp.baseCity ? (
                    <>
                      从「{fp.baseCity}」出发，
                      <br />
                      和{' '}
                      <span className="font-marquee tabular-nums whitespace-nowrap text-[32px] font-semibold">
                        {allOtherCities.length} 座城
                      </span>{' '}
                      打过照面
                    </>
                  ) : (
                    fp.headline
                  )}
                </h1>

                <p className="mt-1 text-[14px] leading-[1.68] text-[#DCE5F7]">
                  {fp.stayedRooted ? fp.subtitle : '每次短暂切换坐标，或许是奔赴，或许只是去吹阵新风。'}
                </p>
              </div>

              {!fp.stayedRooted && (
                <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[#84B0FF]/20 bg-[#0E1733]/68 px-3 py-2.5 text-center">
                  <div>
                    <p className="text-[10px] text-[#9BB2DB]">到达城市</p>
                    <p className="font-marquee tabular-nums mt-0.5 text-[20px] leading-none font-semibold text-[#FCE8BA]">
                      <RollingNumber value={fp.visitedCities.length} active={isActive} delayMs={150} />
                      <span className="font-cinema ml-0.5 text-[11.5px]">座</span>
                    </p>
                  </div>
                  <div className="border-x border-white/10">
                    <p className="text-[10px] text-[#9BB2DB]">异地停留</p>
                    <p className="font-marquee tabular-nums mt-0.5 text-[20px] leading-none font-semibold text-[#FFF7E8]">
                      <RollingNumber
                        value={allOtherCities.reduce((s, d) => s + d.days, 0)}
                        active={isActive}
                        delayMs={210}
                      />
                      <span className="font-cinema ml-0.5 text-[11.5px]">天</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-[#9BB2DB]">跨城行程</p>
                    <p className="font-marquee tabular-nums mt-0.5 text-[20px] leading-none font-semibold text-[#84B0FF]">
                      <RollingNumber value={Math.max(1, fp.trips.length)} active={isActive} delayMs={270} />
                      <span className="font-cinema ml-0.5 text-[11.5px]">段</span>
                    </p>
                  </div>
                </div>
              )}

              <div className="space-y-2.5" {...cardHoverHandlers}>
                {!fp.stayedRooted && fp.baseCity && safeWander ? (
                  <>
                    <svg
                      viewBox="0 0 380 84"
                      className="h-auto w-full overflow-visible"
                      role="img"
                      aria-label={`从 ${fp.baseCity} 出发游走 ${wanderDestinations.map((d) => d.city).join('、')} 的星轨`}
                    >
                      <defs>
                        <linearGradient id="cityArcGradV2" x1="0%" y1="0%" x2="100%" y2="0%">
                          <stop offset="0%" stopColor="#84B0FF" />
                          <stop offset="55%" stopColor="#FCE8BA" />
                          <stop offset="100%" stopColor="#F48453" />
                        </linearGradient>
                      </defs>
                      <line
                        x1="24"
                        y1="54"
                        x2="356"
                        y2="54"
                        stroke="rgba(252,232,186,0.22)"
                        strokeWidth="1"
                        strokeDasharray="3 5"
                      />
                      {wanderDestinations.map((dest, idx) => {
                        const endX =
                          wanderDestinations.length === 1
                            ? 340
                            : 155 + (idx / Math.max(1, wanderDestinations.length - 1)) * 195;
                        const ctrlY = 6 - (idx % 2) * 10;
                        const active = idx === wanderMontage.index;
                        return (
                          <g key={dest.city}>
                            <path
                              key={`${dest.city}-${isActive ? 'a' : 'i'}`}
                              d={`M 28 54 Q ${(28 + endX) / 2} ${ctrlY} ${endX} 54`}
                              pathLength={100}
                              fill="none"
                              stroke={active ? '#FCE8BA' : 'url(#cityArcGradV2)'}
                              strokeWidth={active ? '2.8' : '1.4'}
                              strokeOpacity={active ? '0.96' : '0.32'}
                              strokeDasharray={active ? undefined : '4 4'}
                              strokeLinecap="round"
                              className={active ? 'reunion-arc-path' : ''}
                            />
                            {active && (
                              <circle
                                cx={endX}
                                cy="54"
                                r="8.5"
                                fill="none"
                                stroke="#FCE8BA"
                                strokeWidth="1.4"
                                className="home-beacon-ring"
                              />
                            )}
                            <circle
                              cx={endX}
                              cy="54"
                              r={active ? '5.5' : '3.8'}
                              fill={active ? '#FCE8BA' : '#F48453'}
                              opacity={active ? 1 : 0.55}
                            />
                            <text
                              x={endX}
                              y="76"
                              textAnchor="middle"
                              fill={active ? '#FCE8BA' : '#9EB0D2'}
                              fontSize="12"
                              className="font-cinema"
                            >
                              {dest.city}
                            </text>
                          </g>
                        );
                      })}
                      <circle cx="28" cy="54" r="5.5" fill="#0B132B" stroke="#84B0FF" strokeWidth="2.5" />
                      <text x="28" y="76" textAnchor="middle" fill="#9CC2FF" fontSize="12" className="font-cinema">
                        {fp.baseCity}
                      </text>
                    </svg>

                    <div className="flex flex-wrap gap-1.5">
                      {wanderDestinations.map((dest, idx) => {
                        const active = idx === wanderMontage.index;
                        return (
                          <button
                            key={dest.city}
                            type="button"
                            onClick={() => wanderMontage.jumpTo(idx)}
                            className={`pressable relative overflow-hidden rounded-full border px-2.5 py-1 text-[11px] ${
                              active
                                ? 'border-[#FCE8BA]/80 bg-[#FCE8BA]/18 font-semibold text-[#FCE8BA]'
                                : 'border-white/15 bg-white/5 text-[#DFD1BE]'
                            }`}
                          >
                            <span className="relative z-10">
                              {dest.city} · {dest.holidayName || `${dest.days}天`}
                            </span>
                            {active && wanderDestinations.length > 1 && (
                              <span
                                key={`wp-${wanderMontage.cycleKey}`}
                                data-paused={hoverPaused}
                                className="montage-dot-fill absolute right-0 bottom-0 left-0 h-[2px] bg-[#FCE8BA]"
                                style={{ '--montage-dur': '3400ms' } as React.CSSProperties}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div
                      className="montage-flight relative -rotate-[0.6deg] rounded-2xl border border-[#FCE8BA]/38 bg-[#151F40]/96 p-3.5 text-left shadow-[0_20px_42px_-14px_rgba(2,4,14,0.92)]"
                      data-phase={wanderMontage.phase}
                      style={{ '--dir': wanderMontage.direction } as React.CSSProperties}
                    >
                      <div
                        key={`stamp-${safeWander.city}`}
                        aria-hidden="true"
                        className="postmark-stamp pointer-events-none absolute top-2.5 right-3 flex h-[50px] w-[50px] flex-col items-center justify-center rounded-full border-2 border-dashed border-[#F48453]/75 text-center"
                      >
                        <span className="font-brush text-[14px] leading-none text-[#F48453]">
                          {safeWander.city}
                        </span>
                        <span className="font-mono-num mt-0.5 text-[8.5px] text-[#FCE8BA]/85">
                          {safeWander.firstDate.slice(5).replace('-', '.')}
                        </span>
                      </div>

                      <div className="pr-14">
                        <p className="font-mono-num text-[10.5px] tracking-[0.08em] text-[#9CC2FF]">
                          {fp.baseCity} ↔ {safeWander.city}
                          {safeWander.holidayName ? ` · ${safeWander.holidayName}` : ''}
                        </p>
                        <h2 className="font-brush mt-0.5 text-[22px] tracking-[0.05em] text-[#FCE8BA]">
                          在「{safeWander.city}」停留过
                        </h2>
                      </div>

                      <p className="font-hand mt-2 border-t border-dashed border-[#FCE8BA]/20 pt-2 text-[18px] leading-[1.6] text-[#FFF9EE]">
                        “{safeWander.perhapsStory}”
                      </p>
                    </div>
                  </>
                ) : (
                  <div className="rounded-2xl border border-[#FCE8BA]/24 bg-[#121A36]/86 p-4 text-left">
                    <div className="grid grid-cols-4 gap-2">
                      {SEASON_ORDER.map((sid) => {
                        const days = fp.rootedSeasonCounts[sid];
                        const hPct = Math.max(18, Math.round((days / maxRooted) * 100));
                        return (
                          <div
                            key={sid}
                            className="flex flex-col items-center rounded-xl bg-white/6 px-2 py-2.5 text-center"
                          >
                            <div className="flex h-12 w-full items-end justify-center">
                              <div
                                className="rhythm-bar-grow w-4 rounded-t-md"
                                style={{
                                  height: `${hPct}%`,
                                  backgroundColor: SEASON_META[sid].accentHex,
                                }}
                              />
                            </div>
                            <p className="font-cinema mt-1.5 text-xs text-[#FFF9EE]">
                              {SEASON_META[sid].name}季
                            </p>
                            <p className="font-mono-num text-[10px] text-[#D8CBB8]">{days} 天</p>
                          </div>
                        );
                      })}
                    </div>
                    <p className="font-hand mt-3.5 border-t border-white/10 pt-3 text-[18.5px] leading-[1.62] text-[#FFF9EE]">
                      “{fp.rootedPoem}”
                    </p>
                  </div>
                )}
              </div>
            </>
          )}

          {/* CHAPTER B: FIRST TIMES POLAROID DECK */}
          {activeJourneyChapter === 'firsts' && (
            <>
              <div className="text-center">
                <h1 className="font-cinema cinema-art-glow text-[23px] leading-[1.28] tracking-[0.04em] text-[#FFF9EE]">
                  今年，你为{' '}
                  <span className="font-marquee tabular-nums text-[40px] font-semibold text-[#FCE8BA]">
                    <RollingNumber value={analysis.firstTimes.length} active={isActive} delayMs={150} />
                  </span>{' '}
                  个
                  <br />
                  「第一次」鼓起了勇气
                </h1>
              </div>

              <div {...cardHoverHandlers}>
                {safeFirst ? (
                  <div className="mx-auto max-w-[356px]">
                    <div className="relative">
                      {nextPeekIdx !== null && (
                        <button
                          type="button"
                          aria-label="翻看下一张初遇拍立得"
                          onClick={() => firstMontage.jumpTo(nextPeekIdx)}
                          className="polaroid-frame absolute inset-0 translate-x-2.5 translate-y-1.5 rotate-[3deg] rounded-xl opacity-78 hover:opacity-95"
                        />
                      )}

                      <div
                        className="polaroid-frame montage-polaroid relative z-10 rounded-xl p-3 pb-3.5 text-left"
                        data-phase={firstMontage.phase}
                        style={{ '--dir': firstMontage.direction } as React.CSSProperties}
                      >
                        <div
                          className="relative flex h-[156px] flex-col justify-between overflow-hidden rounded-md p-3.5 text-[#FFF9EE]"
                          style={{ background: moodWashByStamp(safeFirst.stampLabel) }}
                        >
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute -top-10 -right-10 h-40 w-40 rounded-full"
                            style={{
                              background:
                                'radial-gradient(circle, rgba(255, 226, 174, 0.36) 0%, rgba(255, 160, 110, 0.10) 45%, transparent 72%)',
                            }}
                          />
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-2.5 rounded-sm border border-white/15"
                          />
                          <div className="relative z-10 flex items-center justify-between">
                            <span className="font-cinema rounded-full border border-[#FCE8BA]/55 bg-[#171310]/65 px-2.5 py-0.5 text-[11px] text-[#FCE8BA]">
                              {safeFirst.stampLabel}
                            </span>
                            <span className="font-mono-num text-[13.5px] font-semibold text-[#FCE8BA]">
                              ¥{safeFirst.record.amount.toFixed(2)}
                            </span>
                          </div>

                          <h2 className="font-brush cinema-art-glow relative z-10 text-[21px] leading-[1.3] tracking-[0.03em] text-[#FFF9EE]">
                            {safeFirst.headline.includes('「') ? (
                              <>
                                <span className="inline-block whitespace-nowrap">
                                  {safeFirst.headline.slice(0, safeFirst.headline.indexOf('「'))}
                                </span>{' '}
                                <span className="inline-block whitespace-nowrap">
                                  {safeFirst.headline.slice(safeFirst.headline.indexOf('「'))}
                                </span>
                              </>
                            ) : (
                              safeFirst.headline
                            )}
                          </h2>

                          <div className="relative z-10 flex items-center justify-between text-[10.5px]">
                            <span className="truncate text-[#EFE3D0]/90">
                              {formatReadableItem(
                                safeFirst.record.item,
                                safeFirst.record.merchant,
                                safeFirst.record.amount
                              )}
                            </span>
                            <span className="font-mono-num shrink-0 tracking-[0.1em] text-[#F9B86B]">
                              &apos;{safeFirst.record.date.slice(2).replace(/-/g, ' ')}
                            </span>
                          </div>
                        </div>

                        <div className="mt-2.5 px-1">
                          <p className="font-hand text-[19px] leading-[1.56] text-[#2A1E15]">
                            “{safeFirst.record.userNote || safeFirst.gentleNote}”
                          </p>

                          {editingFirstNote ? (
                            <div className="mt-2 flex gap-1.5">
                              <input
                                id="cinema-first-note"
                                type="text"
                                value={firstDraft}
                                onChange={(e) => setFirstDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    onSaveRecordNote(safeFirst.record.id, firstDraft.trim());
                                    setEditingFirstNote(false);
                                    onEditingChange(false);
                                  }
                                  if (e.key === 'Escape') {
                                    setEditingFirstNote(false);
                                    onEditingChange(false);
                                  }
                                }}
                                placeholder="写一句那天自己的心情"
                                maxLength={70}
                                autoFocus
                                className="flex-1 rounded-lg border border-[#9B3424]/40 bg-white px-2.5 py-1 text-xs text-[#241C16]"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  onSaveRecordNote(safeFirst.record.id, firstDraft.trim());
                                  setEditingFirstNote(false);
                                  onEditingChange(false);
                                }}
                                className="rounded-lg bg-[#9B3424] px-3 py-1 text-xs font-semibold text-white"
                              >
                                保存
                              </button>
                            </div>
                          ) : (
                            <div className="mt-2 flex items-center justify-between">
                              <button
                                type="button"
                                onClick={() => {
                                  setFirstDraft(safeFirst.record.userNote || '');
                                  setEditingFirstNote(true);
                                  onEditingChange(true);
                                }}
                                className="pressable inline-flex items-center gap-1 text-[11px] font-medium text-[#8C3623] hover:underline"
                              >
                                <Feather className="h-3 w-3" />
                                <span>{safeFirst.record.userNote ? '修改手记' : '写一句那天的话'}</span>
                              </button>
                              <span className="font-mono-num text-[10.5px] text-[#7D6958]">
                                {firstMontage.index + 1} / {analysis.firstTimes.length}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {analysis.firstTimes.length > 1 && (
                      <div className="mt-3.5 flex items-center gap-1.5">
                        {analysis.firstTimes.map((item, idx) => {
                          const active = idx === firstMontage.index;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              aria-label={`查看第 ${idx + 1} 个初遇`}
                              onClick={() => firstMontage.jumpTo(idx)}
                              className="flex-1 py-1.5"
                            >
                              <span className="block h-[3px] w-full overflow-hidden rounded-full bg-white/24">
                                {active ? (
                                  <span
                                    key={`fp-m-${firstMontage.cycleKey}`}
                                    data-paused={hoverPaused || editingFirstNote}
                                    className="montage-dot-fill block h-full w-full rounded-full bg-[#FCE8BA]"
                                    style={{ '--montage-dur': '3200ms' } as React.CSSProperties}
                                  />
                                ) : (
                                  <span
                                    className="block h-full rounded-full bg-[#FCE8BA]/65"
                                    style={{ width: idx < firstMontage.index ? '100%' : '0%' }}
                                  />
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-white/15 bg-[#120D22]/80 p-5 text-center text-xs text-[#EFE3D0]">
                    这份账单暂未识别到特定「第一次」，可以在第 2 幕「本季明细」里亲手点亮任何一笔为初遇。
                  </div>
                )}
              </div>
            </>
          )}

          {/* CHAPTER C: REUNIONS RAINY WINDOW TIME ARC */}
          {activeJourneyChapter === 'reunions' && (
            <>
              <div className="text-center">
                <p className="text-[12.5px] tracking-[0.08em] text-[#DCE4F2]">
                  隔着时令再推开同一扇门
                </p>
                <h1 className="font-cinema cinema-art-glow mt-1 text-[23px] leading-[1.24] text-[#FFF9EE]">
                  {safeReunion ? (
                    <>
                      最久的一次重逢，隔了
                      <br />
                      <span className="font-marquee tabular-nums text-[56px] leading-none font-semibold text-[#FCE8BA]">
                        <RollingNumber
                          value={analysis.reunions[0]?.gapDays ?? safeReunion.gapDays}
                          active={isActive}
                          delayMs={150}
                        />
                      </span>{' '}
                      <span className="font-brush text-[28px] text-[#FCE8BA]">天</span>
                    </>
                  ) : (
                    '那些隔着季节回访的老地方'
                  )}
                </h1>
              </div>

              <div className="space-y-3" {...cardHoverHandlers}>
                {safeReunion ? (
                  <>
                    <div
                      className="montage-reunion space-y-2.5"
                      data-phase={reunionMontage.phase}
                      style={{ '--dir': reunionMontage.direction } as React.CSSProperties}
                    >
                      <div className="relative pt-5">
                        <div className="pointer-events-none absolute top-0 left-1/2 z-10 -translate-x-1/2">
                          <span className="font-mono-num inline-flex items-center rounded-full border border-[#FCE8BA]/65 bg-[#10182E]/92 px-3 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[#FCE8BA]">
                            隔了 {safeReunion.gapDays} 天 · 共推门 {safeReunion.visitCount} 次
                          </span>
                        </div>

                        <svg
                          viewBox="0 0 360 72"
                          className="h-auto w-full overflow-visible"
                          role="img"
                          aria-label={`隔了 ${safeReunion.gapDays} 天再次重逢`}
                        >
                          <defs>
                            <linearGradient id="reunionArcV2" x1="0%" y1="0%" x2="100%" y2="0%">
                              <stop offset="0%" stopColor={colorFrom} />
                              <stop offset="50%" stopColor="#FCE8BA" />
                              <stop offset="100%" stopColor={colorTo} />
                            </linearGradient>
                          </defs>
                          <line
                            x1="20"
                            y1="60"
                            x2="340"
                            y2="60"
                            stroke="rgba(252,232,186,0.28)"
                            strokeWidth="1"
                            strokeDasharray="3 5"
                          />
                          <path
                            key={`${safeReunion.id}-${isActive ? 'a' : 'i'}`}
                            d="M 20 60 Q 180 -6 340 60"
                            pathLength={100}
                            fill="none"
                            stroke="url(#reunionArcV2)"
                            strokeWidth="3.2"
                            strokeLinecap="round"
                            className="reunion-arc-path"
                          />
                          <circle cx="20" cy="60" r="5.5" fill="#0E1730" stroke={colorFrom} strokeWidth="2.5" />
                          <circle cx="340" cy="60" r="6" fill={colorTo} />
                        </svg>

                        <div className="mt-1 grid grid-cols-2 gap-3 text-[11.5px]">
                          <div>
                            <p className="font-mono-num font-semibold" style={{ color: colorFrom }}>
                              {safeReunion.previous.date.slice(5).replace('-', '.')} ·{' '}
                              {SEASON_META[safeReunion.seasonFrom].name}季
                            </p>
                            <p className="mt-0.5 truncate text-[#F2E6D4]">
                              {formatReadableItem(
                                safeReunion.previous.item,
                                safeReunion.previous.merchant,
                                safeReunion.previous.amount
                              )}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-mono-num font-semibold" style={{ color: colorTo }}>
                              {safeReunion.latest.date.slice(5).replace('-', '.')} ·{' '}
                              {SEASON_META[safeReunion.seasonTo].name}季
                            </p>
                            <p className="mt-0.5 truncate text-[#F2E6D4]">
                              {formatReadableItem(
                                safeReunion.latest.item,
                                safeReunion.latest.merchant,
                                safeReunion.latest.amount
                              )}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="cinema-subtitle-bar rounded-2xl p-3.5 text-left">
                        <h2 className="font-brush text-[24px] leading-tight tracking-[0.05em] text-[#FCE8BA]">
                          {safeReunion.merchantDisplay}
                        </h2>
                        <p className="font-hand mt-1 text-[18.5px] leading-[1.58] text-[#FFF9EE]">
                          “{safeReunion.gentleNote}”
                        </p>
                      </div>
                    </div>

                    {/* Reunion Selector Pills Anchored OUTSIDE Animated Stage */}
                    {analysis.reunions.length > 1 && (
                      <div className="flex flex-wrap justify-center gap-1.5 pt-0.5">
                        {analysis.reunions.map((item, idx) => {
                          const active = idx === reunionMontage.index;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => reunionMontage.jumpTo(idx)}
                              className={`pressable relative overflow-hidden rounded-full border px-3 py-1 text-[11px] transition-colors ${
                                active
                                  ? 'border-[#FCE8BA]/75 bg-[#FCE8BA]/20 font-semibold text-[#FCE8BA]'
                                  : 'border-white/14 bg-[#0D1326]/72 text-[#E4D8C6] hover:bg-white/12'
                              }`}
                            >
                              <span className="tabular-nums">
                                {item.merchantDisplay} · {item.gapDays}天
                              </span>
                              {active && (
                                <span
                                  key={`rp-${reunionMontage.cycleKey}`}
                                  data-paused={hoverPaused}
                                  className="montage-dot-fill absolute right-0 bottom-0 left-0 h-[2px] bg-[#FCE8BA]"
                                  style={{ '--montage-dur': '3400ms' } as React.CSSProperties}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="rounded-2xl border border-white/15 bg-[#10182E]/84 p-5 text-center text-xs text-[#EFE3D0]">
                    导入跨季度账单后，会自动打捞那些隔着时令再次推门的老地方。
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </section>
    );
  }

  // ==================== SCENE 4: 「高光犒赏 · 为热爱买单的时刻」+ AI 主编审片滤镜 ====================
  if (sceneIndex === 4) {
    const joys = analysis.joyHighlights || [];
    const quote =
      curationReport?.highlightQuote ||
      '省钱从来不是委屈自己，而是把省下的小钱，留给真正让你发光的时刻。';

    return (
      <section
        key="scene-4-highlights"
        className={`${stageAnimClass} relative flex h-full w-full flex-col justify-between overflow-hidden px-5 pt-[68px] pb-[max(68px,9.5dvh)]`}
      >
        <CinemaBackdrop
          src="./art/highlight-treat-scene.webp"
          alt="金色黄昏海边栈道、远方摩天轮与向日葵花束礼物"
          particleTheme="fireflies"
          isActive={isActive}
          tintScrim="linear-gradient(to bottom, rgba(22, 13, 24, 0.72) 0%, rgba(28, 16, 26, 0.56) 44%, rgba(16, 10, 20, 0.88) 100%)"
        />

        <div className="relative z-10 flex flex-1 flex-col justify-center gap-3.5">
          {/* Header */}
          <div className="stage-reveal-1">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-[#E6BC72]/35 bg-[#1B1511]/72 px-2.5 py-0.5 text-[11px] text-[#E6BC72]">
              <Compass className="h-3 w-3" />
              <span>
                {curationReport?.usedCloudAi ? '脱敏主编已审片 · 滤除杂项' : '为热爱买单的高光时刻'}
              </span>
            </p>
            <h1 className="font-brush cinema-art-glow mt-2 text-[28px] leading-[1.2] tracking-[0.04em] text-[#FFF9EE] sm:text-[31px]">
              把省下的碎银，
              <br />
              留给真正发光的时刻
            </h1>
            <p className="font-hand cinema-title-shadow mt-1.5 text-[15px] leading-[1.58] text-[#FBE9CE]">
              “{quote}”
            </p>
          </div>

          {/* 3 Vetted Joy Highlight Cards */}
          <div className="stage-reveal-2 space-y-2.5" {...cardHoverHandlers}>
            {joys.length > 0 ? (
              joys.map((item) => (
                <button
                  key={item.record.id}
                  type="button"
                  onClick={() => onOpenBillExplorer({ query: item.record.merchantNormalized })}
                  className="pressable group block w-full rounded-2xl border border-[#E6BC72]/24 bg-[#1C1612]/80 px-3.5 py-2.5 text-left backdrop-blur-sm transition-colors hover:border-[#E6BC72]/55 hover:bg-[#241D17]/88"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="rounded-full border border-[#E6BC72]/35 bg-[#E6BC72]/14 px-2 py-0.5 text-[10px] font-medium text-[#F3D598]">
                        {item.tag}
                      </span>
                      <span className="font-mono-num text-[10.5px] text-[#DFD1BE]">
                        {item.dateCn}
                      </span>
                    </span>
                    <span className="font-mono-num text-[14px] font-bold text-[#E6BC72]">
                      ¥{Math.round(item.record.amount).toLocaleString()}
                    </span>
                  </div>
                  <p className="font-cinema mt-1.5 truncate text-[15.5px] font-semibold text-[#FFF9EE]">
                    {item.record.merchantNormalized}
                    <span className="ml-1.5 text-[11.5px] font-normal text-[#DFD1BE]">
                      · {formatReadableItem(item.record.item, item.record.merchant, item.record.amount)}
                    </span>
                  </p>
                  <p className="font-hand mt-1 text-[12.5px] leading-[1.5] text-[#EFE0CA]/92">
                    {item.storyLine}
                  </p>
                </button>
              ))
            ) : (
              <div className="rounded-2xl border border-white/15 bg-[#1C1612]/80 p-4 text-center text-[13px] text-[#EFE0CA]">
                导入完整账单后，会自动挑出最值得珍藏的热爱与自我犒赏瞬间。
              </div>
            )}
          </div>
        </div>

        {/* Bottom Interactive Curator Filter Chip */}
        {onOpenCuratorModal && (
          <div className="stage-reveal-3 relative z-10 flex items-center justify-between gap-2 rounded-2xl border border-[#E6BC72]/26 bg-[#171310]/82 px-3.5 py-2 backdrop-blur-sm">
            <div className="flex min-w-0 items-center gap-2">
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#E6BC72]" />
              <p className="truncate text-[11.5px] text-[#EFE0CA]">
                {excludedCount > 0 ? (
                  <>
                    回忆杀已避开 <strong className="font-mono-num text-[#E6BC72]">{excludedCount}</strong> 项打印/缴费/医疗杂项
                  </>
                ) : (
                  <>已为本幕审片把关</>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenCuratorModal}
              className="pressable shrink-0 rounded-full border border-[#E6BC72]/48 bg-[#E6BC72]/16 px-2.5 py-1 text-[11px] font-medium text-[#F3D598] hover:bg-[#E6BC72] hover:text-[#1A1106]"
            >
              查看避雷单
            </button>
          </div>
        )}
      </section>
    );
  }

  // ==================== SCENE 5: SUNLIT RICE-PAPER ZERO-SPEND CALENDAR ("留白日历") ====================
  if (sceneIndex === 5) {
    const qMonth = safeQuiet ? safeQuiet.date.slice(5, 7) : '10';
    const qDay = safeQuiet ? safeQuiet.date.slice(8, 10) : '18';

    return (
      <section
        key="scene-5-quiet"
        className={`${stageAnimClass} sunlit-paper-stage relative flex h-full w-full flex-col justify-center gap-4 overflow-hidden px-6 pt-[70px] pb-[max(64px,9dvh)]`}
      >
        <SunlitLeafShadows />
        <span
          aria-hidden="true"
          className="font-brush pointer-events-none absolute -right-4 top-28 select-none text-[200px] leading-none text-[#8C4A27]/[0.06]"
        >
          白
        </span>

        {/* Top Daylight Giant Numeral Hero */}
        <div className="relative z-10">
          <p className="stage-reveal-1 text-[14px] text-[#6B4E37]">这一年，你一共有</p>

          <div className="stage-reveal-2 mt-0.5 flex items-baseline gap-2">
            <span className="font-marquee tabular-nums text-[84px] leading-[0.9] font-semibold text-[#9B3424]">
              <RollingNumber value={analysis.totalQuietDays} active={isActive} delayMs={180} />
            </span>
            <span className="font-brush text-[36px] text-[#3A271B]">天</span>
          </div>

          <h1 className="stage-reveal-2 font-brush mt-1 text-[32px] tracking-[0.08em] text-[#2A1C12]">
            一分钱也没有花
          </h1>

          <p className="stage-reveal-3 mt-1.5 text-[14px] leading-[1.7] text-[#5C4636] [text-wrap:balance]">
            {analysis.practical.dualSourceMerged
              ? '微信 + 支付宝逐日核验，没花钱的日子都留给了自己。'
              : '没有花钱的日子，时间彻底还给了阳光与自己。'}
          </p>
        </div>

        {/* Mid-Stage Interactive 12-Month Zero-Spend Heatmap */}
        {(() => {
          const maxM = Math.max(1, ...analysis.practical.quietDaysByMonth);
          const activeM = selectedQuietMonth;
          const activeDates = activeM !== null ? analysis.practical.quietDatesByMonth[activeM] || [] : [];
          return (
            <div className="stage-reveal-3 relative z-10 rounded-2xl border border-[#8C6D53]/18 bg-[#FFFDF8]/80 px-3 py-2.5">
              <div className="flex items-center justify-between text-[10.5px] text-[#7A5E47]">
                <span className="font-medium text-[#523B2B]">全年 12 月零消费热力阵（点月份查看）</span>
                <span className="font-mono-num">共 {analysis.totalQuietDays} 天</span>
              </div>
              <div className="mt-2 grid grid-cols-12 items-end gap-1">
                {analysis.practical.quietDaysByMonth.map((cnt, mIdx) => {
                  const barH = cnt === 0 ? 4 : Math.max(10, Math.round((cnt / maxM) * 44));
                  const isPeakMonth = cnt === maxM && cnt > 0;
                  const isSelected = activeM === mIdx;
                  return (
                    <button
                      key={mIdx}
                      type="button"
                      onClick={() => setSelectedQuietMonth(isSelected ? null : mIdx)}
                      aria-label={`${mIdx + 1} 月共 ${cnt} 天零消费`}
                      className={`group flex flex-col items-center rounded-md py-0.5 transition-colors ${
                        isSelected ? 'bg-[#9B3424]/12' : 'hover:bg-[#9B3424]/6'
                      }`}
                    >
                      <span
                        className={`font-mono-num mb-0.5 text-[8.5px] ${
                          isSelected || isPeakMonth ? 'font-bold text-[#9B3424]' : 'text-[#8B715B]'
                        }`}
                      >
                        {cnt > 0 ? cnt : ''}
                      </span>
                      <div className="flex h-[46px] w-full items-end justify-center">
                        <span
                          className={`block w-[13px] rounded-t-[3px] transition-colors duration-200 ${
                            cnt === 0
                              ? 'bg-[#8C6D53]/16'
                              : isSelected
                                ? 'bg-[#7D2216]'
                                : isPeakMonth
                                  ? 'bg-[#9B3424]'
                                  : 'bg-[#C67159]/78'
                          }`}
                          style={{ height: `${barH}px` }}
                        />
                      </div>
                      <span
                        className={`font-mono-num mt-0.5 text-[9px] ${
                          isSelected || isPeakMonth ? 'font-bold text-[#9B3424]' : 'text-[#7D6450]'
                        }`}
                      >
                        {mIdx === 11 && analysis.dateEnd.endsWith('-01') ? '12*' : mIdx + 1}
                      </span>
                    </button>
                  );
                })}
              </div>
              {activeM !== null && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-dashed border-[#8C6D53]/20 pt-1.5 text-[10.5px] text-[#5C4430]">
                  <span className="font-semibold text-[#9B3424]">
                    {activeM + 1} 月留白 {activeDates.length} 天：
                  </span>
                  <span className="font-mono-num truncate text-[#6B4E37]">
                    {activeDates.length > 0
                      ? activeDates.slice(0, 5).map((d) => d.slice(5).replace('-', '.')).join(' · ') +
                        (activeDates.length > 5 ? ' …' : '')
                      : '当月暂无整日零消费'}
                  </span>
                </div>
              )}
              {activeM === null && analysis.dateEnd.endsWith('-01') && (
                <p className="mt-1.5 text-right text-[9.5px] text-[#8B715B]">
                  * 12 月账单截至 {analysis.dateEnd.slice(5).replace('-', '.')}
                </p>
              )}
            </div>
          );
        })()}

        {/* Bottom Physical Daily Tear-Off Calendar */}
        <div className="stage-reveal-4 relative z-10 space-y-2.5">
          {allQuietDays.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {allQuietDays.map((q, i) => {
                const active = i === quietMontage.index;
                return (
                  <button
                    key={q.date}
                    type="button"
                    onClick={() => {
                      quietMontage.jumpTo(i);
                      if (autoPlay) onSeekSubStep(i);
                    }}
                    className={`font-mono-num pressable relative overflow-hidden rounded-full border px-3 py-0.5 text-[11px] ${
                      active
                        ? 'border-[#9B3424]/60 bg-[#9B3424] font-semibold text-[#FFFDF8]'
                        : 'border-[#5C4430]/20 bg-[#FFFDF8]/75 text-[#5C4430]'
                    }`}
                  >
                    <span>{q.date.slice(5).replace('-', '.')}</span>
                    {active && (
                      <span
                        key={`qp-${quietMontage.cycleKey}-${currentSubDurationMs}`}
                        data-paused={hoverPaused || editingQuiet}
                        className="montage-dot-fill absolute right-0 bottom-0 left-0 h-[2px] bg-[#FCE8BA]"
                        style={
                          {
                            '--montage-dur': `${autoPlay ? currentSubDurationMs : 3800}ms`,
                          } as React.CSSProperties
                        }
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {safeQuiet && (
            <div className="relative" {...cardHoverHandlers}>
              {allQuietDays.length > 1 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-1.5 top-2 -bottom-1.5 rounded-2xl border border-[#8C6D53]/18 bg-[#FBF4E5] shadow-sm"
                />
              )}
              <div
                className="calendar-tear-sheet montage-calendar relative z-10 overflow-hidden rounded-2xl text-left rotate-[0.6deg]"
                data-phase={quietMontage.phase}
              >
                <div className="flex items-center justify-between bg-[#9B3424] px-4 py-2 text-[#FFF8EC]">
                  <span className="font-mono-num text-[11px] tracking-[0.12em]">
                    {safeQuiet.date.slice(0, 4)} · {SEASON_META[safeQuiet.season].name}季留白
                  </span>
                  <span className="font-mono-num rounded-full bg-[#FFF8EC]/18 px-2 py-0.5 text-[10.5px] font-semibold">
                    ¥0.00
                  </span>
                </div>

                <div className="border-b border-dashed border-[#8C6D53]/28 px-4 pt-3.5 pb-3">
                  <div>
                    <div className="flex items-end justify-between">
                      <div className="flex items-baseline gap-1">
                        <span className="font-marquee tabular-nums text-[44px] leading-none font-semibold text-[#2A1C12]">
                          {qDay}
                        </span>
                        <span className="font-cinema text-[14px] text-[#7A5E47]">/ {qMonth}月</span>
                      </div>
                      <span className="font-brush rounded border border-[#9B3424]/55 px-2 py-0.5 text-[14px] text-[#9B3424]">
                        今日宜放空
                      </span>
                    </div>

                    {editingQuiet ? (
                      <div className="mt-3 space-y-2">
                        <input
                          id="cinema-quiet-input"
                          type="text"
                          value={quietDraft}
                          onChange={(e) => setQuietDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              onSaveQuietNote(safeQuiet.date, quietDraft.trim());
                              setEditingQuiet(false);
                              onEditingChange(false);
                            }
                            if (e.key === 'Escape') {
                              setEditingQuiet(false);
                              onEditingChange(false);
                            }
                          }}
                          placeholder="写一句那天真实的小事"
                          maxLength={60}
                          autoFocus
                          className="w-full rounded-xl border border-[#9B3424]/45 bg-[#FAF3E5] px-3 py-1.5 text-xs text-[#2A1C12]"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onSaveQuietNote(safeQuiet.date, quietDraft.trim());
                              setEditingQuiet(false);
                              onEditingChange(false);
                            }}
                            className="pressable rounded-full bg-[#9B3424] px-3.5 py-1 text-[11px] font-semibold text-white"
                          >
                            印进海报
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingQuiet(false);
                              onEditingChange(false);
                            }}
                            className="px-2 py-1 text-[11px] text-[#6B4E37]"
                          >
                            取消
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="font-hand mt-3 text-[20px] leading-[1.6] text-[#2C1E14]">
                        “{safeQuiet.customText || safeQuiet.perhapsText}”
                      </p>
                    )}
                  </div>
                </div>

                {!editingQuiet && (
                  <div className="flex items-center justify-between bg-[#FAF3E5]/65 px-4 py-2">
                    <span className="text-[10.5px] text-[#7A5E47]">
                      {safeQuiet.customText ? '你的真实补记' : '真实无消费日'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setQuietDraft(safeQuiet.customText || '');
                        setEditingQuiet(true);
                        onEditingChange(true);
                      }}
                      className="pressable inline-flex items-center gap-1 text-[11px] font-medium text-[#9B3424] hover:underline"
                    >
                      <Feather className="h-3 w-3" />
                      <span>{safeQuiet.customText ? '修改这句' : '改写成我的那天'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    );
  }

  // ==================== SCENE 6: 「温柔体检与优化台」FULL PRACTICAL UTILITY WORKBENCH ====================
  if (sceneIndex === 6) {
    const duplicateCharges = analysis.practical.duplicateCharges || [];
    const budgetPlan = analysis.practical.budgetPlan;
    const subAndDupCount = analysis.subscriptions.length + duplicateCharges.length;
    const totalSubAnnual = analysis.subscriptions.reduce((s, x) => s + x.annualEstimate, 0);

    return (
      <section
        key="scene-6-optimize"
        className={`${stageAnimClass} world-mint-helper relative flex h-full w-full flex-col overflow-hidden px-4 pt-[64px] pb-12 sm:px-5`}
      >
        {/* Clean Editorial Workbench Header + Direct Bill Explorer & AI Curator Pills */}
        <div className="relative z-10">
          <div className="stage-reveal-1 flex items-start justify-between gap-2">
            <h1 className="font-brush text-[25px] leading-[1.18] tracking-[0.04em] text-[#143026] sm:text-[28px]">
              把漏掉的小钱，换成更好的热爱
            </h1>
            <div className="mt-0.5 flex shrink-0 items-center gap-1">
              {onOpenCuratorModal && excludedCount > 0 && (
                <button
                  type="button"
                  onClick={onOpenCuratorModal}
                  title="查看从回忆杀中滤除的事务性消费"
                  className="pressable inline-flex items-center gap-1 rounded-full border border-[#9A5218]/25 bg-white/90 px-2 py-1 text-[11px] font-medium text-[#9A5218] hover:bg-[#9A5218] hover:text-white"
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  <span>避雷 {excludedCount}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenBillExplorer()}
                className="pressable inline-flex items-center gap-1 rounded-full border border-[#174C3A]/25 bg-white/92 px-2.5 py-1 text-[11.5px] font-semibold text-[#174C3A] hover:bg-[#174C3A] hover:text-white"
              >
                <Search className="h-3 w-3" strokeWidth={2.2} />
                <span>查全账单</span>
              </button>
            </div>
          </div>

          <p className="stage-reveal-2 mt-1 text-[12px] text-[#355A4B]">
            {analysis.subscriptions.length > 0 || duplicateCharges.length > 0 ? (
              <>
                发现{' '}
                <strong className="font-mono-num text-[#174C3A]">
                  {analysis.subscriptions.length}
                </strong>{' '}
                笔持续续费
                {duplicateCharges.length > 0 && (
                  <>
                    {' '}
                    ·{' '}
                    <strong className="font-mono-num text-[#9A5218]">
                      {duplicateCharges.length}
                    </strong>{' '}
                    处同日重复核对
                  </>
                )}
                {budgetPlan.reclaimableMonthly > 0 && (
                  <>
                    {' '}
                    · 温柔松绑约{' '}
                    <strong className="font-mono-num text-[#174C3A]">
                      ¥{budgetPlan.reclaimableMonthly}/月
                    </strong>
                  </>
                )}
              </>
            ) : (
              <>
                账单整体很清爽 · 建议下月每周自由预算{' '}
                <strong className="font-mono-num text-[#174C3A]">
                  ¥{budgetPlan.suggestedWeeklyCap}
                </strong>
              </>
            )}
          </p>

          {/* Clean Light 3-Tab Switcher */}
          <div
            className="stage-reveal-3 mt-2.5 inline-flex items-center gap-1 rounded-full bg-[#16362A]/8 p-1"
            role="tablist"
            aria-label="切换温柔体检与优化台"
          >
            {(
              [
                {
                  id: 'subs',
                  label: subAndDupCount > 0 ? `续费与防坑 (${subAndDupCount})` : '续费与防坑',
                },
                { id: 'habits', label: '账单体检' },
                { id: 'quick', label: '随手记' },
              ] as const
            ).map((t) => {
              const active = activeCareTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectCareTab(t.id)}
                  className={`pressable relative overflow-hidden rounded-full px-3 py-1 text-[11.5px] font-medium ${
                    active
                      ? 'bg-[#174C3A] text-white'
                      : 'text-[#2C5446] hover:bg-white/65'
                  }`}
                >
                  <span className="relative z-10">{t.label}</span>
                  {active && autoPlay && t.id !== 'quick' && (
                    <span
                      key={`care-bar-${activeCareTab}-${currentSubDurationMs}`}
                      data-paused={hoverPaused}
                      className="montage-dot-fill absolute right-0 bottom-0 left-0 h-[2.5px] bg-[#95E4C5]"
                      style={{ '--montage-dur': `${currentSubDurationMs}ms` } as React.CSSProperties}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Practical Paper Workbench Body */}
        <div
          data-scrollable-scene="true"
          {...cardHoverHandlers}
          className="stage-reveal-4 relative z-10 mt-3 flex-1 overflow-y-auto overscroll-contain pr-0.5 pb-2"
        >
          <div key={activeCareTab} className="season-backdrop-fade space-y-2.5">
            {/* TAB 1: 续费与防坑 */}
            {activeCareTab === 'subs' && (
              <>
                {aiCareNote && (
                  <div className="rounded-2xl border border-[#1E7C5B]/22 bg-[#E7F7F0] px-3.5 py-2.5 text-[11.5px] leading-[1.6] text-[#174636]">
                    <span className="font-semibold">微光轻语：</span>
                    {aiCareNote}
                  </div>
                )}

                {/* Warm Amber-Sage Duplicate Charge Gentle Checkup */}
                {duplicateCharges.length > 0 && (
                  <div className="rounded-2xl border border-[#C68B3C]/34 bg-[#FFF9ED] p-3.5 text-[#3B2A14]">
                    <div className="flex items-center justify-between gap-2">
                      <p className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#8C4D14]">
                        <Clock className="h-3.5 w-3.5 text-[#C68B3C]" />
                        <span>疑似同日重复扣款提醒（{duplicateCharges.length} 处）</span>
                      </p>
                      <span className="text-[10px] text-[#8E6F47]">顺手核对一眼</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-[1.55] text-[#6E5332]">
                      可能是扫码连点，也可能是同天顺手多买了一单，有空点开核对一下就好。
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {duplicateCharges.map((dup) => (
                        <li
                          key={dup.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#C68B3C]/22 bg-white/85 px-3 py-2"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[12.5px] font-semibold text-[#2E2010]">
                              {dup.merchant}
                            </p>
                            <p className="font-mono-num mt-0.5 text-[10.5px] text-[#7D613E]">
                              {dup.date.slice(5)} · {dup.times.join(' / ')} · 间隔 {dup.gapMinutes} 分钟
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="font-mono-num text-[12.5px] font-bold text-[#9A5218]">
                              ¥{dup.amount.toFixed(2)}×{dup.count}
                            </span>
                            <button
                              type="button"
                              onClick={() => onOpenBillExplorer({ query: dup.merchant })}
                              className="pressable rounded-full border border-[#9A5218]/30 bg-[#FFF4DF] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#8C4D14] hover:bg-[#9A5218] hover:text-white"
                            >
                              核对明细
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Verified Recurring Subscriptions */}
                {analysis.subscriptions.length === 0 ? (
                  <div className="rounded-2xl border border-[#174C3A]/12 bg-white/90 p-4 text-center text-xs leading-[1.7] text-[#3C5C4F]">
                    这份账单里没有发现连续多月自动扣款的隐形会员，把生活打理得很轻盈。
                  </div>
                ) : (
                  <div className="space-y-2">
                    {analysis.subscriptions.map((sub) => {
                      const checked = Boolean(markedSubs[sub.id]);
                      const expanded = expandedSubId === sub.id;
                      const bouquets = Math.max(1, Math.round(sub.annualEstimate / 35));
                      return (
                        <div
                          key={sub.id}
                          className={`rounded-2xl border p-3.5 transition-colors ${
                            checked
                              ? 'border-[#1E7C5B] bg-[#E8F8F1]'
                              : 'border-[#174C3A]/12 bg-white/94'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setExpandedSubId(expanded ? null : sub.id)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <p className="flex items-center gap-1 truncate text-[13.5px] font-semibold text-[#163026]">
                                <span className="truncate">{sub.name}</span>
                                <ChevronDown
                                  className={`h-3.5 w-3.5 shrink-0 text-[#527366] transition-transform ${
                                    expanded ? 'rotate-180' : ''
                                  }`}
                                />
                              </p>
                              <p className="font-mono-num mt-0.5 text-[10.5px] text-[#527366]">
                                连续 {sub.occurrences} 月 · ¥{sub.avgAmount.toFixed(2)}/月 · 下次约{' '}
                                {sub.nextEstimatedDate.slice(5)}
                              </p>
                            </button>
                            <span className="font-mono-num shrink-0 text-[13px] font-bold text-[#9A4222]">
                              ¥{sub.annualEstimate}/年
                            </span>
                          </div>

                          {expanded && (
                            <div className="mt-2 rounded-xl bg-[#F2F9F6] px-3 py-2 text-[10.5px] text-[#355A4B]">
                              <p className="font-medium text-[#174C3A]">
                                已核验扣款月份（共 {sub.chargeMonths.length} 期）：
                              </p>
                              <p className="font-mono-num mt-1 leading-relaxed">
                                {sub.chargeMonths.join(' · ')}
                              </p>
                            </div>
                          )}

                          <div className="mt-2.5 flex items-center justify-between border-t border-dashed border-[#174C3A]/12 pt-2">
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#2F6A54]">
                              <Flower2 className="h-3 w-3" />
                              约 {bouquets} 束鲜花
                            </span>
                            <button
                              type="button"
                              onClick={() => onToggleMarkSub(sub.id)}
                              className={`pressable inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold ${
                                checked
                                  ? 'bg-[#174C3A] text-white'
                                  : 'bg-[#174C3A]/10 text-[#174C3A] hover:bg-[#174C3A] hover:text-white'
                              }`}
                            >
                              <Check className="h-3 w-3" />
                              <span>{checked ? '已加入止损清单' : '加入止损清单'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Unified Bottom Action Bar: .ics | .csv | .md | Cancel Guide */}
                <div className="rounded-2xl bg-[#174C3A] p-3 text-white">
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="truncate">
                      {reviewedAnnualSave > 0 ? (
                        <>
                          止损清单明年省{' '}
                          <strong className="font-mono-num text-[#FCE8BA]">
                            ¥{reviewedAnnualSave}
                          </strong>
                        </>
                      ) : totalSubAnnual > 0 ? (
                        <>
                          持续续费年计{' '}
                          <strong className="font-mono-num text-[#FCE8BA]">¥{totalSubAnnual}</strong>
                        </>
                      ) : (
                        <>随时导出整理好的本地账单与复盘</>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyActionMemo}
                      className="pressable inline-flex shrink-0 items-center gap-1 text-[10.5px] text-[#CBEAD9] hover:text-white"
                    >
                      {copiedMemo ? (
                        <ClipboardCheck className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedMemo ? '已复制' : '复制备忘'}</span>
                    </button>
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={onDownloadSubsIcs}
                      className="pressable inline-flex items-center justify-center gap-1 rounded-xl bg-[#FCE8BA] px-2.5 py-1.5 text-[11px] font-semibold text-[#173026] hover:bg-white"
                    >
                      <CalendarPlus className="h-3.5 w-3.5 shrink-0" />
                      <span>提醒 .ics</span>
                    </button>
                    <button
                      type="button"
                      onClick={onDownloadCleanCsv}
                      className="pressable inline-flex items-center justify-center gap-1 rounded-xl border border-white/22 bg-white/10 px-2.5 py-1.5 text-[11px] font-medium text-[#FFF8EC] hover:bg-white/20"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                      <span>合并账单 .csv</span>
                    </button>
                    <button
                      type="button"
                      onClick={onDownloadMarkdown}
                      className="pressable inline-flex items-center justify-center gap-1 rounded-xl border border-white/22 bg-white/10 px-2.5 py-1.5 text-[11px] font-medium text-[#FFF8EC] hover:bg-white/20"
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0" />
                      <span>复盘 .md</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCancelGuide((v) => !v)}
                      className="pressable inline-flex items-center justify-center gap-1 rounded-xl border border-white/22 bg-white/10 px-2.5 py-1.5 text-[11px] font-medium text-[#FFF8EC] hover:bg-white/20"
                    >
                      <span>{showCancelGuide ? '收起关闭路径' : '关闭路径'}</span>
                    </button>
                  </div>
                </div>

                {showCancelGuide && (
                  <div className="space-y-1.5 rounded-2xl border border-[#174C3A]/14 bg-white/92 p-3.5 text-[11px] leading-[1.65] text-[#2C4E41]">
                    <p>
                      <strong>微信关闭续费：</strong>我 → 服务 → 钱包 → 支付设置 → 自动续费
                    </p>
                    <p>
                      <strong>支付宝关闭续费：</strong>我的 → 设置 → 支付设置 → 免密支付/自动扣款
                    </p>
                  </div>
                )}
              </>
            )}

            {/* TAB 2: 账单体检 */}
            {activeCareTab === 'habits' && (() => {
              const realDiscretionary = Math.max(0, analysis.practical.discretionaryAnnualTotal);
              const simHabitAnnual = Math.round((realDiscretionary * discretionaryTrimPct) / 100);
              const simSubAnnual = reviewedAnnualSave > 0 ? reviewedAnnualSave : totalSubAnnual;
              const simTotalAnnual = simHabitAnnual + simSubAnnual;

              const maxMonthTotal = Math.max(
                1,
                ...analysis.practical.monthlyTotals.map((m) => m.total)
              );
              const activeMonthObj =
                analysis.practical.monthlyTotals.find((m) => m.month === selectedSpendMonth) ||
                analysis.practical.monthlyTotals.find(
                  (m) => m.month === analysis.practical.peakSpendMonth?.month
                ) ||
                analysis.practical.monthlyTotals[0];

              return (
                <div className="space-y-2.5">
                  {/* 1. Interactive 12-Month Spend Bar Chart (Click any month -> BillExplorerSheet!) */}
                  <div className="rounded-2xl border border-[#174C3A]/10 bg-white/94 p-3.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[11.5px] font-semibold text-[#174C3A]">
                        12 月支出趋势
                        <span className="ml-1.5 font-normal text-[#4B7566]">· 点月份查明细</span>
                      </span>
                      {activeMonthObj && (
                        <span className="font-mono-num text-[11px] font-bold text-[#9A4222]">
                          {activeMonthObj.label} ¥{activeMonthObj.total.toLocaleString()}
                        </span>
                      )}
                    </div>
                    <div className="mt-2.5 flex h-[62px] items-end justify-between gap-1">
                      {analysis.practical.monthlyTotals.map((m) => {
                        const isPeak = m.month === analysis.practical.peakSpendMonth?.month;
                        const isPicked = activeMonthObj?.month === m.month;
                        const barH = Math.max(8, Math.round((m.total / maxMonthTotal) * 44));
                        return (
                          <button
                            key={m.month}
                            type="button"
                            onClick={() => {
                              setSelectedSpendMonth(m.month);
                              onOpenBillExplorer({ month: m.month });
                            }}
                            aria-label={`查看 ${m.label} 账单明细，支出 ${m.total} 元`}
                            title={`点开查看 ${m.label} 明细（¥${m.total.toLocaleString()}）`}
                            className="group flex flex-1 flex-col items-center gap-0.5"
                          >
                            <div
                              className={`w-full max-w-[16px] rounded-t-sm transition-colors ${
                                isPicked
                                  ? 'bg-[#B72621]'
                                  : isPeak
                                    ? 'bg-[#C86647] group-hover:bg-[#B72621]'
                                    : 'bg-[#2E8B6B]/58 group-hover:bg-[#174C3A]'
                              }`}
                              style={{ height: `${barH}px` }}
                            />
                            <span
                              className={`font-mono-num text-[9px] ${
                                isPicked ? 'font-bold text-[#B72621]' : 'text-[#557467]'
                              }`}
                            >
                              {m.label.replace('月', '')}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. 5 大消费板块占比条 (Click any category -> BillExplorerSheet!) */}
                  {analysis.practical.categoryBreakdown.length > 0 && (
                    <div className="rounded-2xl border border-[#174C3A]/10 bg-white/94 p-3.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-[11.5px] font-semibold text-[#174C3A]">
                          5 大消费板块结构
                        </p>
                        <span className="text-[10.5px] text-[#4B7566]">点板块查明细</span>
                      </div>
                      <div className="mt-2.5 space-y-2">
                        {analysis.practical.categoryBreakdown.slice(0, 5).map((cat, idx) => {
                          const barColor = CATEGORY_BAR_COLORS[idx % CATEGORY_BAR_COLORS.length];
                          return (
                            <button
                              key={cat.name}
                              type="button"
                              onClick={() => onOpenBillExplorer({ category: cat.name })}
                              className="pressable group block w-full text-left"
                            >
                              <div className="flex items-baseline justify-between gap-2 text-[11.5px]">
                                <span className="flex min-w-0 items-baseline gap-1.5 text-[#163026] group-hover:text-[#174C3A]">
                                  <span className="truncate font-medium">{cat.name}</span>
                                  <span className="font-mono-num text-[10px] text-[#5F7D70]">
                                    {cat.count} 笔 · {cat.pct}%
                                  </span>
                                </span>
                                <span className="font-mono-num shrink-0 font-semibold text-[#163026]">
                                  ¥{cat.total.toLocaleString()}
                                </span>
                              </div>
                              <div className="mt-1 h-[6px] w-full overflow-hidden rounded-full bg-[#174C3A]/8">
                                <div
                                  className="h-full w-full origin-left rounded-full transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]"
                                  style={{
                                    transform: `scaleX(${Math.max(0.04, Math.min(1, cat.pct / 100))})`,
                                    backgroundColor: barColor,
                                  }}
                                />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 3A. 高频碎银漏水 Top 3 (smallHabits) */}
                  {analysis.practical.smallHabits.length > 0 && (
                    <div className="rounded-2xl border border-[#174C3A]/10 bg-white/94 p-3.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-[11.5px] font-semibold text-[#174C3A]">
                          高频碎银觉察 Top 3
                        </p>
                        <span className="font-mono-num text-[10.5px] text-[#557467]">
                          累计 ¥{analysis.practical.smallHabitsTotal.toLocaleString()}
                        </span>
                      </div>
                      <ul className="mt-2 space-y-2">
                        {analysis.practical.smallHabits.slice(0, 3).map((h) => (
                          <li
                            key={h.name}
                            className="border-b border-dashed border-[#174C3A]/10 pb-2 last:border-0 last:pb-0"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenBillExplorer({ query: h.name })}
                              className="group flex w-full items-baseline justify-between gap-2 text-left text-[12px]"
                            >
                              <span className="min-w-0 truncate text-[#163026] group-hover:text-[#174C3A]">
                                <span className="font-medium">{h.name}</span>
                                <span className="font-mono-num ml-1.5 text-[10.5px] text-[#5B7A6D]">
                                  {h.count} 次 · 均 ¥{h.avgAmount}
                                </span>
                              </span>
                              <span className="font-mono-num shrink-0 font-bold text-[#9A4222]">
                                ¥{h.totalAmount.toLocaleString()}
                              </span>
                            </button>
                            <p className="mt-0.5 text-[10.5px] text-[#5B7A6D]">{h.friendlyNote}</p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* 3B. 最舍得投入 Top 3 (topExpenses) */}
                  {analysis.practical.topExpenses.length > 0 && (
                    <div className="rounded-2xl border border-[#174C3A]/10 bg-white/94 p-3.5">
                      <p className="text-[11.5px] font-semibold text-[#174C3A]">
                        最舍得投入 Top 3
                      </p>
                      <ul className="mt-2 space-y-1.5">
                        {analysis.practical.topExpenses.slice(0, 3).map((e) => (
                          <li
                            key={e.id}
                            className="border-b border-dashed border-[#174C3A]/10 pb-1.5 last:border-0 last:pb-0"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenBillExplorer({ query: e.merchant })}
                              className="group flex w-full items-baseline justify-between gap-2 text-left text-[12px]"
                            >
                              <span className="min-w-0 truncate text-[#163026] group-hover:text-[#174C3A]">
                                <span className="font-mono-num mr-1.5 text-[10px] text-[#5B7A6D]">
                                  {e.date.slice(5)}
                                </span>
                                <span className="font-medium">{e.merchant}</span>
                              </span>
                              <span className="font-mono-num shrink-0 font-bold text-[#174C3A]">
                                ¥{e.amount.toFixed(0)}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* 4. 刚性 vs 弹性 · 下月每周自由预算卡 + 温柔省钱模拟器 */}
                  <div className="rounded-2xl border border-[#1E7C5B]/22 bg-[#E6F7EF] p-3.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[12px] font-semibold text-[#143D2E]">
                        刚性 vs 弹性 · 下月每周自由预算
                      </span>
                      <span className="font-mono-num text-[11px] font-semibold text-[#1E7C5B]">
                        不委屈自己的轻预算
                      </span>
                    </div>

                    {/* Fixed / Flexible / Suggested Weekly Cap 3-Column Strip */}
                    <div className="mt-2.5 grid grid-cols-3 divide-x divide-[#174C3A]/12 rounded-xl bg-white/88 py-2 text-center">
                      <div className="px-1">
                        <p className="text-[10px] text-[#527366]">固定底线</p>
                        <p className="font-mono-num mt-0.5 text-[12.5px] font-semibold text-[#163026]">
                          ¥{budgetPlan.fixedMonthly.toLocaleString()}
                          <span className="text-[9.5px] font-normal">/月</span>
                        </p>
                      </div>
                      <div className="px-1">
                        <p className="text-[10px] text-[#527366]">可弹性支配</p>
                        <p className="font-mono-num mt-0.5 text-[12.5px] font-semibold text-[#163026]">
                          ¥{budgetPlan.flexibleMonthly.toLocaleString()}
                          <span className="text-[9.5px] font-normal">/月</span>
                        </p>
                      </div>
                      <div className="px-1">
                        <p className="text-[10px] font-medium text-[#174C3A]">每周自由预算</p>
                        <p className="font-mono-num mt-0.5 text-[13.5px] font-bold text-[#145B41]">
                          ¥{budgetPlan.suggestedWeeklyCap.toLocaleString()}
                        </p>
                      </div>
                    </div>

                    {/* Honest Percentage Savings Simulator -> Loving Yourself Better */}
                    <div className="mt-3 border-t border-dashed border-[#174C3A]/16 pt-2.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <label
                          htmlFor="habit-cut-slider"
                          className="text-[11px] text-[#244E3F]"
                        >
                          弹性餐饮与碎银轻减{' '}
                          <strong className="font-mono-num">{discretionaryTrimPct}%</strong>
                          <span className="font-mono-num text-[#4D7364]">
                            （年实花 ¥{realDiscretionary.toLocaleString()}）
                          </span>
                        </label>
                        <span className="font-mono-num shrink-0 text-[13px] font-bold text-[#9A4222]">
                          年留 ¥{simTotalAnnual.toLocaleString()}
                        </span>
                      </div>
                      <input
                        id="habit-cut-slider"
                        type="range"
                        min={0}
                        max={30}
                        step={5}
                        value={discretionaryTrimPct}
                        onChange={(e) => setDiscretionaryTrimPct(Number(e.target.value))}
                        className="mt-1.5 w-full accent-[#174C3A]"
                      />
                      <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-[1.6] text-[#174C3A]">
                        <Heart className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B72621]" />
                        <span>
                          叠加松绑续费（¥{simSubAnnual}/年），省下的钱不是用来委屈自己，而是安心留给
                          <strong>「{budgetPlan.selfCareGoal}」</strong>。
                        </span>
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* TAB 3: 随手记 */}
            {activeCareTab === 'quick' && (
              <div className="space-y-2.5">
                <div className="rounded-2xl border border-[#174C3A]/12 bg-white/94 p-4">
                  <p className="text-[12.5px] font-semibold text-[#174C3A]">
                    补记一句今天的小事（实时印进终幕海报）
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {QUICK_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setQuickInput(chip)}
                        className="pressable rounded-full bg-[#174C3A]/8 px-2.5 py-1 text-[11px] text-[#214B3C] hover:bg-[#174C3A]/16"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!quickInput.trim()) return;
                      onQuickAddSentence(quickInput.trim());
                      setQuickInput('');
                    }}
                    className="mt-3 flex gap-1.5"
                  >
                    <input
                      id="cinema-quick-input"
                      type="text"
                      value={quickInput}
                      onFocus={() => onEditingChange(true)}
                      onBlur={() => onEditingChange(false)}
                      onChange={(e) => setQuickInput(e.target.value)}
                      placeholder="如：看见晚霞，或买热馄饨 18 块"
                      className="flex-1 rounded-xl border border-[#174C3A]/20 bg-[#F5FAF7] px-3 py-2 text-xs text-[#163026]"
                    />
                    <button
                      type="submit"
                      disabled={!quickInput.trim()}
                      className="pressable inline-flex items-center gap-1 rounded-xl bg-[#174C3A] px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-40"
                    >
                      <Send className="h-3 w-3" />
                      <span>记下</span>
                    </button>
                  </form>
                  {previewParsed && (
                    <p className="font-mono-num mt-2 text-[11px] font-medium text-[#1E7C5B]">
                      将记为：
                      {previewParsed.kind === 'spend'
                        ? `消费 · ${previewParsed.merchant} · ¥${previewParsed.amount.toFixed(2)}`
                        : `¥0.00 微光 · ${previewParsed.tag}`}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between rounded-2xl border border-[#174C3A]/10 bg-white/86 px-4 py-3 text-[11.5px] text-[#355A4B]">
                  <span>想翻看手动补记或搜索任意消费？</span>
                  <button
                    type="button"
                    onClick={() => onOpenBillExplorer({ source: 'manual' })}
                    className="pressable inline-flex items-center gap-1 font-semibold text-[#174C3A] underline underline-offset-4"
                  >
                    <span>打开查账台</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  // ==================== SCENE 6: 3D COLLECTIBLE BLIND-BOX POSTER ("终幕典藏海报") ====================
  const topGap = analysis.reunions[0]?.gapDays ?? 0;
  const { aura, altFilmTitles } = analysis.annualFilm;
  const posterIsDark = posterFinish === 'midnight';
  const posterIsHolo = posterFinish === 'holo';

  return (
    <section
      key="scene-6-finale"
      className={`${stageAnimClass} ${
        finaleRevealed && posterIsDark ? 'world-midnight-finale' : 'world-pearl-holo'
      } relative flex h-full w-full flex-col overflow-hidden px-5 pt-[62px] pb-5 transition-colors duration-500`}
    >
      {!finaleRevealed ? (
        /* INTERACTIVE BLIND-BOX: Tap to Flip Open Your 2026 Annual Film Title & Poster */
        <div className="flip-stage relative z-10 flex flex-1 flex-col items-center justify-center text-center">
          <p className="stage-reveal-1 text-[13px] tracking-[0.12em] text-[#6B5B7B]">
            你的 {yearStr} 年度片名已冲印完毕
          </p>

          <button
            type="button"
            onClick={() => onRevealFinale(true)}
            aria-label={`轻点翻开你的 ${yearStr} 年度片名`}
            className="stage-reveal-2 pressable group relative mt-5 flex w-full max-w-[300px] flex-col items-center overflow-hidden rounded-[28px] border border-white/80 bg-white/85 px-6 py-9 shadow-[0_28px_64px_-20px_rgba(72,44,120,0.34)]"
          >
            <span
              aria-hidden="true"
              className="holo-foil-sheen absolute -inset-8 opacity-65 transition-transform duration-500 group-hover:translate-x-6"
            />
            <span
              aria-hidden="true"
              className="relative z-10 block h-20 w-20 rounded-full border-2 border-white shadow-lg"
              style={{
                background: `radial-gradient(circle at 30% 30%, ${aura.hexGlow} 0%, ${aura.hexPrimary} 55%, ${aura.hexSecondary} 100%)`,
              }}
            />
            <p className="font-mono-num relative z-10 mt-4 text-[11px] tracking-[0.14em] text-[#6B5B7B]">
              专属光谱色 · {aura.name}
            </p>
            <h1 className="font-brush relative z-10 mt-2 text-[32px] leading-tight tracking-[0.06em] text-[#221730]">
              翻开你的 <span className="font-marquee tabular-nums text-[34px] font-semibold">{yearStr}</span>
            </h1>
            <p className="relative z-10 mt-1.5 text-[12.5px] text-[#6A5A78]">
              {chosenMoodLine ? `「${chosenMoodLine}」` : '看看这一年被剪成了哪部电影'}
            </p>

            <span className="relative z-10 mt-6 inline-flex items-center gap-1.5 rounded-full bg-[#2A1C12] px-5 py-2 text-[12.5px] font-semibold text-[#F5DEB0] shadow-md transition-transform duration-200 group-hover:scale-[1.03]">
              <Feather className="h-3.5 w-3.5" />
              <span>轻点翻开揭晓</span>
            </span>
          </button>

          <p className="stage-reveal-3 mt-4 text-[11.5px] text-[#7A6B88]">
            翻开后可自选片名并保存 9:16 纪念海报
          </p>
        </div>
      ) : (
        /* REVEALED: Interactive 3D Collectible Movie Ticket Poster + Share & Export Workbench */
        <div
          data-scrollable-scene="true"
          className="flip-reveal-enter relative z-10 flex-1 overflow-y-auto overscroll-contain pr-0.5 pb-2"
        >
          <div
            className="poster-3d-stage mx-auto mt-1 w-full max-w-[356px]"
            onMouseMove={(e) => {
              const card = posterCardRef.current;
              if (!card) return;
              if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const px = (e.clientX - rect.left) / rect.width - 0.5;
              const py = (e.clientY - rect.top) / rect.height - 0.5;
              card.style.transform = `rotateX(${(-py * 7).toFixed(2)}deg) rotateY(${(px * 9).toFixed(2)}deg)`;
              if (holoGlareRef.current) {
                holoGlareRef.current.style.transform = `translate3d(${(px * 64).toFixed(1)}%, ${(py * 36).toFixed(1)}%, 0)`;
              }
            }}
            onMouseLeave={() => {
              if (posterCardRef.current) {
                posterCardRef.current.style.transform = 'rotateX(0deg) rotateY(0deg)';
              }
              if (holoGlareRef.current) {
                holoGlareRef.current.style.transform = 'translate3d(0, 0, 0)';
              }
            }}
          >
            <div ref={posterCardRef} className="poster-3d-card receipt-shell">
              <div
                className={`relative overflow-hidden rounded-t-xl transition-colors duration-300 ${
                  posterIsDark
                    ? 'rounded-b-xl border border-[#E6BC72]/28 bg-[#1D1712] text-[#FFF9EE]'
                    : posterIsHolo
                      ? 'holo-poster-surface'
                      : 'receipt-paper-body'
                }`}
              >
                {posterIsHolo && (
                  <div
                    ref={holoGlareRef}
                    aria-hidden="true"
                    className="holo-specular-glare absolute -inset-12 z-20"
                  />
                )}
                <div className="relative h-[94px] w-full overflow-hidden">
                  <img
                    src="./art/prologue-panorama.webp"
                    alt="四季电影剧照横幅"
                    width={1376}
                    height={768}
                    className="h-full w-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0"
                    style={{
                      background: posterIsHolo
                        ? 'linear-gradient(to bottom, rgba(16, 11, 24, 0.58) 0%, rgba(16, 11, 24, 0.24) 36%, rgba(16, 11, 24, 0.90) 100%)'
                        : 'linear-gradient(to top, rgba(16, 11, 24, 0.90) 0%, rgba(16, 11, 24, 0.28) 70%)',
                    }}
                  />
                  {posterIsHolo && (
                    <p className="font-mono-num absolute top-2 right-0 left-0 text-center text-[9px] font-semibold tracking-[0.14em] text-[#FFF4D6] drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                      典藏编号 {yearStr}-001 · 全息限定
                    </p>
                  )}
                  <div className="absolute right-3 bottom-2.5 left-3 text-center">
                    <p className="font-brush text-[22px] tracking-[0.06em] text-[#FCE8BA]">
                      {activeFilmTitle}
                    </p>
                    <p className="text-[9.5px] text-[#EFE2CE]">
                      {yearStr} 年度生活报告 · {analysis.annualFilm.personaTag}
                    </p>
                  </div>
                </div>

                <div className="px-4 pt-3 pb-3.5">
                  <div className="flex items-center justify-between gap-2 pb-2.5 text-[10.5px]">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span
                        aria-hidden="true"
                        className="h-3 w-3 rounded-full"
                        style={{
                          background: `radial-gradient(circle at 30% 30%, ${aura.hexGlow}, ${aura.hexPrimary}, ${aura.hexSecondary})`,
                        }}
                      />
                      <span>光谱 · {aura.name}</span>
                    </span>
                    <span
                      className={`font-mono-num ${
                        posterIsDark ? 'text-[#BEB09B]' : 'text-[#6A5B4E]'
                      }`}
                    >
                      支出 ¥{analysis.practical.totalSpend.toLocaleString()}
                    </span>
                  </div>

                  <div
                    className={`grid grid-cols-3 divide-x border-t py-2.5 text-center ${
                      posterIsDark
                        ? 'divide-white/14 border-white/16'
                        : 'divide-[#2C241E]/14 border-[#2C241E]/16'
                    }`}
                  >
                    <div className="px-1">
                      <p
                        className={`font-marquee tabular-nums text-[17px] leading-none font-semibold ${
                          posterIsDark ? 'text-[#FCE8BA]' : 'text-[#A62434]'
                        }`}
                      >
                        {analysis.totalQuietDays}
                        <span className="font-cinema ml-0.5 text-[11px]">天</span>
                      </p>
                      <p
                        className={`mt-1 text-[9.5px] ${
                          posterIsDark ? 'text-[#BEB09B]' : 'text-[#6A5B4E]'
                        }`}
                      >
                        零消费留白
                      </p>
                    </div>
                    <div className="px-1">
                      <p className="font-marquee tabular-nums text-[17px] leading-none font-semibold">
                        {analysis.favoritePlace
                          ? analysis.favoritePlace.visitCount
                          : analysis.firstTimes.length}
                        <span className="font-cinema ml-0.5 text-[11px]">次</span>
                      </p>
                      <p
                        className={`mt-1 text-[9.5px] ${
                          posterIsDark ? 'text-[#BEB09B]' : 'text-[#6A5B4E]'
                        }`}
                      >
                        {analysis.favoritePlace ? '最偏爱老店' : '人生第一次'}
                      </p>
                    </div>
                    <div className="px-1">
                      <p className="font-marquee tabular-nums text-[17px] leading-none font-semibold">
                        {topGap > 0 ? topGap : analysis.reunions.length}
                        <span className="font-cinema ml-0.5 text-[11px]">
                          {topGap > 0 ? '天' : '处'}
                        </span>
                      </p>
                      <p
                        className={`mt-1 text-[9.5px] ${
                          posterIsDark ? 'text-[#BEB09B]' : 'text-[#6A5B4E]'
                        }`}
                      >
                        久违重逢
                      </p>
                    </div>
                  </div>

                  <ul
                    className={`space-y-1.5 border-y border-dashed py-2.5 text-[11.5px] ${
                      posterIsDark ? 'border-white/18' : 'border-[#2C241E]/20'
                    }`}
                  >
                    {analysis.receiptLines.slice(0, 5).map((line) => (
                      <li key={line.id} className="flex items-baseline justify-between gap-2">
                        <span
                          className={`min-w-0 truncate ${
                            posterIsDark ? 'text-[#F3E9D8]' : 'text-[#241D1A]'
                          }`}
                        >
                          <span
                            className={`font-mono-num mr-1.5 text-[10px] ${
                              posterIsDark ? 'text-[#B8AA96]' : 'text-[#5A5046]'
                            }`}
                          >
                            {line.dateShort}
                          </span>
                          <span>{line.label}</span>
                        </span>
                        <span
                          className="font-mono-num shrink-0 font-semibold"
                          style={{
                            color: line.isZeroGlimmer
                              ? posterIsDark
                                ? '#F48453'
                                : '#A62434'
                              : posterIsDark
                                ? '#FCE8BA'
                                : '#241D1A',
                          }}
                        >
                          ¥{line.amount.toFixed(2)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-2.5 flex items-end justify-between gap-2.5">
                    <div className="flex-1 space-y-1">
                      {chosenMoodLine && (
                        <p
                          className={`font-hand text-[11px] font-medium ${
                            posterIsDark ? 'text-[#FCE8BA]' : 'text-[#A62434]'
                          }`}
                        >
                          显影心境 · 「{chosenMoodLine}」
                        </p>
                      )}
                      <p
                        className={`font-editorial text-[11.5px] leading-[1.6] ${
                          posterIsDark ? 'text-[#EFE3D0]' : 'text-[#241D1A]'
                        }`}
                      >
                        {whisper}
                      </p>
                    </div>
                    <div
                      className={`flex h-[42px] w-[42px] shrink-0 -rotate-6 flex-col items-center justify-center border-2 p-0.5 ${
                        posterIsDark
                          ? 'border-[#FCE8BA] text-[#FCE8BA]'
                          : 'border-[#A62434] text-[#A62434]'
                      }`}
                    >
                      <div
                        className={`font-editorial flex h-full w-full flex-col items-center justify-center border text-[9.5px] leading-[1.1] font-bold ${
                          posterIsDark ? 'border-[#FCE8BA]' : 'border-[#A62434]'
                        }`}
                      >
                        <span>好好</span>
                        <span>生活</span>
                      </div>
                    </div>
                  </div>

                  <div
                    className={`mt-2.5 flex flex-col items-center border-t border-dashed pt-2 ${
                      posterIsDark ? 'border-white/16' : 'border-[#2C241E]/18'
                    }`}
                  >
                    <div className="flex h-4 items-stretch gap-[1.5px]" aria-hidden="true">
                      {BARCODE_WIDTHS.map((w, i) => (
                        <span
                          key={i}
                          className={`inline-block ${
                            posterIsDark ? 'bg-[#FCE8BA]/70' : 'bg-[#2A221D]/80'
                          }`}
                          style={{ width: `${w}px` }}
                        />
                      ))}
                    </div>
                    <p
                      className={`mt-1 text-[9.5px] ${
                        posterIsDark ? 'text-[#BEB09B]' : 'text-[#5A5046]'
                      }`}
                    >
                      微光慢账 · {yearStr} 年度生活报告 · 账单零上传
                    </p>
                  </div>
                </div>
              </div>
              {!posterIsDark && (
                <div
                  className="receipt-serrated-bottom"
                  style={{ '--receipt-bg': posterIsHolo ? '#F3EBFF' : '#FCF7EC' } as React.CSSProperties}
                  aria-hidden="true"
                />
              )}
            </div>
          </div>

          {/* Compact Single-Strip Customizer BELOW Poster */}
          <div
            className={`mx-auto mt-3 flex max-w-[356px] items-center justify-between gap-2 rounded-2xl border px-3 py-2 ${
              posterIsDark
                ? 'border-white/15 bg-white/8'
                : 'border-[#221730]/10 bg-white/78'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                const curIdx = altFilmTitles.indexOf(activeFilmTitle);
                const next = altFilmTitles[(curIdx + 1) % altFilmTitles.length];
                onSelectFilmTitle(next);
              }}
              className="pressable inline-flex items-center gap-1 rounded-full bg-[#2A1C12] px-2.5 py-1 text-[11px] font-medium text-[#F5DEB0]"
            >
              <Feather className="h-3 w-3" />
              <span>换片名</span>
            </button>

            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'paper', label: '暖纸' },
                  { id: 'midnight', label: '暗夜' },
                  { id: 'holo', label: '全息' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onSetPosterFinish(f.id)}
                  className={`pressable rounded-full px-2.5 py-1 text-[11px] ${
                    posterFinish === f.id
                      ? 'bg-[#B72621] font-semibold text-white'
                      : posterIsDark
                        ? 'text-[#E4D8C6] hover:bg-white/12'
                        : 'text-[#4A3B58] hover:bg-[#221730]/8'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Finale Primary Share & Export Bar */}
          <div className="mx-auto mt-2.5 max-w-[356px] space-y-2">
            <div className="grid grid-cols-12 gap-2">
              <button
                type="button"
                onClick={handleDownloadPoster}
                className="pressable col-span-7 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#B72621] px-4 py-2.5 text-[12.5px] font-semibold text-[#FFF9F0] shadow-[0_12px_28px_-8px_rgba(183,38,33,0.48)] hover:bg-[#9D1E1A]"
              >
                {savedPoster ? <Download className="h-3.5 w-3.5" /> : <Scissors className="h-3.5 w-3.5" />}
                <span>{savedPoster ? '再次保存海报' : '保存 9:16 海报'}</span>
              </button>
              <button
                type="button"
                onClick={handleCopyMomentsCaption}
                className={`pressable col-span-5 inline-flex items-center justify-center gap-1 rounded-full border px-3 py-2.5 text-[12px] font-semibold ${
                  posterIsDark
                    ? 'border-[#FCE8BA]/40 bg-white/10 text-[#FCE8BA] hover:bg-white/16'
                    : 'border-[#221730]/18 bg-white/90 text-[#221730] hover:border-[#B72621]'
                }`}
              >
                <Copy className={`h-3.5 w-3.5 ${posterIsDark ? 'text-[#FCE8BA]' : 'text-[#B72621]'}`} />
                <span>复制配文</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {privacyMode === 'ai-summary' && aiAvailable && (
                <button
                  type="button"
                  onClick={onRefreshAiWhisper}
                  disabled={aiLoading}
                  className={`pressable inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] ${
                    posterIsDark
                      ? 'border-white/18 bg-white/10 text-[#F3E9D8]'
                      : 'border-[#2A1C12]/16 bg-white/84 text-[#2A1C12]'
                  }`}
                >
                  <RefreshCw className={`h-3 w-3 text-[#B52B24] ${aiLoading ? 'animate-spin' : ''}`} />
                  <span>{aiLoading ? '润色中' : '换一句寄语'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onDownloadMarkdown}
                className={`pressable inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                  posterIsDark
                    ? 'border-white/18 bg-white/10 text-[#F3E9D8]'
                    : 'border-[#221730]/15 bg-white/80 text-[#2A1F38]'
                }`}
              >
                <FileText className="h-3 w-3" />
                <span>复盘 .md</span>
              </button>
              <button
                type="button"
                onClick={onDownloadCleanCsv}
                className={`pressable inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                  posterIsDark
                    ? 'border-white/18 bg-white/10 text-[#F3E9D8]'
                    : 'border-[#221730]/15 bg-white/80 text-[#2A1F38]'
                }`}
              >
                <FileSpreadsheet className="h-3 w-3" />
                <span>合并 .csv</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onRevealFinale(false);
                  onGoToScene(0);
                }}
                className={`pressable inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                  posterIsDark
                    ? 'border-white/18 bg-white/10 text-[#F3E9D8]'
                    : 'border-[#221730]/15 bg-white/80 text-[#2A1F38]'
                }`}
              >
                <RotateCcw className="h-3 w-3" />
                <span>重播</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
});
