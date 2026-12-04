import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Disc3,
  MessageSquareText,
  Music2,
  Pause,
  Play,
  Search,
  ShieldCheck,
  Upload,
  VolumeX,
} from 'lucide-react';
import type { PrivacyMode } from '../types';
import type { CareChapterId } from '../engine/cinemaTimeline';
import type { SceneTrackMeta } from '../engine/cinemaAudio';
import type { StageTxMode } from '../engine/stageTransitions';

export type CinemaChromeTheme = 'light' | 'dark' | 'vermilion';

export interface CinemaSceneMeta {
  id: string;
  shortLabel: string;
  chromeTheme: CinemaChromeTheme;
  /** Alias preserved for backwards compatibility */
  chromeTone: CinemaChromeTheme;
  ambientBg: string;
  nextHint: string;
}

export const MIDNIGHT_CARE_AMBIENT_BG =
  'radial-gradient(ellipse 75% 65% at 50% 25%, #2A1E15 0%, #0D0D14 64%, #06060A 100%)';

export const CINEMA_SCENES: CinemaSceneMeta[] = [
  {
    id: 'cover',
    shortLabel: '启封',
    chromeTheme: 'light',
    chromeTone: 'light',
    ambientBg: 'radial-gradient(ellipse 80% 70% at 50% 30%, #3A271E 0%, #16100C 66%, #0D0907 100%)',
    nextHint: '四季画卷',
  },
  {
    id: 'seasons',
    shortLabel: '四季',
    chromeTheme: 'dark',
    chromeTone: 'dark',
    ambientBg: 'radial-gradient(ellipse 80% 70% at 50% 35%, #2E251E 0%, #171310 68%, #0E0B09 100%)',
    nextHint: '照顾自己',
  },
  {
    id: 'care',
    shortLabel: '照顾',
    chromeTheme: 'vermilion',
    chromeTone: 'vermilion',
    ambientBg: 'radial-gradient(ellipse 80% 70% at 50% 35%, #5C1414 0%, #26080A 68%, #140406 100%)',
    nextHint: '走过的路',
  },
  {
    id: 'journey',
    shortLabel: '足迹',
    chromeTheme: 'dark',
    chromeTone: 'dark',
    ambientBg: 'radial-gradient(ellipse 80% 70% at 50% 30%, #152852 0%, #080D24 68%, #040714 100%)',
    nextHint: '高光犒赏',
  },
  {
    id: 'highlights',
    shortLabel: '高光',
    chromeTheme: 'dark',
    chromeTone: 'dark',
    ambientBg: 'radial-gradient(ellipse 80% 70% at 50% 30%, #4A2B1D 0%, #1A1018 68%, #0C070E 100%)',
    nextHint: '安静留白',
  },
  {
    id: 'quiet',
    shortLabel: '留白',
    chromeTheme: 'light',
    chromeTone: 'light',
    ambientBg: 'radial-gradient(ellipse 80% 70% at 50% 35%, #3C2F21 0%, #1B140E 68%, #100C08 100%)',
    nextHint: '省心优化',
  },
  {
    id: 'optimize',
    shortLabel: '省心',
    chromeTheme: 'light',
    chromeTone: 'light',
    ambientBg: 'radial-gradient(ellipse 80% 70% at 50% 35%, #163B2F 0%, #0B1D17 68%, #06110D 100%)',
    nextHint: '终幕海报',
  },
  {
    id: 'finale',
    shortLabel: '终幕',
    chromeTheme: 'light',
    chromeTone: 'light',
    ambientBg: 'radial-gradient(ellipse 80% 70% at 50% 35%, #2C221A 0%, #171310 68%, #0E0B09 100%)',
    nextHint: '',
  },
];

