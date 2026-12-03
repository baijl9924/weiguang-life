import React, { useEffect, useState } from 'react';
import { Check, Film, ShieldCheck, Sparkles, Wand2 } from 'lucide-react';
import type { LifeAnalysis, MemoryCurationReport } from '../types';

export const MOOD_LINE_OPTIONS = [
  '慢慢来，今年也有好好照顾自己',
  '跌跌撞撞，但把日子过出了暖意',
  '不追赶进度，平凡日常也自带微光',
] as const;

interface ReportDevelopingOverlayProps {
  open: boolean;
  analysis: LifeAnalysis;
  curating: boolean;
  curationReport: MemoryCurationReport | null;
  allowCloudCurator: boolean;
  chosenMoodLine: string;
  onToggleCloudCurator: (allow: boolean) => void;
  onSelectMoodLine: (line: string) => void;
  onFinish: () => void;
  onOpenCuratorModal: () => void;
}

const PREVIEW_FRAMES = [
  { src: './art/season-spring.webp', label: '四季窗景' },
  { src: './art/care-cafe-scene.webp', label: '偏爱老店' },
  { src: './art/care-midnight-scene.webp', label: '深夜亮灯' },
  { src: './art/journey-wander-scene.webp', label: '跨城足迹' },
  { src: './art/highlight-treat-scene.webp', label: '高光犒赏' },
];

