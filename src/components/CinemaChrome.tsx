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

/**
 * Clean 10-Act Single-Line Story Map (zero nested scene tabs!):
 * 0 启封 → 1 四季 → 2 老店 → 3 夜灯 → 4 足迹 → 5 初遇 → 6 高光 → 7 留白 → 8 省心 → 9 终幕
 */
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
    nextHint: '偏爱老店',
  },
  {
    id: 'favorite',
    shortLabel: '老店',
    chromeTheme: 'vermilion',
    chromeTone: 'vermilion',
    ambientBg: 'radial-gradient(ellipse 80% 70% at 50% 35%, #5C1414 0%, #26080A 68%, #140406 100%)',
    nextHint: '最晚那盏灯',
  },
  {
    id: 'midnight',
    shortLabel: '夜灯',
    chromeTheme: 'dark',
    chromeTone: 'dark',
    ambientBg: MIDNIGHT_CARE_AMBIENT_BG,
    nextHint: '城市足迹',
  },
  {
    id: 'wander',
    shortLabel: '足迹',
    chromeTheme: 'dark',
    chromeTone: 'dark',
    ambientBg: 'radial-gradient(ellipse 80% 70% at 50% 30%, #152852 0%, #080D24 68%, #040714 100%)',
    nextHint: '初遇与重逢',
  },
  {
    id: 'milestones',
    shortLabel: '初遇',
    chromeTheme: 'dark',
    chromeTone: 'dark',
    ambientBg: 'radial-gradient(ellipse 80% 70% at 50% 30%, #241F42 0%, #110F22 68%, #080712 100%)',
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
  workbenchSavedAmount?: number;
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
 * 10-Act Story Chrome scoped inside the stage frame.
 * Gives mobile/tablet users a prominent, thumb-zone "问微光" Agent pill in the bottom dock
 * while keeping the top bar ultra-clean across all 10 acts.
 */
export const CinemaChrome: React.FC<CinemaChromeProps> = React.memo(({
  sceneIndex,
  forceDarkChrome = false,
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
  nextTxHint,
  workbenchSavedAmount = 0,
  onSelectScene,
  onPrev,
  onNext,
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
  const tone: CinemaChromeTheme = forceDarkChrome ? 'dark' : baseTheme;

  const isLight = tone === 'light';
  const isVermilion = tone === 'vermilion';

  const pillSurface = isLight
    ? 'border-[#2A1C12]/14 bg-[#FFFBF4]/88 text-[#2A1C12] hover:bg-[#FFFBF4]'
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
      {/* Top Floating 10-Act Story Progress Reel + Ultra-Minimal Controls */}
      <div className="pointer-events-none absolute top-0 right-0 left-0 z-40 px-3 pt-2.5 sm:px-3.5">
        <div
          className="pointer-events-auto flex items-center gap-1"
          role="tablist"
          aria-label="年度报告十幕分镜进度"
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
                className="group relative min-w-[10px] py-1.5"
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
                        : 'transform 280ms cubic-bezier(0.23, 1, 0.32, 1)',
                    }}
                  />
                </span>
              </button>
            );
          })}
        </div>

        {/* Compact Top Bar: Brand Seal Left + Clean Utility Icons Right */}
        <div className="pointer-events-auto mt-1 flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => onSelectScene(0)}
            title="回到封面"
            className={`pressable inline-flex min-w-0 shrink items-center gap-1.5 rounded-full border px-2 py-0.5 transition-colors duration-300 sm:px-2.5 sm:py-1 ${pillSurface}`}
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
            <span className="font-cinema max-w-[78px] truncate text-[12px] tracking-[0.04em] sm:max-w-[128px] sm:text-[12.5px] sm:tracking-[0.06em]">
              {isSample ? '微光慢账' : sourceLabel}
            </span>
          </button>

          <div className="flex shrink-0 items-center gap-1.5">
            {/* Sound Toggle */}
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
              className={`pressable inline-flex h-[42px] w-[42px] items-center justify-center rounded-full border transition-colors duration-300 sm:h-[32px] sm:w-[32px] ${pillSurface}`}
            >
              {soundOn ? (
                <Disc3 className="vinyl-spinning h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.9} />
              ) : (
                <VolumeX className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.9} />
              )}
            </button>

            {/* Auto-Play Toggle */}
            {!isLast && (
              <button
                type="button"
                onClick={onToggleAutoPlay}
                aria-label={autoPlay ? '暂停自动放映' : '开启自动放映'}
                title={autoPlay ? '暂停自动播放' : '自动连续放映'}
                className={`pressable inline-flex h-[42px] w-[42px] items-center justify-center rounded-full border transition-colors duration-300 sm:h-[32px] sm:w-[32px] ${pillSurface}`}
              >
                {autoPlay ? (
                  <Pause className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={2.2} />
                ) : (
                  <Play className="h-4 w-4 translate-x-[0.5px] sm:h-3.5 sm:w-3.5" strokeWidth={2.2} />
                )}
              </button>
            )}

            {/* Full Bill Explorer Trigger (scenes 1..9) */}
            {!isFirst && (
              <button
                type="button"
                onClick={onOpenBillExplorer}
                aria-label="打开查账台"
                title="查账台 · 搜全账单"
                className={`pressable inline-flex h-[42px] w-[42px] items-center justify-center rounded-full border transition-colors duration-300 sm:h-[32px] sm:w-[32px] ${pillSurface}`}
              >
                <Search className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={2} />
              </button>
            )}

            {/* Local-Only / Regex-Scrubbed Privacy Mode Trigger (44px mobile touch height!) */}
            <button
              type="button"
              onClick={() => onOpenDrawer('privacy')}
              aria-label="隐私与模式设置"
              title={privacyMode === 'local-only' ? '纯本地离线（0 联网）' : '正则脱敏 AI 分析已开 · 点此可切纯离线'}
              className={`pressable inline-flex h-[42px] items-center justify-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition-colors duration-300 sm:h-[32px] sm:px-2 ${pillSurface}`}
            >
              <ShieldCheck className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" strokeWidth={1.9} />
              <span className={isFirst ? 'inline' : 'hidden sm:inline'}>
                {privacyMode === 'local-only' ? '纯离线' : '隐私'}
              </span>
            </button>

            {/* Import Real WeChat/Alipay Bill (scenes 1..9) */}
            {!isFirst && (
              <button
                type="button"
                onClick={() => onOpenDrawer('import')}
                aria-label="导入微信或支付宝账单"
                title="导入微信 / 支付宝账单"
                className={`pressable inline-flex h-[42px] w-[42px] items-center justify-center gap-1 rounded-full text-[11.5px] font-semibold transition-colors duration-300 sm:h-[32px] sm:w-auto sm:px-2.5 ${
                  isLight
                    ? 'bg-[#B72621] text-[#FFF9F0] hover:bg-[#9C1D19]'
                    : isVermilion
                      ? 'bg-[#FFF5E2] text-[#8F1915] hover:bg-white'
                      : 'bg-[#FCE8BA] text-[#1A1106] hover:bg-white'
                }`}
              >
                <Upload className="h-3.5 w-3.5" strokeWidth={2.2} />
                <span className="hidden sm:inline">导账单</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Whisper-Quiet Adaptive Track Switch Pill */}
      {soundOn && (
        <div
          aria-live="polite"
          className={`pointer-events-none absolute right-0 bottom-[52px] left-0 z-30 flex justify-center transition-opacity duration-500 ${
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

      {/* Bottom Bar: Navigation Left/Center + Prominent Thumb-Zone "问微光" Agent Pill on Mobile/Tablet (<lg) */}
      {!isFirst && (
        <div
          data-testid="cinema-bottom-dock"
          className="pointer-events-none absolute right-0 bottom-2.5 left-0 z-30 flex items-center justify-between gap-2 px-3.5 lg:justify-center"
        >
          {sceneIndex === 8 ? (
            <div className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-[#174C3A]/20 bg-[#FFFDF8]/94 p-1 shadow-[0_10px_28px_-8px_rgba(20,56,43,0.28)] backdrop-blur-md">
              <button
                type="button"
                onClick={onPrev}
                aria-label="返回上一幕：留白"
                title="返回上一幕：留白"
                className="pressable inline-flex h-7 items-center gap-0.5 rounded-full px-2 text-[11.5px] font-medium text-[#2F5547] hover:bg-[#174C3A]/8 hover:text-[#143026]"
              >
                <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2.1} />
                <span>留白</span>
              </button>
              <button
                type="button"
                data-testid="workbench-finish-cta"
                onClick={onNext}
                aria-label="完成省心整理，进入终幕海报"
                className="pressable inline-flex h-7 items-center gap-1 rounded-full bg-[#174C3A] px-3 text-[11.5px] font-semibold text-[#F6FFF9] shadow-[0_6px_14px_-4px_rgba(23,76,58,0.45)] hover:bg-[#1E624B]"
              >
                {workbenchSavedAmount > 0 ? (
                  <>
                    <span className="font-mono-num hidden sm:inline">
                      已止损 ¥{workbenchSavedAmount.toLocaleString()} · 封缄海报
                    </span>
                    <span className="font-mono-num sm:hidden">
                      已省 ¥{workbenchSavedAmount.toLocaleString()} · 封缄
                    </span>
                  </>
                ) : (
                  <>
                    <span className="hidden sm:inline">整理完毕 · 封缄海报</span>
                    <span className="sm:hidden">封缄海报</span>
                  </>
                )}
                <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.3} />
              </button>
            </div>
          ) : isLast ? (
            <div
              className={`pointer-events-auto inline-flex items-center gap-1 rounded-full border p-1 backdrop-blur-md transition-colors duration-300 ${
                isLight
                  ? 'border-[#2A1C12]/14 bg-[#FFFBF4]/92 text-[#3E2C1E]'
                  : 'border-white/18 bg-[#171310]/82 text-[#F5EAD8]'
              }`}
            >
              <button
                type="button"
                onClick={onPrev}
                aria-label="返回省心优化台"
                title="返回省心优化台"
                className="pressable inline-flex h-7 items-center gap-0.5 rounded-full px-2.5 text-[11.5px] font-medium opacity-85 hover:opacity-100"
              >
                <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2.1} />
                <span>省心台</span>
              </button>
              <span aria-hidden="true" className="h-3.5 w-px bg-current opacity-15" />
              <button
                type="button"
                onClick={() => onSelectScene(0)}
                aria-label="回到启封封面"
                className="pressable inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium opacity-90 hover:opacity-100"
              >
                <span>回封面重看</span>
              </button>
            </div>
          ) : (
            <div
              className={`pointer-events-auto inline-flex items-center gap-1 rounded-full border px-1.5 py-1 backdrop-blur-md transition-colors duration-300 ${
                isLight
                  ? 'border-[#2A1C12]/14 bg-[#FFFBF4]/88 text-[#3E2C1E]'
                  : isVermilion
                    ? 'border-[#FFF5E4]/24 bg-[#4A0D0B]/62 text-[#FFF4E2]'
                    : 'border-white/16 bg-[#171310]/76 text-[#F5EAD8]'
              }`}
            >
              <button
                type="button"
                onClick={onPrev}
                aria-label="上一幕"
                title="上一幕（可点画面左侧或下拉）"
                className="pressable inline-flex h-6 w-6 items-center justify-center rounded-full opacity-80 hover:opacity-100"
              >
                <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2.1} />
              </button>

              {autoPlay ? (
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
                    className="pressable inline-flex h-6 w-6 items-center justify-center rounded-full opacity-80 hover:opacity-100"
                  >
                    <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.1} />
                  </button>
                </div>
              ) : nextScene ? (
                <button
                  type="button"
                  onClick={onNext}
                  aria-label={`下一幕：${nextLabel}`}
                  title="下一幕（轻点画面或上滑均可）"
                  className="pressable inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] tracking-[0.04em]"
                >
                  <span>
                    {sceneIndex === 1 ? `点屏继续 · ${nextLabel}` : nextLabel}
                    {sceneIndex !== 1 && nextTxHint ? ` · ${nextTxHint}` : ''}
                  </span>
                  <ChevronRight className="h-3 w-3 opacity-80" strokeWidth={2.1} />
                </button>
              ) : null}
            </div>
          )}

          {/* Prominent Mobile/Tablet Thumb-Zone "问微光" Agent Pill (<lg) */}
          <button
            type="button"
            onClick={onOpenMobileAgent}
            aria-label="打开问微光生活助手"
            className="pressable pointer-events-auto inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[#E6BC72]/70 bg-[#1B1511]/94 px-3.5 text-[12.5px] font-semibold text-[#FCE8BA] shadow-[0_10px_24px_-6px_rgba(0,0,0,0.58)] backdrop-blur-md hover:bg-[#261E18] lg:hidden"
          >
            <MessageSquareText className="h-3.5 w-3.5 text-[#E6BC72]" strokeWidth={2.2} />
            <span>问微光</span>
          </button>
        </div>
      )}
    </>
  );
});