export interface CinemaChromeProps {
  sceneIndex: number;
  forceDarkChrome?: boolean;
  activeCareChapter?: CareChapterId;
  barWeights?: number[];
  autoPlay: boolean;
  playbackRate: 1 | 1.4;
  activeBarRef: React.MutableRefObject<HTMLSpanElement | null>;
  soundOn: boolean;
  currentTrack: SceneTrackMeta;
  trackBannerVisible?: boolean;
  isSample: boolean;
  sourceLabel: string;
  privacyMode: PrivacyMode;
  txMode: StageTxMode;
  nextTxHint?: string;
  onSelectScene: (idx: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onCycleTxMode: () => void;
  onToggleSound: () => void;
  onToggleAutoPlay: () => void;
  onTogglePlaybackRate: () => void;
  onOpenDrawer: (tab?: 'glimmer' | 'import' | 'privacy') => void;
  onOpenMobileAgent: () => void;
  onOpenBillExplorer: () => void;
}

/**
 * Ultra-minimal 7-Act Story Chrome scoped cleanly INSIDE the 9:16 stage frame.
 * Adapts smoothly across light paper, vermilion poster, and obsidian midnight scenes
 * while staying mathematically zero-overflow down to 375px mobile width.
 */
export const CinemaChrome: React.FC<CinemaChromeProps> = React.memo(({
  sceneIndex,
  forceDarkChrome = false,
  activeCareChapter = 'favorite',
  barWeights,
  autoPlay,
  playbackRate,
  activeBarRef,
  soundOn,
  currentTrack,
  trackBannerVisible = false,
  isSample,
  sourceLabel,
  privacyMode,
  txMode: _txMode,
  nextTxHint,
  onSelectScene,
  onPrev,
  onNext,
  onCycleTxMode: _onCycleTxMode,
  onToggleSound,
  onToggleAutoPlay,
  onTogglePlaybackRate,
  onOpenDrawer,
  onOpenMobileAgent,
  onOpenBillExplorer,
}) => {
  const total = CINEMA_SCENES.length;
  const isFirst = sceneIndex === 0;
  const isLast = sceneIndex === total - 1;

  const baseTheme = CINEMA_SCENES[sceneIndex]?.chromeTheme ?? 'dark';
  const tone: CinemaChromeTheme =
    forceDarkChrome || (sceneIndex === 2 && activeCareChapter === 'midnight')
      ? 'dark'
      : baseTheme;

  const isLight = tone === 'light';
  const isVermilion = tone === 'vermilion';

  const pillSurface = isLight
    ? 'border-[#2A1C12]/14 bg-[#FFFBF4]/86 text-[#2A1C12] hover:bg-[#FFFBF4]'
    : isVermilion
      ? 'border-[#FFF5E4]/25 bg-[#5E110E]/52 text-[#FFF8EE] hover:bg-[#5E110E]/74'
      : 'border-white/16 bg-[#171310]/68 text-[#F5EAD8] hover:bg-[#171310]/88';

  const trackBg = isLight
    ? 'bg-[#2A1C12]/14'
    : isVermilion
      ? 'bg-[#FFF5E4]/24'
      : 'bg-white/22';

  const trackFill = isLight
    ? 'bg-[#B72621]'
    : isVermilion
      ? 'bg-[#FFE8BE]'
      : 'bg-[#FCE8BA]';

  const nextScene = CINEMA_SCENES[sceneIndex + 1];
  const nextLabel = CINEMA_SCENES[sceneIndex]?.nextHint || nextScene?.shortLabel || '';

  return (
    <>
      {/* Top Floating 7-Act Story Progress Reel + Ultra-Minimal Controls */}
      <div className="pointer-events-none absolute top-0 right-0 left-0 z-40 px-3 pt-2.5 sm:px-3.5">
        <div
          className="pointer-events-auto flex items-center gap-1"
          role="tablist"
          aria-label="年度报告八幕分镜进度"
        >
          {CINEMA_SCENES.map((sc, idx) => {
            const passed = idx < sceneIndex;
            const current = idx === sceneIndex;
            const isAutoDriven = current && autoPlay && !isLast;
            const fillRatio = passed ? 1 : current ? (isAutoDriven ? 0 : 1) : 0;
            const weight = barWeights?.[idx] ?? 1;

            return (
              <button
                key={sc.id}
                type="button"
                role="tab"
                aria-selected={current}
                aria-label={`跳至第 ${idx + 1} 幕：${sc.shortLabel}`}
                data-bar-weight={weight}
                onClick={() => onSelectScene(idx)}
                className="group relative min-w-[12px] py-1.5"
                style={{ flexGrow: weight, flexShrink: 1, flexBasis: 0 }}
              >
                <span
                  className={`block h-[2.5px] w-full overflow-hidden rounded-full transition-colors duration-300 ${trackBg}`}
                >
                  <span
                    ref={(el) => {
                      if (isAutoDriven) activeBarRef.current = el;
                    }}
                    className={`block h-full w-full origin-left rounded-full transition-colors duration-300 ${trackFill}`}
                    style={{
                      transform: `scaleX(${fillRatio})`,
                      transition: isAutoDriven
                        ? 'none'
                        : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  />
                </span>
              </button>
            );
          })}
        </div>

        {/* Compact Top Bar: Brand Seal Left + Audio / Auto / Explorer / Privacy / Import Right (zero-overflow on 375px!) */}
        <div className="pointer-events-auto mt-1 flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => onSelectScene(0)}
            title="回到封面"
            className={`pressable inline-flex min-w-0 shrink items-center gap-1.5 rounded-full border px-1.5 py-0.5 transition-colors duration-300 sm:px-2.5 sm:py-1 ${pillSurface}`}
          >
            <span
              aria-hidden="true"
              className="vermilion-seal font-editorial grid h-[17px] w-[17px] shrink-0 grid-cols-2 place-items-center rounded-[3px] text-[6.5px] leading-none font-bold sm:h-[18px] sm:w-[18px] sm:text-[7px]"
            >
              <span>微</span>
              <span>光</span>
              <span>慢</span>
              <span>账</span>
            </span>
            <span className="font-cinema max-w-[52px] truncate text-[11.5px] tracking-[0.04em] sm:max-w-[124px] sm:text-[12.5px] sm:tracking-[0.06em]">
              {isSample ? '微光慢账' : sourceLabel}
            </span>
          </button>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {/* Spinning Vinyl Adaptive Scene-Soundtrack Toggle */}
            <button
              type="button"
              onClick={onToggleSound}
              data-track-id={currentTrack.id}
              data-track-title={currentTrack.titleCn}
              aria-label={
                soundOn
                  ? `正在播放「${currentTrack.titleCn}」· ${currentTrack.instrumentTag}，点击静音`
                  : `开启背景纯音乐 · ${currentTrack.titleCn}`
              }
              title={
                soundOn
                  ? `♪ ${currentTrack.titleCn}（${currentTrack.instrumentTag}）· 点击静音`
                  : `开启背景纯音乐 · ${currentTrack.titleCn}`
              }
              className={`pressable inline-flex h-[26px] w-[26px] items-center justify-center rounded-full border transition-colors duration-300 sm:h-7 sm:w-7 ${pillSurface}`}
            >
              {soundOn ? (
                <Disc3 className="vinyl-spinning h-3.5 w-3.5" strokeWidth={1.9} />
              ) : (
                <VolumeX className="h-3.5 w-3.5" strokeWidth={1.9} />
              )}
            </button>

            {/* Auto-Play + Speed Toggle */}
            {!isLast && (
              <>
                <button
                  type="button"
                  onClick={onToggleAutoPlay}
                  aria-label={autoPlay ? '暂停自动放映' : '开启自动放映'}
                  title={autoPlay ? '暂停自动播放' : '自动连续放映'}
                  className={`pressable inline-flex h-[26px] w-[26px] items-center justify-center rounded-full border transition-colors duration-300 sm:h-7 sm:w-7 ${pillSurface}`}
                >
                  {autoPlay ? (
                    <Pause className="h-3 w-3" strokeWidth={2.2} />
                  ) : (
                    <Play className="h-3 w-3 translate-x-[0.5px]" strokeWidth={2.2} />
                  )}
                </button>
                {autoPlay && (
                  <button
                    type="button"
                    onClick={onTogglePlaybackRate}
                    aria-label={`切换放映倍速，当前 ${playbackRate} 倍速`}
                    title="切换放映速度（1× / 1.4×）"
                    className={`font-mono-num pressable inline-flex h-[26px] items-center justify-center rounded-full border px-1.5 text-[10px] font-semibold transition-colors duration-300 sm:h-7 sm:px-2 sm:text-[10.5px] ${pillSurface}`}
                  >
                    {playbackRate}×
                  </button>
                )}
              </>
            )}

            {/* Mobile/Tablet Top-Bar Agent Trigger */}
            <button
              type="button"
              onClick={onOpenMobileAgent}
              aria-label="打开问微光生活助手"
              className={`pressable inline-flex h-[28px] items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold transition-colors duration-200 sm:h-7 lg:hidden ${
                isLight
                  ? 'border-[#2A1C12]/16 bg-[#2A1C12] text-[#E6BC72]'
                  : isVermilion
                    ? 'border-[#FFF5E2]/35 bg-[#5E110E]/82 text-[#FFF5E2]'
                    : 'border-[#E6BC72]/45 bg-[#1E1813]/88 text-[#E6BC72]'
              }`}
            >
              <MessageSquareText className="h-3 w-3" strokeWidth={2.1} />
              <span>问微光</span>
            </button>

            {/* Full Bill Explorer Trigger (shown cleanly once past Cover 0) */}
            {!isFirst && (
              <button
                type="button"
                onClick={onOpenBillExplorer}
                aria-label="打开查账台"
                title="查账台 · 搜全账单"
                className={`pressable inline-flex h-[26px] w-[26px] items-center justify-center rounded-full border transition-colors duration-300 sm:h-7 sm:w-7 ${pillSurface}`}
              >
                <Search className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
            )}

            {/* Local-Only Privacy Status Icon */}
            <button
              type="button"
              onClick={() => onOpenDrawer('privacy')}
              aria-label="隐私与模式设置"
              title={privacyMode === 'local-only' ? '纯本地零上传' : '脱敏润色已开'}
              className={`pressable inline-flex h-[26px] w-[26px] items-center justify-center rounded-full border transition-colors duration-300 sm:h-7 sm:w-7 ${pillSurface}`}
            >
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.9} />
            </button>

            {/* Import Real WeChat/Alipay Bill (hidden on Cover 0 where the prominent hero dropzone lives!) */}
            {!isFirst && (
              <button
                type="button"
                onClick={() => onOpenDrawer('import')}
                aria-label="导入微信或支付宝账单"
                title="导入微信 / 支付宝账单"
                className={`pressable inline-flex h-[26px] w-[26px] items-center justify-center gap-1 rounded-full text-[11px] font-semibold transition-colors duration-300 sm:h-7 sm:w-7 lg:w-auto lg:px-2.5 ${
                  isLight
                    ? 'bg-[#B72621] text-[#FFF9F0] hover:bg-[#9C1D19]'
                    : isVermilion
                      ? 'bg-[#FFF5E2] text-[#8F1915] hover:bg-white'
                      : 'bg-[#FCE8BA] text-[#1A1106] hover:bg-white'
                }`}
              >
                <Upload className="h-3 w-3" strokeWidth={2.2} />
                <span className="hidden lg:inline">导账单</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Whisper-Quiet Adaptive Track Switch Pill (fades cleanly above bottom nav without blocking content) */}
      {soundOn && (
        <div
          aria-live="polite"
          className={`pointer-events-none absolute right-0 bottom-[42px] left-0 z-30 flex justify-center transition-opacity duration-500 ${
            trackBannerVisible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] tracking-[0.04em] backdrop-blur-sm ${
              isLight
                ? 'border-[#2A1C12]/12 bg-[#FFFBF4]/84 text-[#5A4332]'
                : isVermilion
                  ? 'border-[#FFF5E4]/22 bg-[#4A0D0B]/68 text-[#FFEAD0]'
                  : 'border-white/16 bg-[#171310]/80 text-[#E6BC72]'
            }`}
          >
            <Music2 className="h-3 w-3 shrink-0" strokeWidth={2} />
            <span>
              {currentTrack.titleCn} · {currentTrack.instrumentTag}
            </span>
          </span>
        </div>
      )}

      {/* Bottom Delicate Multi-Way Navigation & Gentle Transition Switcher */}
      {!isFirst && (
        <div className="pointer-events-none absolute right-0 bottom-2.5 left-0 z-30 flex items-center justify-center px-3">
          <div
            className={`pointer-events-auto inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 backdrop-blur-sm transition-colors duration-300 ${
              isLight
                ? 'border-[#2A1C12]/12 bg-[#FFFBF4]/76 text-[#3E2C1E]'
                : isVermilion
                  ? 'border-[#FFF5E4]/22 bg-[#4A0D0B]/54 text-[#FFF4E2]'
                  : 'border-white/14 bg-[#171310]/68 text-[#F5EAD8]'
            }`}
          >
            <button
              type="button"
              onClick={onPrev}
              aria-label="上一幕"
              title="上一幕（可下拉或右滑）"
              className="pressable inline-flex h-6 w-6 items-center justify-center rounded-full opacity-75 hover:opacity-100"
            >
              <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2} />
            </button>

            {autoPlay && !isLast ? (
              <div className="inline-flex items-center gap-1 px-0.5">
                <button
                  type="button"
                  onClick={onToggleAutoPlay}
                  aria-label="暂停自动放映"
                  className={`pressable inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    isLight
                      ? 'bg-[#B72621] text-[#FFF9F0] hover:bg-[#9B1E1A]'
                      : 'bg-[#E6BC72] text-[#1A1106] hover:bg-[#F3D598]'
                  }`}
                >
                  <Pause className="h-2.5 w-2.5 fill-current" strokeWidth={2.2} />
                  <span>自动放映中 · 暂停</span>
                </button>
                <button
                  type="button"
                  onClick={onTogglePlaybackRate}
                  aria-label={`切换放映倍速，当前 ${playbackRate} 倍速`}
                  className="font-mono-num pressable rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold opacity-90 hover:opacity-100"
                >
                  {playbackRate}×
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  aria-label={`下一幕：${nextLabel}`}
                  title="跳过到下一幕"
                  className="pressable inline-flex h-6 w-6 items-center justify-center rounded-full opacity-75 hover:opacity-100"
                >
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={2} />
                </button>
              </div>
            ) : !isLast && nextScene ? (
              <button
                type="button"
                onClick={onNext}
                aria-label={`下一幕：${nextLabel}`}
                title="下一幕（支持上滑、左滑或点击）"
                className="swipe-cue pressable inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] tracking-[0.06em]"
              >
                <span>
                  {nextLabel}
                  {nextTxHint ? ` · ${nextTxHint}` : ''}
                </span>
                <ChevronRight className="h-3 w-3 opacity-80" strokeWidth={2} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSelectScene(0)}
                aria-label="回到启封封面"
                className="pressable inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] tracking-[0.06em] opacity-85 hover:opacity-100"
              >
                <span>回封面重看</span>
              </button>
            )}

          </div>
        </div>
      )}
    </>
  );
});