export const ReportDevelopingOverlay: React.FC<ReportDevelopingOverlayProps> = ({
  open,
  analysis,
  curating,
  curationReport,
  allowCloudCurator,
  chosenMoodLine,
  onToggleCloudCurator,
  onSelectMoodLine,
  onFinish,
  onOpenCuratorModal,
}) => {
  const [stageIdx, setStageIdx] = useState(0);
  const [minRitualDone, setMinRitualDone] = useState(false);

  useEffect(() => {
    if (!open) {
      setStageIdx(0);
      setMinRitualDone(false);
      return;
    }
    const t1 = window.setTimeout(() => setStageIdx(1), 1150);
    const t2 = window.setTimeout(() => setStageIdx(2), 2450);
    const t3 = window.setTimeout(() => setMinRitualDone(true), 4900);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [open]);

  const readyToEnter = minRitualDone && !curating;

  useEffect(() => {
    if (readyToEnter) {
      setStageIdx(3);
    }
  }, [readyToEnter]);

  const yearStr = analysis.dateEnd.slice(0, 4) || String(new Date().getFullYear());
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFinish();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onFinish]);

  if (!open) return null;

  const progressPct = readyToEnter
    ? 100
    : stageIdx === 0
      ? 24
      : stageIdx === 1
        ? 56
        : curating
          ? 78
          : 92;

  const excludedItems = curationReport?.excluded ?? [];

  const steps = [
    {
      label: `梳理 ${analysis.totalRecords} 笔本地流水 · 校准 ${analysis.spanDays} 天四季与 ${analysis.totalQuietDays} 天真实留白`,
      done: stageIdx >= 1,
      active: stageIdx === 0,
    },
    {
      label: '显影 8 幕水彩光影分镜 · 铺入《微光流年》纯音乐底色',
      done: stageIdx >= 2,
      active: stageIdx === 1,
    },
    {
      label: allowCloudCurator
        ? curating
          ? '云端 AI 主编正在审片，筛掉不该放进回忆杀的事务性消费…'
          : curationReport?.usedCloudAi
            ? `云端 AI 主编审片完成 · 已为回忆杀避开 ${excludedItems.length} 项非温情消费`
            : `本地主编审片完成 · 已避开 ${excludedItems.length} 项事务性消费`
        : `本地离线审片完成 · 已避开 ${excludedItems.length} 项事务性消费`,
      done: !curating && stageIdx >= 2,
      active: stageIdx === 2 && curating,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="年度胶片洗印与云端AI审片"
      data-testid="report-developing-overlay"
      className="absolute inset-0 z-50 flex flex-col overflow-hidden bg-[#120D1A]/96 px-4 pt-4 pb-4 text-[#FFF9EE] backdrop-blur-md sm:px-5 sm:pt-5 sm:pb-5"
    >
      {/* Top Bar: Film Badge + Always-Available Skip Button */}
      <div className="flex shrink-0 items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FCE8BA]/28 bg-[#FCE8BA]/10 px-2.5 py-1 text-[11px] text-[#FCE8BA]">
          <Film className="h-3.5 w-3.5" strokeWidth={1.9} />
          <span>暗房洗印 · 云端审片室</span>
        </span>
        <button
          type="button"
          onClick={onFinish}
          className="pressable rounded-full border border-white/16 bg-white/8 px-3 py-1 text-[11px] text-[#E4D8C6] hover:bg-white/14 hover:text-white"
        >
          跳过洗印 →
        </button>
      </div>

      {/* Main Scroll-Safe Content */}
      <div className="min-h-0 flex-1 overflow-y-auto py-2.5">
        <div className="flex flex-col gap-2.5">
          <div>
            <p className="font-mono-num text-[10px] tracking-[0.14em] text-[#FCE8BA]/75">
              DEVELOPING {yearStr} FILM · {progressPct}%
            </p>
            <h2 className="font-brush mt-0.5 text-[24px] leading-[1.18] tracking-[0.04em] text-[#FFF9EE] sm:text-[26px]">
              {readyToEnter ? '你的 {yearStr} 年度放映已洗印完成' : '正在替你慢慢洗印这一年的光影'}
            </h2>
            {/* Smooth Progress Hairline */}
            <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/12">
              <div
                className="h-full rounded-full bg-[#FCE8BA] transition-[width] duration-700 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Mini Watercolor Filmstrip Preview (5 Illustrated Scenes) */}
          <div className="grid grid-cols-5 gap-1.5" aria-label="即将生成的画幕预览">
            {PREVIEW_FRAMES.map((frame, i) => {
              const lit = readyToEnter || stageIdx >= (i < 2 ? 0 : i < 4 ? 1 : 2);
              return (
                <div
                  key={frame.label}
                  className={`relative aspect-[9/13] overflow-hidden rounded-lg border transition-opacity duration-500 ${
                    lit
                      ? 'border-[#FCE8BA]/40 opacity-100'
                      : 'border-white/10 opacity-35'
                  }`}
                >
                  <img
                    src={frame.src}
                    alt={frame.label}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute right-0 bottom-0 left-0 bg-[#0D0916]/74 py-0.5 text-center text-[9px] text-[#FCE8BA]">
                    {frame.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* 3 Real Developing & Cloud AI Curation Stages */}
          <div className="space-y-1.5 rounded-2xl border border-white/12 bg-white/[0.04] p-2.5">
            {steps.map((st, idx) => (
              <div key={idx} className="flex items-start gap-2 text-[11px] leading-snug">
                <span
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] ${
                    st.done
                      ? 'bg-[#FCE8BA] text-[#1A1106]'
                      : st.active
                        ? 'animate-pulse border border-[#FCE8BA] text-[#FCE8BA]'
                        : 'border border-white/20 text-white/40'
                  }`}
                >
                  {st.done ? <Check className="h-2.5 w-2.5" strokeWidth={2.6} /> : idx + 1}
                </span>
                <span className={st.done ? 'text-[#FFF6E5]' : st.active ? 'text-[#FCE8BA]' : 'text-[#BEB09B]'}>
                  {st.label}
                </span>
              </div>
            ))}

            {/* Live AI Exclusion Result Strip */}
            {!curating && curationReport && (
              <div className="mt-1.5 border-t border-white/10 pt-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#FCE8BA]">
                    <Wand2 className="h-3 w-3" />
                    <span>
                      {curationReport.usedCloudAi
                        ? `云端 AI 主编（${curationReport.model || 'LLM'}）审片结论`
                        : '本地主编审片结论'}
                    </span>
                  </span>
                  {excludedItems.length > 0 && (
                    <button
                      type="button"
                      onClick={onOpenCuratorModal}
                      className="pressable text-[10.5px] text-[#FCE8BA]/85 underline underline-offset-2 hover:text-white"
                    >
                      查看/调整 {excludedItems.length} 项
                    </button>
                  )}
                </div>
                <p className="font-hand mt-1 text-[12px] leading-[1.5] text-[#EFE2CF]">
                  “{curationReport.curatorSummary}”
                </p>
                {excludedItems.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {excludedItems.slice(0, 3).map((ex) => (
                      <span
                        key={ex.merchant}
                        className="rounded-full border border-white/14 bg-white/6 px-2 py-0.5 text-[10px] text-[#D8CBB8]"
                      >
                        已避开 · {ex.merchant}
                      </span>
                    ))}
                    {excludedItems.length > 3 && (
                      <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-[#BEB09B]">
                        +{excludedItems.length - 3} 项
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Interactive Mid-Wait Ritual Card ("中间这段生成时间插点东西") */}
          <div className="rounded-2xl border border-[#FCE8BA]/24 bg-[#221731]/78 p-2.5">
            <p className="flex items-center gap-1.5 text-[10.5px] text-[#FCE8BA]">
              <Sparkles className="h-3 w-3 shrink-0" />
              <span>趁胶片还在显影，挑一句最像你今年心境的话（将印进终幕海报）</span>
            </p>
            <div className="mt-1.5 flex flex-col gap-1.5">
              {MOOD_LINE_OPTIONS.map((line) => {
                const active = chosenMoodLine === line;
                return (
                  <button
                    key={line}
                    type="button"
                    onClick={() => onSelectMoodLine(line)}
                    className={`pressable font-hand flex items-center justify-between rounded-xl border px-3 py-1.5 text-left text-[12.5px] transition-colors ${
                      active
                        ? 'border-[#FCE8BA] bg-[#FCE8BA]/16 text-[#FFF9EE]'
                        : 'border-white/12 bg-white/[0.03] text-[#D7C9B5] hover:border-[#FCE8BA]/40 hover:text-white'
                    }`}
                  >
                    <span>「{line}」</span>
                    {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#FCE8BA]" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Pinned Footer: Privacy Shield Toggle + Primary Enter Button (always visible above fold) */}
      <div className="flex shrink-0 flex-col gap-2 border-t border-white/10 pt-2.5">
        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[10.5px] text-[#CFC1AE]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#86D2A8]" />
            <span>允许云端 AI 仅看脱敏商户名帮筛回忆杀（0 金额 / 0 流水外发）</span>
          </span>
          <input
            type="checkbox"
            checked={allowCloudCurator}
            onChange={(e) => onToggleCloudCurator(e.target.checked)}
            className="ml-2 h-3.5 w-3.5 accent-[#FCE8BA]"
          />
        </label>

        <button
          type="button"
          onClick={onFinish}
          className={`pressable flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-[13.5px] font-semibold transition-colors ${
            readyToEnter
              ? 'bg-[#FCE8BA] text-[#1A1106] shadow-[0_10px_28px_rgba(252,232,186,0.32)] hover:bg-white'
              : 'border border-[#FCE8BA]/45 bg-[#FCE8BA]/14 text-[#FCE8BA] hover:bg-[#FCE8BA]/24'
          }`}
        >
          <span>{readyToEnter ? '洗印完成 · 拉开 {yearStr} 年度放映帷幕' : '正在显影中 · 也可现在直接进入'}</span>
        </button>
      </div>
    </div>
  );
};
