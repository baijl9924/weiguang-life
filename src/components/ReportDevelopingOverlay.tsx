import React, { useEffect, useState } from 'react';
import { Check, Feather, Film } from 'lucide-react';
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
  { src: './art/season-spring.webp', label: '四季画卷' },
  { src: './art/care-cafe-scene.webp', label: '偏爱老店' },
  { src: './art/care-midnight-scene.webp', label: '最晚那盏灯' },
  { src: './art/journey-wander-scene.webp', label: '跨城足迹' },
  { src: './art/highlight-treat-scene.webp', label: '高光犒赏' },
];

/**
 * Minimalist 1-Second Film Darkroom Ritual (ONLY shown after importing real bills):
 * Zero developer/audit jargon, zero blocking toggles — just a warm preview and mood pick.
 */
export const ReportDevelopingOverlay: React.FC<ReportDevelopingOverlayProps> = ({
  open,
  analysis,
  curating,
  chosenMoodLine,
  onSelectMoodLine,
  onFinish,
}) => {
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!open) {
      setStep(0);
      setReady(false);
      return;
    }
    const t1 = window.setTimeout(() => setStep(1), 360);
    const t2 = window.setTimeout(() => {
      setStep(2);
      setReady(true);
    }, 980);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [open]);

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

  const isDone = ready && !curating;
  const progressPct = isDone ? 100 : step === 0 ? 35 : 78;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="年度胶片暗房显影"
      data-testid="report-developing-overlay"
      className="absolute inset-0 z-50 flex flex-col justify-between overflow-hidden bg-[#171310]/96 px-5 pt-5 pb-5 text-[#FFF9EE] backdrop-blur-md"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6BC72]/30 bg-[#E6BC72]/10 px-2.5 py-1 text-[11px] text-[#E6BC72]">
          <Film className="h-3.5 w-3.5" strokeWidth={1.9} />
          <span>暗房显影</span>
        </span>
        <button
          type="button"
          onClick={onFinish}
          className="pressable rounded-full border border-white/16 bg-white/8 px-3 py-1 text-[11.5px] text-[#E4D8C6] hover:bg-white/14 hover:text-white"
        >
          直接进入
        </button>
      </div>

      {/* Center Minimal Ritual */}
      <div className="my-auto space-y-5 py-3">
        <div>
          <p className="font-mono-num text-[11px] text-[#E6BC72]/85">
            已读完 {analysis.totalRecords} 笔本地流水 · 跨越 {analysis.spanDays} 天
          </p>
          <h2 className="font-brush mt-1 text-[28px] leading-[1.2] tracking-[0.04em] text-[#FFF9EE]">
            {isDone ? `你的 ${yearStr} 年度放映已就绪` : `正在替你显影 ${yearStr} 的光影`}
          </h2>
          <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-white/12">
            <div
              className="h-full w-full origin-left rounded-full bg-[#E6BC72] transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]"
              style={{ transform: `scaleX(${progressPct / 100})` }}
            />
          </div>
        </div>

        {/* 5-Frame Filmstrip Preview */}
        <div className="grid grid-cols-5 gap-1.5" aria-label="即将展开的画幕">
          {PREVIEW_FRAMES.map((frame, i) => {
            const lit = isDone || step >= (i < 3 ? 0 : 1);
            return (
              <div
                key={frame.label}
                className={`relative aspect-[9/13] overflow-hidden rounded-lg border transition-opacity duration-300 ${
                  lit ? 'border-[#E6BC72]/42 opacity-100' : 'border-white/10 opacity-35'
                }`}
              >
                <img src={frame.src} alt={frame.label} className="h-full w-full object-cover" />
                <span className="absolute right-0 bottom-0 left-0 bg-[#14100D]/80 py-0.5 text-center text-[9.5px] text-[#F5E7CE]">
                  {frame.label}
                </span>
              </div>
            );
          })}
        </div>

        {/* Single Warm Ritual: Pick Finale Mood Line */}
        <div className="rounded-2xl border border-[#E6BC72]/24 bg-[#221C17]/88 p-3.5">
          <p className="flex items-center gap-1.5 text-[11.5px] text-[#E6BC72]">
            <Feather className="h-3.5 w-3.5 shrink-0" />
            <span>挑一句最像你今年心境的话（将印进终幕海报）</span>
          </p>
          <div className="mt-2.5 flex flex-col gap-1.5">
            {MOOD_LINE_OPTIONS.map((line) => {
              const active = chosenMoodLine === line;
              return (
                <button
                  key={line}
                  type="button"
                  onClick={() => onSelectMoodLine(line)}
                  className={`pressable font-hand flex items-center justify-between rounded-xl border px-3 py-2 text-left text-[14px] transition-colors ${
                    active
                      ? 'border-[#E6BC72] bg-[#E6BC72]/16 text-[#FFF9EE]'
                      : 'border-white/12 bg-white/[0.03] text-[#D7C9B5] hover:border-[#E6BC72]/40 hover:text-white'
                  }`}
                >
                  <span>「{line}」</span>
                  {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#E6BC72]" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer Enter CTA */}
      <button
        type="button"
        onClick={onFinish}
        className={`pressable flex w-full items-center justify-center gap-2 rounded-full py-3 text-[14px] font-semibold transition-colors ${
          isDone
            ? 'bg-[#E6BC72] text-[#1A1106] hover:bg-[#F4D699]'
            : 'border border-[#E6BC72]/45 bg-[#E6BC72]/14 text-[#E6BC72] hover:bg-[#E6BC72]/24'
        }`}
      >
        <span>{isDone ? `拉开 ${yearStr} 年度放映帷幕` : '正在显影 · 直接进入'}</span>
      </button>
    </div>
  );
};
