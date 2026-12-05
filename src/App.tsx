import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  AiDirectorBrief,
  BillExplorerFilter,
  BillRecord,
  GlimmerNote,
  MemoryCurationReport,
  PrivacyMode,
  RecurringSubscription,
  SamplePersonaId,
  SeasonId,
} from './types';
import {
  getSampleRecords,
  getSeasonFromDate,
  normalizeMerchant,
  SAMPLE_PERSONAS,
} from './data/sampleLedger';
import { resolveAssetUrl } from './engine/assetUrl';
import { analyzeLifeLedger } from './engine/lifeAnalyzer';
import { mergeBillSources } from './engine/csvParser';
import { triggerCleanCsvDownload } from './engine/cleanCsvExport';
import {
  checkServerAiStatus,
  parseNaturalQuickInput,
  requestGentleRefinement,
} from './engine/aiCompanion';
import {
  buildLocalDirectorBrief,
  buildSceneDeepDivePrompt,
  requestAiDirectorBrief,
} from './engine/aiDirector';
import {
  curateMemoriesLocally,
  curateMemoriesWithCloudAi,
} from './engine/memoryCurator';
import {
  buildSubscriptionIcsContent,
  triggerIcsDownload,
  triggerMarkdownReportDownload,
  type AgentMutationCallbacks,
} from './engine/lifeAgent';
import type { PosterFinishId } from './engine/receiptCanvas';
import {
  cinemaAudio,
  SCENE_SOUNDTRACKS,
  type SceneTrackMeta,
} from './engine/cinemaAudio';
import {
  resolveStageTxKind,
  STAGE_SCENE_VARIANTS,
  STAGE_TX_META,
  STAGE_TX_MODES,
  type StageTxCustom,
  type StageTxKind,
  type StageTxMode,
} from './engine/stageTransitions';
import {
  computeCinemaSchedule,
  getSubStepStartOffset,
  resolveSubStepIndex,
  type CareChapterId,
  type HelperTabId,
  type JourneyChapterId,
} from './engine/cinemaTimeline';
import {
  CINEMA_SCENES,
  CinemaChrome,
} from './components/CinemaChrome';
import { CinemaScenes } from './components/CinemaScenes';
import { CinemaInterlude } from './components/CinemaInterlude';
import { AgentCopilotPanel } from './components/AgentCopilotPanel';
import { EntryGatewayModal } from './components/EntryGatewayModal';
import { AbaoDailyDesk, type DailyQuickEntry } from './components/AbaoDailyDesk';
import { AiPayloadPreviewModal } from './components/AiPayloadPreviewModal';
import { UnsubscribeGuideModal } from './components/UnsubscribeGuideModal';
import { type ParticleTheme } from './components/CinemaParticles';
const SeasonLedgerSheet = lazy(() => import('./components/SeasonLedgerSheet').then((m) => ({ default: m.SeasonLedgerSheet })));
const BillExplorerSheet = lazy(() => import('./components/BillExplorerSheet').then((m) => ({ default: m.BillExplorerSheet })));
const IntakeDrawer = lazy(() => import('./components/IntakeDrawer').then((m) => ({ default: m.IntakeDrawer })));
import {
  MOOD_LINE_OPTIONS,
  ReportDevelopingOverlay,
} from './components/ReportDevelopingOverlay';
const MemoryCuratorModal = lazy(() => import('./components/MemoryCuratorModal').then((m) => ({ default: m.MemoryCuratorModal })));

const STORAGE_KEY = 'weiguang_life_state_v3';

interface ActiveStageTransition extends StageTxCustom {
  gen: number;
}

interface PersistedUserState {
  samplePersona?: SamplePersonaId;
  glimmers?: GlimmerNote[];
  customQuietNotes?: Record<string, string>;
  markedSubs?: Record<string, boolean>;
  resolvedSubs?: Record<string, boolean>;
  resolvedDuplicates?: Record<string, boolean>;
  customFilmTitle?: string | null;
  lastSceneIndex?: number;
  customWeeklyCap?: number | null;
  dailyEntries?: DailyQuickEntry[];
}

const VALID_PERSONAS: SamplePersonaId[] = ['worker', 'saver', 'wanderer', 'creator', 'family'];

function loadPersistedState(): PersistedUserState {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as PersistedUserState;
    if (parsed.samplePersona && !VALID_PERSONAS.includes(parsed.samplePersona)) {
      parsed.samplePersona = 'worker';
    }
    return parsed;
  } catch {
    return {};
  }
}


function getParticleTheme(
  sceneIndex: number,
  season: SeasonId,
  _journeyChapter: JourneyChapterId
): ParticleTheme {
  if (sceneIndex === 1) {
    if (season === 'spring') return 'sakura';
    if (season === 'summer') return 'fireflies';
    if (season === 'autumn') return 'leaves';
    return 'snow';
  }
  if (sceneIndex === 3) return 'dust';
  if (sceneIndex === 4) return 'starlight';
  if (sceneIndex === 5) return 'fireworks';
  if (sceneIndex === 6) return 'fireflies';
  if (sceneIndex === 7) return 'leaves';
  if (sceneIndex === 9) return 'starlight';
  return 'dust';
}

export default function App() {
  const initialSaved = useMemo(() => loadPersistedState(), []);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [txMode, setTxMode] = useState<StageTxMode>('auto');
  const [txSpec, setTxSpec] = useState<ActiveStageTransition>({
    kind: 'portal',
    dir: 1,
    reduced: false,
    gen: 0,
  });
  const [activeTxKind, setActiveTxKind] = useState<StageTxKind | 'idle'>('idle');
  const [activeSeason, setActiveSeason] = useState<SeasonId>('spring');
  const [seasonCruisePaused, setSeasonCruisePaused] = useState(false);
  const [activeCareChapter, setActiveCareChapter] = useState<CareChapterId>('favorite');
  const [activeJourneyChapter, setActiveJourneyChapter] = useState<JourneyChapterId>('wander');
  const [samplePersona, setSamplePersona] = useState<SamplePersonaId>(
    initialSaved.samplePersona || 'worker'
  );

  // Dual-source bill storage (supports simultaneous WeChat + Alipay merge & dedupe!)
  const [wechatRecords, setWechatRecords] = useState<BillRecord[]>([]);
  const [alipayRecords, setAlipayRecords] = useState<BillRecord[]>([]);
  const [manualRecords, setManualRecords] = useState<BillRecord[]>([]);
  const [recordOverrides, setRecordOverrides] = useState<
    Record<string, { manualFirst?: boolean; userNote?: string }>
  >({});

  const [glimmers, setGlimmers] = useState<GlimmerNote[]>(initialSaved.glimmers || []);
  const [customQuietNotes, setCustomQuietNotes] = useState<Record<string, string>>(
    initialSaved.customQuietNotes || {}
  );
  const [markedSubs, setMarkedSubs] = useState<Record<string, boolean>>(
    initialSaved.markedSubs || {}
  );
  const [resolvedSubs, setResolvedSubs] = useState<Record<string, boolean>>(
    initialSaved.resolvedSubs || {}
  );
  const [resolvedDuplicates, setResolvedDuplicates] = useState<Record<string, boolean>>(
    initialSaved.resolvedDuplicates || {}
  );
  const [customFilmTitle, setCustomFilmTitle] = useState<string | null>(
    initialSaved.customFilmTitle ?? null
  );
  const [resumeSceneIndex, setResumeSceneIndex] = useState<number | null>(() => {
    const saved = initialSaved.lastSceneIndex;
    return typeof saved === 'number' && Number.isInteger(saved) && saved >= 1 && saved <= 9
      ? saved
      : null;
  });

  // Agent Companion, Bill Explorer & Finale state
  const [agentDesktopOpen, setAgentDesktopOpen] = useState(true);
  const [agentMobileOpen, setAgentMobileOpen] = useState(false);
  const [billExplorerOpen, setBillExplorerOpen] = useState(false);
  const [billExplorerFilter, setBillExplorerFilter] = useState<BillExplorerFilter | null>(null);
  const [posterFinish, setPosterFinish] = useState<PosterFinishId>('paper');
  const [finaleRevealed, setFinaleRevealed] = useState(false);

  // Playback, non-uniform 7-act director timeline & non-blocking bottom whisper ribbon
  const [autoPlay, setAutoPlay] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.4>(1);
  const [autoSubIndex, setAutoSubIndex] = useState(0);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [activeCareTab, setActiveCareTab] = useState<HelperTabId>('subs');
  const [interludeTarget, setInterludeTarget] = useState<number | null>(null);
  const [interludePhase, setInterludePhase] = useState<'hidden' | 'showing' | 'fading'>('hidden');
  const [soundOn, setSoundOn] = useState(false);

  // Privacy & optional anonymized AI summary
  const [privacyMode, setPrivacyMode] = useState<PrivacyMode>('ai-summary');
  const [aiAvailable, setAiAvailable] = useState(false);
  const [aiModel, setAiModel] = useState<string | undefined>(undefined);
  const [aiWhisper, setAiWhisper] = useState<string | null>(null);
  const [aiCareNote, setAiCareNote] = useState<string | undefined>(undefined);
  const [aiLoading, setAiLoading] = useState(false);

  // Overlays, Opening Entry Gateway, Abao Daily Desk, AI Payload Transparency, Darkroom Developing Ceremony, Cloud AI Director & input lock
  const [gatewayOpen, setGatewayOpen] = useState(true);
  const [dailyDeskOpen, setDailyDeskOpen] = useState(false);
  const [payloadPreviewOpen, setPayloadPreviewOpen] = useState(false);
  const [activeUnsubSub, setActiveUnsubSub] = useState<RecurringSubscription | null>(null);
  const [customWeeklyCap, setCustomWeeklyCap] = useState<number | null>(
    typeof initialSaved.customWeeklyCap === 'number' && initialSaved.customWeeklyCap >= 80
      ? initialSaved.customWeeklyCap
      : null
  );
  const [dailyEntries, setDailyEntries] = useState<DailyQuickEntry[]>(
    Array.isArray(initialSaved.dailyEntries) ? initialSaved.dailyEntries : []
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'glimmer' | 'import' | 'privacy'>('import');
  const [ledgerSheetOpen, setLedgerSheetOpen] = useState(false);
  const [developingOpen, setDevelopingOpen] = useState(false);
  const [developingMode, setDevelopingMode] = useState<'sample' | 'real'>('sample');
  const [developingAutoAdvance, setDevelopingAutoAdvance] = useState(true);
  const [developingTargetScene, setDevelopingTargetScene] = useState<0 | 1>(0);
  const [developingLedgerLabel, setDevelopingLedgerLabel] = useState<string>('');
  const [cloudDirectorBrief, setCloudDirectorBrief] = useState<AiDirectorBrief | null>(null);
  const [directorLoading, setDirectorLoading] = useState(false);
  const [pendingAgentPrompt, setPendingAgentPrompt] = useState<{ id: number; text: string } | null>(null);
  const [curatorModalOpen, setCuratorModalOpen] = useState(false);
  const [allowCloudCurator, setAllowCloudCurator] = useState(true);
  const [curatingAi, setCuratingAi] = useState(false);
  const [cloudCurationReport, setCloudCurationReport] = useState<MemoryCurationReport | null>(null);
  const [restoredMerchants, setRestoredMerchants] = useState<Record<string, boolean>>({});
  const [chosenMoodLine, setChosenMoodLine] = useState<string>(MOOD_LINE_OPTIONS[0]);
  const [isEditingText, setIsEditingText] = useState(false);
  const curationGenRef = useRef(0);

  const [toastMsg, setToastMsg] = useState('');
  const [toastOpen, setToastOpen] = useState(false);
  const toastTimerRef = useRef<number | null>(null);
  const sceneIndexRef = useRef(0);
  const stageTxTimerRef = useRef<number | null>(null);
  const stageTxGenRef = useRef(0);
  const activeLayerRef = useRef<HTMLDivElement | null>(null);
  const wheelLockRef = useRef(0);
  const wheelAccumRef = useRef(0);
  const wheelLastEventRef = useRef(0);
  const touchStartYRef = useRef<number | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const touchAxisRef = useRef<'x' | 'y' | null>(null);
  const touchDeltaYRef = useRef(0);
  const touchScrollableRef = useRef<HTMLElement | null>(null);
  const touchHorizScrollRef = useRef<HTMLElement | null>(null);
  const touchDraggingRef = useRef(false);
  const lastSwipeAtRef = useRef(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const activeBarRef = useRef<HTMLSpanElement | null>(null);
  const sceneElapsedRef = useRef(0);
  const lastTickRef = useRef<number | null>(null);
  const autoSubIndexRef = useRef(0);
  const interludeTimersRef = useRef<number[]>([]);
  const interludeTargetRef = useRef<number | null>(null);

  const totalScenes = CINEMA_SCENES.length;
  const interactionLocked =
    gatewayOpen ||
    dailyDeskOpen ||
    payloadPreviewOpen ||
    Boolean(activeUnsubSub) ||
    drawerOpen ||
    ledgerSheetOpen ||
    billExplorerOpen ||
    agentMobileOpen ||
    developingOpen ||
    curatorModalOpen ||
    isEditingText;

  const hasImportedReal = wechatRecords.length > 0 || alipayRecords.length > 0;
  const isSample = !hasImportedReal;

  const sourceLabel = useMemo(() => {
    if (isSample) {
      const pMeta = SAMPLE_PERSONAS.find((p) => p.id === samplePersona);
      return pMeta ? `样本 · ${pMeta.label}` : '2026 示例样本';
    }
    if (wechatRecords.length > 0 && alipayRecords.length > 0) return '微信+支付宝双账单';
    if (wechatRecords.length > 0) return '我的微信本地账单';
    return '我的支付宝本地账单';
  }, [isSample, samplePersona, wechatRecords.length, alipayRecords.length]);

  const effectiveRecords = useMemo(() => {
    const base = isSample
      ? mergeBillSources([getSampleRecords(samplePersona), manualRecords]).records
      : mergeBillSources([wechatRecords, alipayRecords, manualRecords]).records;
    if (Object.keys(recordOverrides).length === 0) return base;
    return base.map((r) => {
      const ov = recordOverrides[r.id];
      return ov ? { ...r, ...ov } : r;
    });
  }, [isSample, samplePersona, wechatRecords, alipayRecords, manualRecords, recordOverrides]);

  // Accurate per-scene art preloading: fetch current + next scene's exact WebP assets
  useEffect(() => {
    const SCENE_ART_MAP: Record<number, string[]> = {
      0: ['./art/prologue-panorama.webp'],
      1: ['./art/season-spring.webp', './art/season-summer.webp', './art/season-autumn.webp', './art/season-winter.webp'],
      2: ['./art/care-cafe-scene.webp'],
      3: ['./art/care-midnight-scene.webp'],
      4: ['./art/journey-wander-scene.webp'],
      5: ['./art/first-times-hero.webp'],
      6: ['./art/highlight-treat-scene.webp'],
      7: ['./art/desk-receipt-bg.webp'],
      8: ['./art/desk-receipt-bg.webp'],
      9: ['./art/desk-receipt-bg.webp'],
    };
    const urls = new Set<string>([
      ...(SCENE_ART_MAP[sceneIndex] || []),
      ...(SCENE_ART_MAP[sceneIndex + 1] || []),
    ]);
    urls.forEach((url) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = resolveAssetUrl(url);
    });
  }, [sceneIndex]);

  useEffect(() => {
    // Only persist sample-mode preferences; real-bill session state stays strictly in volatile memory
    if (!isSample) return;
    try {
      const persistedScene =
        sceneIndex > 0 ? sceneIndex : resumeSceneIndex !== null ? resumeSceneIndex : undefined;
      const payload: PersistedUserState = {
        samplePersona,
        glimmers,
        customQuietNotes,
        markedSubs,
        resolvedSubs,
        resolvedDuplicates,
        customFilmTitle,
        lastSceneIndex: persistedScene,
        customWeeklyCap,
        dailyEntries: dailyEntries.slice(0, 30),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors in private browsing
    }
  }, [
    isSample,
    samplePersona,
    glimmers,
    customQuietNotes,
    markedSubs,
    resolvedSubs,
    resolvedDuplicates,
    customFilmTitle,
    sceneIndex,
    resumeSceneIndex,
    customWeeklyCap,
    dailyEntries,
  ]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setToastOpen(true);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastOpen(false);
    }, 3200);
  }, []);

  useEffect(() => {
    return cinemaAudio.subscribe((_meta, playing) => {
      setSoundOn(playing);
    });
  }, []);

  useEffect(() => {
    checkServerAiStatus().then((st) => {
      setAiAvailable(st.configured);
      setAiModel(undefined);
    });
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (stageTxTimerRef.current) window.clearTimeout(stageTxTimerRef.current);
      interludeTimersRef.current.forEach((id) => window.clearTimeout(id));
      interludeTimersRef.current = [];
      cinemaAudio.stop();
    };
  }, []);

  const localCurationReport = useMemo(
    () => curateMemoriesLocally(effectiveRecords),
    [effectiveRecords]
  );

  const activeCurationReport = cloudCurationReport ?? localCurationReport;

  const excludedMerchantSet = useMemo(() => {
    const set = new Set<string>();
    for (const item of activeCurationReport.excluded) {
      if (!restoredMerchants[item.merchant]) {
        set.add(item.merchant);
      }
    }
    return set;
  }, [activeCurationReport, restoredMerchants]);

  const analysis = useMemo(
    () =>
      analyzeLifeLedger(effectiveRecords, glimmers, customQuietNotes, {
        sourceLabel,
        isSample,
        excludedMerchants: excludedMerchantSet,
      }),
    [effectiveRecords, glimmers, customQuietNotes, sourceLabel, isSample, excludedMerchantSet]
  );

  const runAiMemoryCuration = useCallback(
    async (recordsToCurate: BillRecord[], useCloud: boolean) => {
      curationGenRef.current += 1;
      const gen = curationGenRef.current;
      if (!useCloud) {
        setCuratingAi(false);
        setCloudCurationReport(null);
        return;
      }
      setCuratingAi(true);
      try {
        const report = await curateMemoriesWithCloudAi(recordsToCurate, { allowCloudAi: true });
        if (curationGenRef.current === gen) {
          setCloudCurationReport(report);
        }
      } finally {
        if (curationGenRef.current === gen) {
          setCuratingAi(false);
        }
      }
    },
    []
  );

  const schedule = useMemo(() => computeCinemaSchedule(analysis), [analysis]);
  const barWeights = useMemo(() => schedule.scenes.map((s) => s.barWeight), [schedule]);

  useEffect(() => {
    setActiveCareTab(schedule.helperTabs[0] ?? 'habits');
  }, [schedule.helperTabs]);

  const clearInterludeTimers = useCallback(() => {
    interludeTimersRef.current.forEach((id) => window.clearTimeout(id));
    interludeTimersRef.current = [];
  }, []);

  const commitScene = useCallback(
    (clamped: number, playAudio: boolean) => {
      const prev = sceneIndexRef.current;
      sceneIndexRef.current = clamped;
      sceneElapsedRef.current = 0;
      lastTickRef.current = null;
      autoSubIndexRef.current = 0;
      if (activeBarRef.current) activeBarRef.current.style.transform = 'scaleX(0)';
      setAutoSubIndex(0);
      setHoverPaused(false);
      if (clamped === 1) setActiveSeason(schedule.seasonReel[0] ?? 'spring');
      if (clamped === 8) setActiveCareTab(schedule.helperTabs[0] ?? 'habits');

      if (prev !== clamped && playAudio) {
        cinemaAudio.setSceneMood(clamped);
        cinemaAudio.playSceneChime();
      }
      setSceneIndex(clamped);
      if (clamped > 0) setResumeSceneIndex(null);
      if (clamped >= totalScenes - 2) setAutoPlay(false);
    },
    [
      schedule.seasonReel,
      schedule.careChapters,
      schedule.journeyChapters,
      schedule.helperTabs,
      totalScenes,
    ]
  );

  const triggerSceneTransition = useCallback(
    (nextIdx: number, showSilhouetteRibbon: boolean) => {
      const clamped = Math.max(0, Math.min(totalScenes - 1, nextIdx));
      const prev = sceneIndexRef.current;
      if (clamped === prev) return;

      clearInterludeTimers();

      if (activeLayerRef.current) {
        activeLayerRef.current.style.transition = '';
        activeLayerRef.current.style.transform = '';
      }

      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (stageTxTimerRef.current) {
        window.clearTimeout(stageTxTimerRef.current);
        stageTxTimerRef.current = null;
      }

      const kind = resolveStageTxKind(prev, clamped, txMode);
      const dir: 1 | -1 = clamped > prev ? 1 : -1;
      stageTxGenRef.current += 1;
      const gen = stageTxGenRef.current;
      setTxSpec({ kind, dir, reduced, gen });
      setActiveTxKind(reduced ? 'idle' : kind);
      if (!reduced) {
        stageTxTimerRef.current = window.setTimeout(() => {
          if (stageTxGenRef.current === gen) {
            setActiveTxKind('idle');
          }
          stageTxTimerRef.current = null;
        }, 560);
      }

      commitScene(clamped, true);

      const shouldShowRibbon = showSilhouetteRibbon && clamped > 0 && !reduced;
      if (!shouldShowRibbon) {
        interludeTargetRef.current = null;
        setInterludeTarget(null);
        setInterludePhase('hidden');
        return;
      }

      interludeTargetRef.current = clamped;
      setInterludeTarget(clamped);
      setInterludePhase('showing');

      const tHide = window.setTimeout(() => {
        interludeTargetRef.current = null;
        setInterludeTarget(null);
        setInterludePhase('hidden');
      }, 1360);

      interludeTimersRef.current = [tHide];
    },
    [totalScenes, txMode, clearInterludeTimers, commitScene]
  );

  const skipInterlude = useCallback(() => {
    clearInterludeTimers();
    interludeTargetRef.current = null;
    setInterludeTarget(null);
    setInterludePhase('hidden');
  }, [clearInterludeTimers]);

  const goToScene = useCallback(
    (nextIdx: number) => {
      triggerSceneTransition(nextIdx, false);
    },
    [triggerSceneTransition]
  );

  const goNext = useCallback(() => {
    if (sceneIndexRef.current >= totalScenes - 1) return;
    triggerSceneTransition(sceneIndexRef.current + 1, false);
  }, [totalScenes, triggerSceneTransition]);

  const goPrev = useCallback(() => {
    if (sceneIndexRef.current <= 0) return;
    triggerSceneTransition(sceneIndexRef.current - 1, false);
  }, [triggerSceneTransition]);

  // Director-Cut 8-Act Non-Uniform Auto-Play Clock
  useEffect(() => {
    if (!autoPlay || interactionLocked || hoverPaused || sceneIndex >= totalScenes - 1) {
      lastTickRef.current = null;
      return;
    }

    const spec = schedule.scenes[sceneIndex];
    if (!spec) return;

    let rafId = 0;
    lastTickRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(800, Math.max(0, now - (lastTickRef.current ?? now)));
      lastTickRef.current = now;
      sceneElapsedRef.current += dt * playbackRate;

      const ratio = Math.min(1, sceneElapsedRef.current / spec.totalMs);
      if (activeBarRef.current) {
        activeBarRef.current.style.transform = `scaleX(${ratio})`;
      }

      const nextSub = resolveSubStepIndex(sceneElapsedRef.current, spec.subDurations);
      if (nextSub !== autoSubIndexRef.current) {
        autoSubIndexRef.current = nextSub;
        setAutoSubIndex(nextSub);
        if (sceneIndex === 1) {
          setActiveSeason(schedule.seasonReel[nextSub] ?? 'spring');
        } else if (sceneIndex === 8) {
          setActiveCareTab(schedule.helperTabs[nextSub] ?? 'habits');
        }
      }

      if (sceneElapsedRef.current >= spec.totalMs) {
        if (sceneIndex + 1 === 8) {
          setAutoPlay(false);
          triggerSceneTransition(8, true);
          showToast('已为你驻留省心台，整理完点下方进入终幕');
        } else {
          triggerSceneTransition(sceneIndex + 1, true);
        }
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      lastTickRef.current = null;
    };
  }, [
    autoPlay,
    playbackRate,
    interactionLocked,
    hoverPaused,
    sceneIndex,
    totalScenes,
    schedule,
    triggerSceneTransition,
    showToast,
  ]);

  const handleSeekSubStep = useCallback(
    (subIdx: number) => {
      const spec = schedule.scenes[sceneIndex];
      if (!spec || spec.subDurations.length <= 1) return;
      const clampedSub = Math.max(0, Math.min(spec.subDurations.length - 1, subIdx));
      const offset = getSubStepStartOffset(clampedSub, spec.subDurations);
      sceneElapsedRef.current = offset + 16;
      lastTickRef.current = performance.now();
      autoSubIndexRef.current = clampedSub;
      setAutoSubIndex(clampedSub);
      const ratio = Math.min(1, sceneElapsedRef.current / spec.totalMs);
      if (activeBarRef.current) {
        activeBarRef.current.style.transform = `scaleX(${ratio})`;
      }
    },
    [schedule, sceneIndex]
  );

  const handleSelectSeason = useCallback(
    (sid: SeasonId) => {
      setSeasonCruisePaused(true);
      setActiveSeason(sid);
      if (sceneIndex === 1 && autoPlay) {
        const idx = schedule.seasonReel.indexOf(sid);
        if (idx >= 0) handleSeekSubStep(idx);
      }
    },
    [sceneIndex, autoPlay, schedule.seasonReel, handleSeekSubStep]
  );

  const handleSelectCareChapter = useCallback(
    (ch: CareChapterId) => {
      setActiveCareChapter(ch);
      if (sceneIndex === 2 && autoPlay) {
        const idx = schedule.careChapters.indexOf(ch);
        if (idx >= 0) handleSeekSubStep(idx);
      }
    },
    [sceneIndex, autoPlay, schedule.careChapters, handleSeekSubStep]
  );

  const handleSelectJourneyChapter = useCallback(
    (ch: JourneyChapterId) => {
      setActiveJourneyChapter(ch);
      if (sceneIndex === 3 && autoPlay) {
        const idx = schedule.journeyChapters.indexOf(ch);
        if (idx >= 0) handleSeekSubStep(idx);
      }
    },
    [sceneIndex, autoPlay, schedule.journeyChapters, handleSeekSubStep]
  );

  const handleSelectCareTab = useCallback(
    (tab: HelperTabId) => {
      setActiveCareTab(tab);
      if (sceneIndex === 8 && autoPlay) {
        const idx = schedule.helperTabs.indexOf(tab);
        if (idx >= 0) {
          handleSeekSubStep(idx);
        } else {
          setAutoPlay(false);
        }
      }
    },
    [sceneIndex, autoPlay, schedule.helperTabs, handleSeekSubStep]
  );

  // Keyboard navigation (Arrow keys / Space)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (interactionLocked) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (
        e.key === ' ' &&
        (tag === 'BUTTON' || tag === 'A' || Boolean(target?.closest('button, a, [role="button"]')))
      ) {
        return;
      }

      const isWorkbench = sceneIndex === 8 || sceneIndex === 9;
      if (!isWorkbench && (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'PageDown')) {
        e.preventDefault();
        goNext();
      } else if (!isWorkbench && (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'PageUp')) {
        e.preventDefault();
        goPrev();
      } else if (e.key === ' ') {
        if (sceneIndex < totalScenes - 2) {
          e.preventDefault();
          setAutoPlay((v) => !v);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [interactionLocked, goNext, goPrev, sceneIndex, totalScenes]);

  // Smooth delta-accumulating wheel & live tactile rubber-band touch navigation
  // Scenes 8 (省心工作台) & 9 (终幕海报台) are high-utility workbenches: lock wheel/swipe so scrolling NEVER kicks the user out!
  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      if (interactionLocked || Math.abs(e.deltaY) < 1) return;
      if (sceneIndexRef.current === 8 || sceneIndexRef.current === 9) {
        wheelAccumRef.current = 0;
        return;
      }
      const scrollable = (e.target as HTMLElement | null)?.closest?.(
        '[data-scrollable-scene="true"]'
      ) as HTMLElement | null;
      if (scrollable && scrollable.scrollHeight > scrollable.clientHeight + 4) {
        const atTop = scrollable.scrollTop <= 2;
        const atBottom =
          scrollable.scrollTop + scrollable.clientHeight >= scrollable.scrollHeight - 2;
        if ((e.deltaY > 0 && !atBottom) || (e.deltaY < 0 && !atTop)) {
          wheelAccumRef.current = 0;
          return;
        }
      }

      const now = performance.now();
      if (now - wheelLockRef.current < 580) {
        wheelAccumRef.current = 0;
        return;
      }

      if (
        now - wheelLastEventRef.current > 160 ||
        (wheelAccumRef.current !== 0 && Math.sign(e.deltaY) !== Math.sign(wheelAccumRef.current))
      ) {
        wheelAccumRef.current = 0;
      }
      wheelLastEventRef.current = now;
      wheelAccumRef.current += e.deltaY;

      if (Math.abs(wheelAccumRef.current) < 42) return;

      const dir = wheelAccumRef.current > 0 ? 1 : -1;
      wheelAccumRef.current = 0;
      wheelLockRef.current = now;
      if (dir > 0) goNext();
      else goPrev();
    },
    [interactionLocked, goNext, goPrev]
  );

  const handleTouchStart = useCallback(
    (e: React.TouchEvent) => {
      if (interactionLocked || e.touches.length !== 1) return;
      if (sceneIndexRef.current === 8 || sceneIndexRef.current === 9) {
        touchStartYRef.current = null;
        touchStartXRef.current = null;
        return;
      }
      touchStartYRef.current = e.touches[0].clientY;
      touchStartXRef.current = e.touches[0].clientX;
      touchAxisRef.current = null;
      touchDeltaYRef.current = 0;
      touchDraggingRef.current = false;
      const targetEl = e.target as HTMLElement | null;
      const scrollable = targetEl?.closest?.(
        '[data-scrollable-scene="true"]'
      ) as HTMLElement | null;
      touchScrollableRef.current =
        scrollable && scrollable.scrollHeight > scrollable.clientHeight + 4 ? scrollable : null;

      // Detect horizontally scrollable children (e.g., pill carousels) so horizontal swipe never fights them
      let horiz: HTMLElement | null = null;
      let cur = targetEl;
      while (cur && cur !== rootRef.current) {
        if (cur.scrollWidth > cur.clientWidth + 6) {
          const ovx = window.getComputedStyle(cur).overflowX;
          if (ovx === 'auto' || ovx === 'scroll') {
            horiz = cur;
            break;
          }
        }
        cur = cur.parentElement;
      }
      touchHorizScrollRef.current = horiz;
    },
    [interactionLocked]
  );

  const handleTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (interactionLocked || touchStartYRef.current === null || e.touches.length !== 1) return;
      const dy = e.touches[0].clientY - touchStartYRef.current;
      const dx = e.touches[0].clientX - (touchStartXRef.current ?? e.touches[0].clientX);

      // Lock gesture axis smoothly on first deliberate drag (> 8px)
      if (!touchAxisRef.current) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        touchAxisRef.current = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'x' : 'y';
      }

      const idx = sceneIndexRef.current;

      if (touchAxisRef.current === 'x') {
        if (touchHorizScrollRef.current) return;
        touchDraggingRef.current = true;
        touchDeltaYRef.current = dx;
        return;
      }

      const sc = touchScrollableRef.current;
      if (sc) {
        const atTop = sc.scrollTop <= 2;
        const atBottom = sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2;
        if ((dy < 0 && !atBottom) || (dy > 0 && !atTop)) return;
      }

      touchDraggingRef.current = true;
      touchDeltaYRef.current = dy;

      const atEdge = (idx === 0 && dy > 0) || (idx === totalScenes - 1 && dy < 0);
      const damped = Math.max(-52, Math.min(52, atEdge ? dy * 0.16 : dy * 0.34));
      if (activeLayerRef.current && activeTxKind === 'idle') {
        activeLayerRef.current.style.transition = 'none';
        activeLayerRef.current.style.transform = `translate3d(0, ${damped.toFixed(1)}px, 0)`;
      }
    },
    [interactionLocked, totalScenes, activeTxKind]
  );

  const handleTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      if (interactionLocked || touchStartYRef.current === null) return;
      const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
      const endX = e.changedTouches[0]?.clientX ?? (touchStartXRef.current ?? 0);
      const dy = endY - touchStartYRef.current;
      const dx = endX - (touchStartXRef.current ?? endX);
      const axis = touchAxisRef.current;
      const sc = touchScrollableRef.current;
      const hsc = touchHorizScrollRef.current;
      if (Math.abs(dx) > 12 || Math.abs(dy) > 12) {
        lastSwipeAtRef.current = performance.now();
      }

      touchStartYRef.current = null;
      touchStartXRef.current = null;
      touchAxisRef.current = null;
      touchDeltaYRef.current = 0;
      touchDraggingRef.current = false;
      touchScrollableRef.current = null;
      touchHorizScrollRef.current = null;

      if (activeLayerRef.current) {
        activeLayerRef.current.style.transition = '';
        activeLayerRef.current.style.transform = '';
      }

      if (axis === 'x' && !hsc) {
        if (dx < -44 && sceneIndexRef.current < totalScenes - 1) {
          goNext();
          return;
        }
        if (dx > 44 && sceneIndexRef.current > 0) {
          goPrev();
        }
        return;
      }

      const canSwitch =
        !sc || (dy < 0 ? sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2 : sc.scrollTop <= 2);
      if (canSwitch && dy < -44 && sceneIndexRef.current < totalScenes - 1) {
        goNext();
        return;
      }
      if (canSwitch && dy > 44 && sceneIndexRef.current > 0) {
        goPrev();
      }
    },
    [interactionLocked, totalScenes, goNext, goPrev]
  );

  const handleCycleTxMode = useCallback(() => {
    setTxMode((prev) => {
      const idx = STAGE_TX_MODES.findIndex((m) => m.id === prev);
      const next = STAGE_TX_MODES[(idx + 1) % STAGE_TX_MODES.length];
      showToast(next.toast);
      return next.id;
    });
  }, [showToast]);

  const currentTrack: SceneTrackMeta = SCENE_SOUNDTRACKS.theme;

  const handleStartScreening = useCallback(() => {
    const started = cinemaAudio.start();
    setSoundOn(started);
    setAutoPlay(false);
    // Sample mode enters Act 2 directly (import animation already played on gateway/persona pick); real bills show darkroom ritual!
    if (isSample) {
      triggerSceneTransition(1, true);
      return;
    }
    setDevelopingMode('real');
    setDevelopingAutoAdvance(false);
    setDevelopingTargetScene(1);
    setDevelopingLedgerLabel(sourceLabel);
    setDevelopingOpen(true);
    void runAiMemoryCuration(effectiveRecords, privacyMode === 'ai-summary' && allowCloudCurator);
  }, [isSample, sourceLabel, triggerSceneTransition, effectiveRecords, privacyMode, allowCloudCurator, runAiMemoryCuration]);

  const handleFinishDeveloping = useCallback(() => {
    setDevelopingOpen(false);
    setAutoPlay(false);
    if (developingTargetScene === 1) {
      triggerSceneTransition(1, true);
    } else {
      goToScene(0);
    }
  }, [developingTargetScene, triggerSceneTransition, goToScene]);

  const handleToggleCloudCurator = useCallback(
    (allow: boolean) => {
      setAllowCloudCurator(allow);
      if (allow && privacyMode === 'local-only') {
        setPrivacyMode('ai-summary');
      }
      void runAiMemoryCuration(effectiveRecords, allow);
      showToast(
        allow
          ? '已主动开启云端 AI 脱敏审片（同步切至脱敏 AI 模式，仅发商户名）'
          : '已切换为纯本地规则审片（零网络外发）'
      );
    },
    [effectiveRecords, privacyMode, runAiMemoryCuration, showToast]
  );

  const handleToggleRestoreMerchant = useCallback(
    (merchant: string) => {
      setRestoredMerchants((prev) => {
        const nextVal = !prev[merchant];
        showToast(
          nextVal
            ? `已将「${merchant}」放回回忆杀候选`
            : `已将「${merchant}」再次移出回忆杀`
        );
        return { ...prev, [merchant]: nextVal };
      });
    },
    [showToast]
  );

  const handleRerunCloudCurator = useCallback(() => {
    setPrivacyMode('ai-summary');
    setAllowCloudCurator(true);
    void runAiMemoryCuration(effectiveRecords, true).then(() => {
      showToast('云端 AI 主编已重新审片完成');
    });
  }, [effectiveRecords, runAiMemoryCuration, showToast]);

  const handleToggleSound = useCallback(() => {
    const on = cinemaAudio.toggle();
    setSoundOn(on);
    if (on) {
      const tr = cinemaAudio.getCurrentTrack();
      showToast(`♪ 已开启配乐：${tr.titleCn}（全程一首纯音乐）`);
    } else {
      showToast('已静音');
    }
  }, [showToast]);

  const handleToggleAutoPlay = useCallback(() => {
    if (sceneIndex >= totalScenes - 2) {
      setAutoPlay(false);
      showToast(
        sceneIndex === 8
          ? '省心工作台已锁定防误切，整理完请点下方按钮进入终幕'
          : '已在终幕典藏海报，可保存海报或点下方重播'
      );
      return;
    }
    setAutoPlay((prev) => {
      const next = !prev;
      if (next && sceneIndex === 1) {
        const idx = schedule.seasonReel.indexOf(activeSeason);
        if (idx >= 0) handleSeekSubStep(idx);
      }
      showToast(next ? '已开启自动连续放映' : '已暂停自动切镜');
      return next;
    });
  }, [
    sceneIndex,
    totalScenes,
    schedule.seasonReel,
    activeSeason,
    handleSeekSubStep,
    showToast,
  ]);

  // Tap-anywhere Stories navigation on Story Acts 1..7 (ignores buttons, inputs, cards, swipes & selections)
  const handleStageTap = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      if (interactionLocked || touchDraggingRef.current) return;
      if (performance.now() - lastSwipeAtRef.current < 320) return;
      if (sceneIndex < 1 || sceneIndex > 7) return;
      const sel = window.getSelection?.();
      if (sel && sel.toString().trim().length > 0) return;

      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          'button, a, input, textarea, select, label, summary, details, [role="button"], [role="tab"], [role="radio"], [data-no-stage-tap="true"]'
        )
      ) {
        return;
      }

      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0) return;
      const relX = (e.clientX - rect.left) / rect.width;
      if (relX < 0.28) {
        goPrev();
      } else {
        goNext();
      }
    },
    [interactionLocked, sceneIndex, goPrev, goNext]
  );

  const handleTogglePlaybackRate = useCallback(() => {
    setPlaybackRate((prev) => {
      const next = prev === 1 ? 1.4 : 1;
      showToast(next === 1.4 ? '已切换至 1.4× 轻快放映' : '已恢复 1× 电影节奏');
      return next;
    });
  }, [showToast]);

  const handleOpenDrawer = useCallback((tab: 'glimmer' | 'import' | 'privacy' = 'import') => {
    setAutoPlay(false);
    setDrawerTab(tab);
    setDrawerOpen(true);
  }, []);

  const handleOpenBillExplorer = useCallback((filter?: BillExplorerFilter) => {
    setAutoPlay(false);
    setBillExplorerFilter(filter ?? null);
    setBillExplorerOpen(true);
  }, []);

  const handleDownloadCleanCsv = useCallback(
    (filteredRecords?: BillRecord[]) => {
      const target = filteredRecords && filteredRecords.length > 0 ? filteredRecords : effectiveRecords;
      const yearStr = analysis.dateEnd.slice(0, 4) || '2026';
      const suffix = filteredRecords && filteredRecords.length < effectiveRecords.length ? '-筛选明细' : '-合并清洗账单';
      triggerCleanCsvDownload(target, `微光慢账-${yearStr}${suffix}.csv`);
      showToast(`已导出 ${target.length} 笔标准清洗账单 .csv（Excel / WPS 直开零乱码）`);
    },
    [effectiveRecords, analysis.dateEnd, showToast]
  );

  // Unified Cloud AI Director Brief (generates openingHook, 7 scene notes, optimizeDiagnosis, filmTitle, whisper & 3 proactive questions in 1 fast call!)
  const analysisRef = useRef(analysis);
  analysisRef.current = analysis;
  const effectiveRecordsRef = useRef(effectiveRecords);
  effectiveRecordsRef.current = effectiveRecords;
  const markedSubsRef = useRef(markedSubs);
  markedSubsRef.current = markedSubs;
  const directorCacheRef = useRef<Map<string, AiDirectorBrief>>(new Map());
  const whisperFingerprint = `${isSample ? samplePersona : 'real'}:${analysis.totalRecords}:${Math.round(analysis.practical.totalSpend)}:${analysis.dateStart}:${analysis.dateEnd}`;

  const localDirectorBrief = useMemo(
    () => buildLocalDirectorBrief(analysis, effectiveRecords, samplePersona),
    [analysis, effectiveRecords, samplePersona]
  );
  const activeDirectorBrief = cloudDirectorBrief || localDirectorBrief;

  useEffect(() => {
    const cached = directorCacheRef.current.get(whisperFingerprint);
    if (cached && privacyMode === 'ai-summary') {
      setCloudDirectorBrief(cached);
      setAiWhisper(cached.whisper);
      setAiCareNote(cached.careNote);
      setDirectorLoading(false);
      setAiLoading(false);
      return;
    }
    setCloudDirectorBrief(null);
    if (privacyMode !== 'ai-summary' || !aiAvailable) {
      setDirectorLoading(false);
      return;
    }
    const controller = new AbortController();
    let cancelled = false;
    setDirectorLoading(true);
    setAiLoading(true);
    requestAiDirectorBrief(
      analysisRef.current,
      effectiveRecordsRef.current,
      markedSubsRef.current,
      'ai-summary',
      samplePersona,
      controller.signal
    )
      .then((brief) => {
        if (!cancelled) {
          if (brief.source === 'cloud') {
            directorCacheRef.current.set(whisperFingerprint, brief);
            setCloudDirectorBrief(brief);
            setAiWhisper(brief.whisper);
            setAiCareNote(brief.careNote);
          }
        }
      })
      .finally(() => {
        if (!cancelled) {
          setDirectorLoading(false);
          setAiLoading(false);
        }
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [whisperFingerprint, privacyMode, aiAvailable, samplePersona]);

  // Scene 1 gentle in-page four-season auto-cruise (3.8s per season, never forces jump to Scene 2)
  useEffect(() => {
    if (sceneIndex !== 1) {
      setSeasonCruisePaused(false);
      return;
    }
    if (autoPlay || seasonCruisePaused || hoverPaused || interactionLocked) return;
    const reel = schedule.seasonReel;
    if (reel.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveSeason((prev) => {
        const idx = reel.indexOf(prev);
        return reel[(idx + 1) % reel.length] ?? reel[0];
      });
    }, 2400);
    return () => window.clearInterval(timer);
  }, [sceneIndex, autoPlay, seasonCruisePaused, hoverPaused, interactionLocked, schedule.seasonReel]);

  const refreshAiRefinement = useCallback(async () => {
    if (privacyMode !== 'ai-summary') return;
    setAiLoading(true);
    try {
      const res = await requestGentleRefinement(analysis, privacyMode);
      setAiWhisper(res.whisper);
      if (res.careNote) setAiCareNote(res.careNote);
      showToast('已用脱敏摘要轻声写好新的年度寄语');
    } finally {
      setAiLoading(false);
    }
  }, [analysis, privacyMode, showToast]);

  const handleSaveQuietNote = useCallback(
    (date: string, text: string) => {
      setCustomQuietNotes((prev) => {
        const next = { ...prev };
        if (text) next[date] = text;
        else delete next[date];
        return next;
      });
      showToast(text ? '已记下那天真实的小事，并同步至终幕海报' : '已恢复为温柔留白');
    },
    [showToast]
  );

  const handleToggleManualFirst = useCallback(
    (recordId: string) => {
      const cur = effectiveRecords.find((r) => r.id === recordId)?.manualFirst;
      setRecordOverrides((prev) => ({
        ...prev,
        [recordId]: { ...prev[recordId], manualFirst: !cur },
      }));
      showToast('已更新「第一次」初遇电影清单');
    },
    [effectiveRecords, showToast]
  );

  const handleSaveRecordNote = useCallback(
    (recordId: string, note: string) => {
      setRecordOverrides((prev) => ({
        ...prev,
        [recordId]: { ...prev[recordId], userNote: note || undefined },
      }));
      showToast('已把这句话写进初遇手记');
    },
    [showToast]
  );

  const handleAddGlimmer = useCallback(
    (tag: string, text: string, date: string) => {
      const season = getSeasonFromDate(date);
      const now = new Date();
      const time = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      setGlimmers((prev) => [
        {
          id: `glimmer-${Date.now()}`,
          date,
          time,
          tag,
          text,
          season,
        },
        ...prev,
      ]);
      setActiveSeason(season);
      showToast(`已将「${tag}」以 ¥0.00 收进电影与终幕海报`);
    },
    [showToast]
  );

  const handleQuickAddSentence = useCallback(
    (sentence: string) => {
      const parsed = parseNaturalQuickInput(sentence);
      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`;
      const time = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;

      const entryId = `quick-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      if (parsed.kind === 'spend') {
        const merchant = parsed.merchant || '随手小记';
        const newRec: BillRecord = {
          id: entryId,
          date: today,
          time,
          merchant,
          merchantNormalized: normalizeMerchant(merchant),
          item: parsed.text,
          category: '一句话随手记',
          amount: parsed.amount,
          source: 'manual',
        };
        setManualRecords((prev) => [...prev, newRec]);
        setDailyEntries((prev) => [
          {
            id: entryId,
            createdAt: time,
            date: today,
            kind: 'spend',
            label: merchant,
            amount: parsed.amount,
            rawText: parsed.text,
          },
          ...prev,
        ]);
        showToast(`已记账并扣减本周额度：${merchant} · ¥${parsed.amount.toFixed(0)}`);
      } else {
        handleAddGlimmer(parsed.tag, parsed.text, today);
        setDailyEntries((prev) => [
          {
            id: entryId,
            createdAt: time,
            date: today,
            kind: 'glimmer',
            label: parsed.tag,
            amount: 0,
            rawText: parsed.text,
          },
          ...prev,
        ]);
      }
    },
    [handleAddGlimmer, showToast]
  );

  const handleRemoveDailyEntry = useCallback(
    (id: string) => {
      setDailyEntries((prev) => prev.filter((e) => e.id !== id));
      setManualRecords((prev) => prev.filter((r) => r.id !== id));
      showToast('已撤回这笔随手记，本周预算余额已恢复');
    },
    [showToast]
  );

  const handleChangeWeeklyCap = useCallback(
    (nextCap: number) => {
      const clamped = Math.max(80, Math.min(5000, Math.round(nextCap)));
      setCustomWeeklyCap(clamped);
      showToast(`已更新本周自由预算上限：¥${clamped}/周`);
    },
    [showToast]
  );

  const handleOpenDailyDesk = useCallback(() => {
    setAutoPlay(false);
    setDailyDeskOpen(true);
  }, []);

  const handleOpenPayloadPreview = useCallback(() => {
    setAutoPlay(false);
    setPayloadPreviewOpen(true);
  }, []);

  const handleOpenUnsubscribeGuide = useCallback((sub: RecurringSubscription) => {
    setAutoPlay(false);
    setActiveUnsubSub(sub);
  }, []);

  const handleImportBatch = useCallback(
    (batches: Array<{ source: 'wechat' | 'alipay' | 'manual'; records: BillRecord[] }>) => {
      let nextWechat = wechatRecords;
      let nextAlipay = alipayRecords;
      let nextManual = manualRecords;

      for (const b of batches) {
        if (b.source === 'wechat') nextWechat = mergeBillSources([nextWechat, b.records]).records;
        else if (b.source === 'alipay') nextAlipay = mergeBillSources([nextAlipay, b.records]).records;
        else nextManual = [...nextManual, ...b.records];
      }

      setWechatRecords(nextWechat);
      setAlipayRecords(nextAlipay);
      setManualRecords(nextManual);
      setAiWhisper(null);
      setAiCareNote(undefined);
      setCloudCurationReport(null);
      setRestoredMerchants({});

      const { records: merged, dedupedCount } = mergeBillSources([
        nextWechat,
        nextAlipay,
        nextManual,
      ]);

      const dualNow = nextWechat.length > 0 && nextAlipay.length > 0;
      setActiveSeason('spring');
      void runAiMemoryCuration(merged, privacyMode === 'ai-summary' && allowCloudCurator);

      // Keep IntakeDrawer open so the user can import BOTH WeChat and Alipay bills before launching screening!
      if (dualNow) {
        showToast(
          `已合并微信 + 支付宝共 ${merged.length} 笔（去重 ${dedupedCount} 笔），点击下方即可开始放映`
        );
      } else {
        const otherHint = nextWechat.length > 0 ? '可继续补导支付宝 .csv 合并' : '可继续补导微信 .xlsx 合并';
        showToast(`已载入 ${merged.length} 笔真实记录（${otherHint}，或直接开始放映）`);
      }
    },
    [
      wechatRecords,
      alipayRecords,
      manualRecords,
      privacyMode,
      allowCloudCurator,
      runAiMemoryCuration,
      showToast,
    ]
  );

  const handleClearSource = useCallback(
    (source: 'wechat' | 'alipay') => {
      if (source === 'wechat') setWechatRecords([]);
      else setAlipayRecords([]);
      setAiWhisper(null);
      setAiCareNote(undefined);
      setCloudCurationReport(null);
      setRestoredMerchants({});
      showToast(`已移除${source === 'wechat' ? '微信' : '支付宝'}账单数据`);
    },
    [showToast]
  );

  const handleResetSample = useCallback(() => {
    setWechatRecords([]);
    setAlipayRecords([]);
    setManualRecords([]);
    setRecordOverrides({});
    setAiWhisper(null);
    setAiCareNote(undefined);
    setCloudCurationReport(null);
    setRestoredMerchants({});
    setActiveSeason('spring');
    goToScene(0);
    showToast('已切回 2026 示例生活电影');
  }, [goToScene, showToast]);

  const handleClearLocalData = useCallback(() => {
    setWechatRecords([]);
    setAlipayRecords([]);
    setManualRecords([]);
    setRecordOverrides({});
    setGlimmers([]);
    setCustomQuietNotes({});
    setMarkedSubs({});
    setResolvedSubs({});
    setResolvedDuplicates({});
    setCustomFilmTitle(null);
    setAiWhisper(null);
    setAiCareNote(undefined);
    setCloudCurationReport(null);
    setRestoredMerchants({});
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    goToScene(0);
    showToast('已清空本页所有微光、备忘与账单痕迹');
  }, [goToScene, showToast]);

  const handleSelectPersona = useCallback(
    (persona: SamplePersonaId, showDeveloping = false) => {
      setWechatRecords([]);
      setAlipayRecords([]);
      setManualRecords([]);
      setRecordOverrides({});
      setSamplePersona(persona);
      setCustomFilmTitle(null);
      setAiWhisper(null);
      setAiCareNote(undefined);
      setCloudCurationReport(null);
      setRestoredMerchants({});
      setActiveSeason('spring');
      const meta = SAMPLE_PERSONAS.find((p) => p.id === persona);
      setGatewayOpen(false);
      goToScene(0);
      if (showDeveloping) {
        setDevelopingMode('sample');
        setDevelopingAutoAdvance(true);
        setDevelopingTargetScene(0);
        setDevelopingLedgerLabel(meta ? `${meta.label} · ${meta.city}` : persona);
        setDevelopingOpen(true);
      }
      showToast(`已切换生活原型：${meta?.label || persona}`);
    },
    [goToScene, showToast]
  );

  const handleGatewaySelectPersona = useCallback(
    (persona: SamplePersonaId) => {
      handleSelectPersona(persona, true);
    },
    [handleSelectPersona]
  );

  const handleOpenEntryGateway = useCallback(() => {
    setAutoPlay(false);
    setGatewayOpen(true);
  }, []);

  const handleGatewayChooseOwnImport = useCallback(() => {
    setGatewayOpen(false);
    setDrawerTab('import');
    setDrawerOpen(true);
  }, []);

  const handleDeepDiveScene = useCallback(
    (idx: number) => {
      setAutoPlay(false);
      const prompt = buildSceneDeepDivePrompt(idx, analysisRef.current);
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setAgentMobileOpen(true);
      } else {
        setAgentDesktopOpen(true);
      }
      setPendingAgentPrompt({ id: Date.now(), text: prompt });
    },
    []
  );

  const handleConsumePendingPrompt = useCallback(() => {
    setPendingAgentPrompt(null);
  }, []);

  const handleToggleMarkSub = useCallback((subId: string) => {
    setMarkedSubs((prev) => ({ ...prev, [subId]: !prev[subId] }));
  }, []);

  const handleToggleResolvedSub = useCallback(
    (subId: string, subName?: string) => {
      setResolvedSubs((prev) => {
        const nextVal = !prev[subId];
        showToast(
          nextVal
            ? `已回填「${subName || '该续费'}」为已退订，止损进度已更新`
            : `已将「${subName || '该续费'}」恢复为待处理`
        );
        return { ...prev, [subId]: nextVal };
      });
    },
    [showToast]
  );

  const handleToggleResolvedDup = useCallback(
    (dupId: string, merchant?: string) => {
      setResolvedDuplicates((prev) => {
        const nextVal = !prev[dupId];
        showToast(
          nextVal
            ? `已标记「${merchant || '该笔重复扣款'}」核对/追回完成`
            : `已恢复「${merchant || '该笔重复扣款'}」为待核对`
        );
        return { ...prev, [dupId]: nextVal };
      });
    },
    [showToast]
  );

  const handleBatchMarkSubs = useCallback((subIds: string[]) => {
    setMarkedSubs((prev) => {
      const next = { ...prev };
      subIds.forEach((id) => {
        next[id] = true;
      });
      return next;
    });
  }, []);

  const handleDownloadSubsIcs = useCallback(() => {
    if (analysis.subscriptions.length === 0) {
      showToast('当前账单没有检测到需要提醒的自动续费');
      return;
    }
    const yearStr = analysis.dateEnd.slice(0, 4) || '2026';
    const ics = buildSubscriptionIcsContent(analysis.subscriptions, markedSubs, yearStr);
    triggerIcsDownload(ics, `微光智能体-${yearStr}自动续费护航提醒.ics`);
    showToast('已生成 .ics 提醒日历（扣款前 2 天早 9 点响铃），手机直接导入即可');
  }, [analysis.subscriptions, analysis.dateEnd, markedSubs, showToast]);

  const handleDownloadMarkdown = useCallback(() => {
    triggerMarkdownReportDownload(analysis, markedSubs);
    showToast('已导出《年度生活财务复盘.md》，可导入备忘录或 Notion');
  }, [analysis, markedSubs, showToast]);

  const handleOpenMobileAgent = useCallback(() => {
    setAutoPlay(false);
    setAgentMobileOpen(true);
  }, []);

  const handleChangePrivacyMode = useCallback(
    (mode: PrivacyMode) => {
      setPrivacyMode(mode);
      if (mode === 'local-only') {
        setAllowCloudCurator(false);
        setCloudCurationReport(null);
        setAiWhisper(null);
        setAiCareNote(undefined);
        showToast('已切换为纯本地离线模式（0 联网，已关闭云端 AI 分析）');
      } else {
        setAllowCloudCurator(true);
        showToast('已开启正则脱敏 AI 深度分析（自动挡住银行卡/手机号/单号）');
        setAiLoading(true);
        requestGentleRefinement(analysis, 'ai-summary')
          .then((res) => {
            setAiWhisper(res.whisper);
            if (res.careNote) setAiCareNote(res.careNote);
          })
          .finally(() => setAiLoading(false));
      }
    },
    [analysis, showToast]
  );

  const handleSelectFilmTitle = useCallback(
    (t: string) => {
      setCustomFilmTitle(t);
      showToast(`已锁定年度片名：${t}`);
    },
    [showToast]
  );

  const handleOpenImportDrawer = useCallback(() => {
    handleOpenDrawer('import');
  }, [handleOpenDrawer]);

  const handleOpenLedgerSheet = useCallback(() => {
    setAutoPlay(false);
    setLedgerSheetOpen(true);
  }, []);

  const handleOpenCuratorModal = useCallback(() => {
    setCuratorModalOpen(true);
  }, []);

  const handleDownloadAllCleanCsv = useCallback(() => {
    handleDownloadCleanCsv();
  }, [handleDownloadCleanCsv]);

  const handleOpenBillExplorerDefault = useCallback(() => {
    handleOpenBillExplorer();
  }, [handleOpenBillExplorer]);

  const handleToggleDesktopAgent = useCallback(() => {
    setAgentDesktopOpen((v) => !v);
  }, []);

  const handleCloseMobileAgent = useCallback(() => {
    setAgentMobileOpen(false);
  }, []);

  const agentMutations: AgentMutationCallbacks = useMemo(
    () => ({
      onBatchMarkSubs: handleBatchMarkSubs,
      onSaveQuietNote: handleSaveQuietNote,
      onQuickAddSentence: handleQuickAddSentence,
      onSetWeeklyBudgetCap: handleChangeWeeklyCap,
      onSelectFilmTitle: handleSelectFilmTitle,
      onSetPosterFinish: setPosterFinish,
      onRevealFinale: () => setFinaleRevealed(true),
      onJumpScene: goToScene,
      onOpenBillExplorer: handleOpenBillExplorer,
      onDownloadCleanCsv: handleDownloadCleanCsv,
      onDownloadSubsIcs: handleDownloadSubsIcs,
    }),
    [
      handleBatchMarkSubs,
      handleSaveQuietNote,
      handleQuickAddSentence,
      handleChangeWeeklyCap,
      handleSelectFilmTitle,
      goToScene,
      handleOpenBillExplorer,
      handleDownloadCleanCsv,
      handleDownloadSubsIcs,
    ]
  );

  const effectiveWeeklyCap = customWeeklyCap ?? analysis.practical.budgetPlan.suggestedWeeklyCap;
  const weeklySpentTotal = useMemo(
    () => dailyEntries.filter((e) => e.kind === 'spend').reduce((s, e) => s + e.amount, 0),
    [dailyEntries]
  );

  const effectiveWhisper = aiWhisper || activeDirectorBrief.whisper || analysis.defaultWhisper;
  const effectiveCareNote = aiCareNote || activeDirectorBrief.careNote;
  const effectiveFilmTitle =
    customFilmTitle && customFilmTitle.trim().length >= 2
      ? customFilmTitle.trim()
      : activeDirectorBrief.filmTitle || analysis.annualFilm.filmTitle;
  const workbenchSavedAmount = useMemo(
    () =>
      analysis.subscriptions.reduce(
        (sum, sub) =>
          markedSubs[sub.id] || resolvedSubs[sub.id] ? sum + sub.annualEstimate : sum,
        0
      ),
    [analysis.subscriptions, markedSubs, resolvedSubs]
  );

  const currentSceneSpec = schedule.scenes[sceneIndex];
  const rawSubDurationMs =
    currentSceneSpec?.subDurations[autoSubIndex] ?? currentSceneSpec?.subDurations[0] ?? 2600;
  const currentSubDurationMs = Math.round(rawSubDurationMs / playbackRate);
  const ambientBg = CINEMA_SCENES[sceneIndex]?.ambientBg;

  const renderSceneSlot = (idx: number, isActiveSlot: boolean) => {
    const slotSeason = idx === 1 ? activeSeason : 'spring';
    const slotJourney = idx === 4 ? activeJourneyChapter : 'wander';
    return (
      <CinemaScenes
        sceneIndex={idx}
        isActive={isActiveSlot}
        jumpFade={false}
        particleTheme={getParticleTheme(idx, slotSeason, slotJourney)}
        analysis={analysis}
        samplePersona={samplePersona}
        onSelectPersona={handleSelectPersona}
        activeSeason={slotSeason}
        activeCareChapter={idx === 2 ? activeCareChapter : 'favorite'}
        onSelectCareChapter={handleSelectCareChapter}
        activeJourneyChapter={slotJourney}
        onSelectJourneyChapter={handleSelectJourneyChapter}
        activeCareTab={idx === 8 ? activeCareTab : 'subs'}
        activeFilmTitle={effectiveFilmTitle}
        autoPlay={isActiveSlot && autoPlay}
        autoSubIndex={isActiveSlot ? autoSubIndex : 0}
        currentSubDurationMs={isActiveSlot ? currentSubDurationMs : 2400}
        interludeActive={false}
        whisper={effectiveWhisper}
        aiCareNote={effectiveCareNote}
        aiLoading={aiLoading}
        privacyMode={privacyMode}
        aiAvailable={aiAvailable}
        markedSubs={markedSubs}
        resolvedSubs={resolvedSubs}
        resolvedDuplicates={resolvedDuplicates}
        posterFinish={posterFinish}
        finaleRevealed={finaleRevealed}
        curationReport={activeCurationReport}
        excludedCount={excludedMerchantSet.size}
        chosenMoodLine={chosenMoodLine}
        resumeSceneIndex={idx === 0 ? resumeSceneIndex : null}
        directorBrief={activeDirectorBrief}
        directorLoading={directorLoading}
        weeklyBudgetCap={effectiveWeeklyCap}
        weeklySpentTotal={weeklySpentTotal}
        onOpenDailyDesk={handleOpenDailyDesk}
        onOpenPayloadPreview={handleOpenPayloadPreview}
        onOpenEntryGateway={handleOpenEntryGateway}
        onDeepDiveScene={handleDeepDiveScene}
        onOpenCuratorModal={handleOpenCuratorModal}
        onOpenMobileAgent={handleOpenMobileAgent}
        onToggleMarkSub={handleToggleMarkSub}
        onToggleResolvedSub={handleToggleResolvedSub}
        onToggleResolvedDup={handleToggleResolvedDup}
        onOpenUnsubscribeGuide={handleOpenUnsubscribeGuide}
        onDownloadSubsIcs={handleDownloadSubsIcs}
        onDownloadMarkdown={handleDownloadMarkdown}
        onDownloadCleanCsv={handleDownloadAllCleanCsv}
        onOpenBillExplorer={handleOpenBillExplorer}
        onSetPosterFinish={setPosterFinish}
        onRevealFinale={setFinaleRevealed}
        onSelectSeason={handleSelectSeason}
        onSelectCareTab={handleSelectCareTab}
        onSelectFilmTitle={handleSelectFilmTitle}
        onSeekSubStep={handleSeekSubStep}
        onHoverPauseChange={setHoverPaused}
        onStartScreening={handleStartScreening}
        onGoToScene={goToScene}
        onOpenImportDrawer={handleOpenImportDrawer}
        onOpenLedgerSheet={handleOpenLedgerSheet}
        onSaveQuietNote={handleSaveQuietNote}
        onSaveRecordNote={handleSaveRecordNote}
        onQuickAddSentence={handleQuickAddSentence}
        onRefreshAiWhisper={refreshAiRefinement}
        onNotify={showToast}
        onEditingChange={setIsEditingText}
      />
    );
  };

  return (
    <div
      ref={rootRef}
      className="relative flex h-dvh w-full items-center justify-center overflow-hidden bg-[#171310] select-none"
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      {/* Desktop Full-Bleed Ambient Atmosphere Halo adapting smoothly to each chapter's color world */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 hidden transition-colors duration-700 sm:block"
        style={{ background: ambientBg }}
      />

      {/* Cohesive Centered Desktop Studio Duo: [9:16 Report] + [Life Agent Copilot] */}
      <div className="relative z-10 flex h-full w-full items-center justify-center gap-5 sm:px-6">
        {/* Classic Big-Tech 9:16 Annual Report Stage Frame */}
        <div
          data-testid="annual-report-stage"
          className="relative h-dvh w-full overflow-hidden bg-transparent sm:h-[min(856px,93dvh)] sm:w-[min(452px,92vw)] sm:shrink-0 sm:rounded-[32px] sm:border sm:border-[#E6BC72]/20 sm:shadow-[0_36px_96px_-18px_rgba(0,0,0,0.78)]"
        >
          <CinemaChrome
            sceneIndex={sceneIndex}
            activeCareChapter={activeCareChapter}
            forceDarkChrome={sceneIndex === 9 && finaleRevealed && posterFinish === 'midnight'}
            barWeights={barWeights}
            autoPlay={autoPlay}
            playbackRate={playbackRate}
            activeBarRef={activeBarRef}
            soundOn={soundOn}
            currentTrack={currentTrack}
            trackBannerVisible={false}
            isSample={isSample}
            sourceLabel={sourceLabel}
            privacyMode={privacyMode}
            txMode={txMode}
            nextTxHint={
              sceneIndex < totalScenes - 1
                ? STAGE_TX_META[resolveStageTxKind(sceneIndex, sceneIndex + 1, txMode)].shortHint
                : undefined
            }
            workbenchSavedAmount={workbenchSavedAmount}
            onSelectScene={goToScene}
            onPrev={goPrev}
            onNext={goNext}
            onCycleTxMode={handleCycleTxMode}
            onToggleSound={handleToggleSound}
            onToggleAutoPlay={handleToggleAutoPlay}
            onTogglePlaybackRate={handleTogglePlaybackRate}
            onOpenDrawer={handleOpenDrawer}
            onOpenBillExplorer={handleOpenBillExplorerDefault}
            onOpenMobileAgent={handleOpenMobileAgent}
          />

          {/* Mature Open-Source Motion 14 AnimatePresence 10-Act Stage Deck (Tap right 72% to advance on Story Acts 1..7) */}
          <main
            data-testid="cinema-multi-stage"
            data-tx-kind={activeTxKind}
            data-tx-mode={txMode}
            onClick={handleStageTap}
            className={`report-stage-clip relative h-full w-full overflow-hidden ${
              sceneIndex >= 1 && sceneIndex <= 7 ? 'cursor-pointer' : ''
            }`}
          >
            <div
              ref={activeLayerRef}
              className="relative h-full w-full transition-transform duration-200 ease-out"
            >
              <AnimatePresence initial={false} custom={txSpec}>
                <motion.div
                  key={`scene-motion-${sceneIndex}`}
                  data-scene-slot={sceneIndex}
                  data-active="true"
                  custom={txSpec}
                  variants={STAGE_SCENE_VARIANTS}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="stage-motion-enter absolute inset-0 will-change-transform"
                  onAnimationComplete={(def) => {
                    if (def === 'animate' && stageTxGenRef.current === txSpec.gen) {
                      setActiveTxKind('idle');
                    }
                  }}
                >
                  {renderSceneSlot(sceneIndex, true)}
                </motion.div>
              </AnimatePresence>
            </div>
          </main>

          <CinemaInterlude
            targetSceneIndex={interludeTarget}
            phase={interludePhase}
            stayedRooted={analysis.cityFootprint.stayedRooted}
            onSkip={skipInterlude}
          />

          <ReportDevelopingOverlay
            open={developingOpen}
            mode={developingMode}
            ledgerLabel={developingLedgerLabel}
            analysis={analysis}
            curating={curatingAi}
            curationReport={activeCurationReport}
            directorBrief={activeDirectorBrief}
            directorLoading={directorLoading}
            autoAdvance={developingAutoAdvance}
            allowCloudCurator={allowCloudCurator}
            chosenMoodLine={chosenMoodLine}
            onToggleCloudCurator={handleToggleCloudCurator}
            onSelectMoodLine={setChosenMoodLine}
            onFinish={handleFinishDeveloping}
            onOpenCuratorModal={handleOpenCuratorModal}
          />
        </div>

        {/* Privacy-Preserving Multi-Tool Bi-Directional Life Agent Copilot */}
        <AgentCopilotPanel
          sceneIndex={sceneIndex}
          analysis={analysis}
          records={effectiveRecords}
          markedSubs={markedSubs}
          resolvedSubs={resolvedSubs}
          resolvedDuplicates={resolvedDuplicates}
          privacyMode={privacyMode}
          aiAvailable={aiAvailable}
          isSample={isSample}
          samplePersona={samplePersona}
          desktopOpen={agentDesktopOpen}
          mobileOpen={agentMobileOpen}
          directorBrief={activeDirectorBrief}
          directorLoading={directorLoading}
          weeklyBudgetCap={effectiveWeeklyCap}
          weeklySpentTotal={weeklySpentTotal}
          onOpenDailyDesk={handleOpenDailyDesk}
          onOpenPayloadPreview={handleOpenPayloadPreview}
          ledgerResetKey={whisperFingerprint}
          pendingPrompt={pendingAgentPrompt}
          onConsumePendingPrompt={handleConsumePendingPrompt}
          mutations={agentMutations}
          onToggleDesktop={handleToggleDesktopAgent}
          onCloseMobile={handleCloseMobileAgent}
          onSelectPersona={handleSelectPersona}
          onToggleMarkSub={handleToggleMarkSub}
          onToggleResolvedSub={handleToggleResolvedSub}
          onToggleResolvedDup={handleToggleResolvedDup}
          onOpenUnsubscribeGuide={handleOpenUnsubscribeGuide}
          onDownloadSubsIcs={handleDownloadSubsIcs}
          onDownloadMarkdown={handleDownloadMarkdown}
          onDownloadCleanCsv={handleDownloadAllCleanCsv}
          onOpenBillExplorer={handleOpenBillExplorer}
          onOpenImport={handleOpenImportDrawer}
          onNotify={showToast}
          onEditingChange={setIsEditingText}
        />
      </div>

      {/* Whisper-Quiet Ethereal External Desktop Chapter Rail (floats softly in far-right ambience) */}
      <aside
        aria-label="桌面端章节快速导航"
        className={`fixed top-1/2 right-7 z-20 -translate-y-1/2 flex-col items-end gap-2.5 opacity-80 transition-opacity duration-300 hover:opacity-100 ${
          agentDesktopOpen ? 'hidden xl:flex' : 'hidden lg:flex'
        }`}
      >
        {CINEMA_SCENES.map((sc, idx) => {
          const active = idx === sceneIndex;
          return (
            <button
              key={sc.id}
              type="button"
              onClick={() => goToScene(idx)}
              className="group flex items-center gap-2.5 py-0.5 text-right"
              aria-label={`跳至第 ${idx + 1} 幕：${sc.shortLabel}`}
            >
              <span
                className={`text-[11px] tracking-[0.12em] tabular-nums transition-opacity duration-300 ${
                  active
                    ? 'font-medium text-[#FCE8BA] opacity-100'
                    : 'text-[#E4D8C6]/60 opacity-50 group-hover:opacity-95'
                }`}
              >
                {String(idx + 1).padStart(2, '0')} {sc.shortLabel}
              </span>
              <span
                className={`block rounded-full transition-transform duration-300 ${
                  active
                    ? 'h-2.5 w-2.5 scale-110 bg-[#FCE8BA] shadow-[0_0_12px_rgba(252,232,186,0.8)]'
                    : 'h-1.5 w-1.5 bg-white/30 group-hover:scale-125 group-hover:bg-[#FCE8BA]/80'
                }`}
              />
            </button>
          );
        })}
        <p className="mt-3 text-right text-[10px] leading-relaxed tracking-[0.08em] text-[#E4D8C6]/35">
          滚轮 / ↑↓
          <br />
          空格播放
        </p>
      </aside>

      <EntryGatewayModal
        open={gatewayOpen}
        activePersona={samplePersona}
        onSelectPersona={handleGatewaySelectPersona}
        onChooseOwnImport={handleGatewayChooseOwnImport}
        onOpenPayloadPreview={handleOpenPayloadPreview}
        onDismiss={() => setGatewayOpen(false)}
      />

      <AbaoDailyDesk
        open={dailyDeskOpen}
        analysis={analysis}
        weeklyBudgetCap={effectiveWeeklyCap}
        dailyEntries={dailyEntries}
        markedSubs={markedSubs}
        onClose={() => setDailyDeskOpen(false)}
        onChangeWeeklyCap={handleChangeWeeklyCap}
        onAddQuickSentence={handleQuickAddSentence}
        onRemoveEntry={handleRemoveDailyEntry}
        onToggleMarkSub={handleToggleMarkSub}
        onOpenUnsubscribeGuide={handleOpenUnsubscribeGuide}
        onDownloadSubsIcs={handleDownloadSubsIcs}
        onOpenPayloadPreview={handleOpenPayloadPreview}
      />

      <UnsubscribeGuideModal
        subscription={activeUnsubSub}
        isResolved={Boolean(activeUnsubSub && resolvedSubs[activeUnsubSub.id])}
        onClose={() => setActiveUnsubSub(null)}
        onToggleResolved={handleToggleResolvedSub}
        onDownloadSubsIcs={handleDownloadSubsIcs}
        onNotify={showToast}
      />

      <AiPayloadPreviewModal
        open={payloadPreviewOpen}
        analysis={analysis}
        records={effectiveRecords}
        markedSubs={markedSubs}
        privacyMode={privacyMode}
        onChangePrivacyMode={handleChangePrivacyMode}
        onClose={() => setPayloadPreviewOpen(false)}
      />

      {ledgerSheetOpen && (
          <Suspense fallback={null}>
          <SeasonLedgerSheet
        open={ledgerSheetOpen}
        analysis={analysis}
        activeSeason={activeSeason}
        onSelectSeason={setActiveSeason}
        onToggleManualFirst={handleToggleManualFirst}
        onClose={() => setLedgerSheetOpen(false)}
      />
          </Suspense>
        )}

      {billExplorerOpen && (
          <Suspense fallback={null}>
          <BillExplorerSheet
        open={billExplorerOpen}
        records={effectiveRecords}
        analysis={analysis}
        initialFilter={billExplorerFilter}
        onClose={() => setBillExplorerOpen(false)}
        onDownloadCleanCsv={handleDownloadCleanCsv}
      />
          </Suspense>
        )}

      {drawerOpen && (
          <Suspense fallback={null}>
          <IntakeDrawer
        open={drawerOpen}
        initialTab={drawerTab}
        isSample={isSample}
        samplePersona={samplePersona}
        wechatCount={wechatRecords.length}
        alipayCount={alipayRecords.length}
        privacyMode={privacyMode}
        aiAvailable={aiAvailable}
        aiModel={aiModel}
        onClose={() => setDrawerOpen(false)}
        onStartScreening={() => {
          setDrawerOpen(false);
          goToScene(0);
          setDevelopingMode('real');
          setDevelopingAutoAdvance(false);
          setDevelopingTargetScene(1);
          setDevelopingLedgerLabel(sourceLabel);
          setDevelopingOpen(true);
        }}
        onOpenBillExplorer={() => {
          setDrawerOpen(false);
          handleOpenBillExplorerDefault();
        }}
        onSelectPersona={handleSelectPersona}
        onAddGlimmer={handleAddGlimmer}
        onImportBatch={handleImportBatch}
        onClearSource={handleClearSource}
        onResetSample={handleResetSample}
        onClearLocalData={handleClearLocalData}
        onChangePrivacyMode={handleChangePrivacyMode}
        onOpenPayloadPreview={handleOpenPayloadPreview}
      />
          </Suspense>
        )}

      {curatorModalOpen && (
          <Suspense fallback={null}>
          <MemoryCuratorModal
        open={curatorModalOpen}
        report={activeCurationReport}
        restoredMerchants={restoredMerchants}
        curating={curatingAi}
        onToggleRestore={handleToggleRestoreMerchant}
        onRerunCloudAi={handleRerunCloudCurator}
        onClose={() => setCuratorModalOpen(false)}
      />
          </Suspense>
        )}

      <div
        role="status"
        aria-live="polite"
        data-open={toastOpen}
        className="toast-pill fixed bottom-[76px] left-1/2 z-50 w-max max-w-[90vw] rounded-full border border-[var(--gold-hairline-strong)] bg-[#1D1712]/96 px-3.5 py-1.5 text-center text-[11px] leading-snug font-medium text-[#F5DEB0] shadow-xl sm:bottom-4 sm:top-auto sm:text-[11.5px]"
      >
        {toastMsg}
      </div>
    </div>
  );
}
