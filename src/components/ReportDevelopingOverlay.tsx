import React, { useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, Feather, Film, ShieldCheck } from 'lucide-react';
import type { AiDirectorBrief, LifeAnalysis, MemoryCurationReport } from '../types';
import { resolveAssetUrl } from '../engine/assetUrl';

export const MOOD_LINE_OPTIONS = [
  '慢慢来，今年也有好好照顾自己',
  '跌跌撞撞，但把日子过出了暖意',
  '不追赶进度，平凡日常也自带微光',
] as const;

interface ReportDevelopingOverlayProps {
  open: boolean;
  mode: 'sample' | 'real';
  ledgerLabel?: string;
  analysis: LifeAnalysis;
  curating: boolean;
  curationReport: MemoryCurationReport | null;
  directorBrief: AiDirectorBrief;
  directorLoading: boolean;
  autoAdvance: boolean;
  allowCloudCurator: boolean;
  chosenMoodLine: string;
  onToggleCloudCurator: (allow: boolean) => void;
  onSelectMoodLine: (line: string) => void;
  onFinish: () => void;
  onOpenCuratorModal: () => void;
}

const PREVIEW_FRAMES = [
  { src: resolveAssetUrl('./art/season-spring.webp'), label: '四季画卷' },
  { src: resolveAssetUrl('./art/care-cafe-scene.webp'), label: '偏爱老店' },
  { src: resolveAssetUrl('./art/care-midnight-scene.webp'), label: '最晚那盏灯' },
  { src: resolveAssetUrl('./art/journey-wander-scene.webp'), label: '跨城足迹' },
  { src: resolveAssetUrl('./art/highlight-treat-scene.webp'), label: '高光犒赏' },
];

/**
 * 120Hz GPU-Composited Film Darkroom & AI Ledger Import Developing Ritual:
 * - Animates record counter via rAF directly on a DOM ref (ZERO per-frame React setState!)
 * - Shows 4 concrete agent pipeline stages (dual-source merge -> regex PII shield -> leak audit -> AI director notes)
 * - Streams in the AI Director's personalized opening hook preview as soon as ready
 * - Auto-reveals smoothly in sample mode (or lets user tap "跳过动画 / 立即进入" at any millisecond)
 */
export const ReportDevelopingOverlay: React.FC<ReportDevelopingOverlayProps> = ({
  open,
  mode,
  ledgerLabel,
  analysis,
  curating,
  directorBrief,
  directorLoading,
  autoAdvance,
  chosenMoodLine,
  onSelectMoodLine,
  onFinish,
}) => {
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const counterRef = useRef<HTMLSpanElement | null>(null);
  const finishCalledRef = useRef(false);

  // Smooth 120Hz rAF number counter directly mutating textContent (zero React rerenders per frame)
  useEffect(() => {
    if (!open) return;
    const target = analysis.totalRecords;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      if (counterRef.current) counterRef.current.textContent = String(target);
      return;
    }

    let rafId = 0;
    const durationMs = 1150;
    const startTs = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - startTs) / durationMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      if (counterRef.current) {
        counterRef.current.textContent = String(Math.max(1, Math.round(target * eased)));
      }
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [open, analysis.totalRecords]);

  // 4-step pipeline cadence
  useEffect(() => {
    if (!open) {
      setStep(0);
      setReady(false);
      finishCalledRef.current = false;
      return;
    }
    finishCalledRef.current = false;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setStep(3);
      setReady(true);
      return;
    }

    const t1 = window.setTimeout(() => setStep(1), 420);
    const t2 = window.setTimeout(() => setStep(2), 860);
    const t3 = window.setTimeout(() => {
      setStep(3);
      setReady(true);
    }, 1420);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [open, analysis.totalRecords, ledgerLabel]);

  // Auto-advance smoothly for sample switching so it feels effortless (never traps the user)
  useEffect(() => {
    if (!open || !autoAdvance || !ready) return;
    const waitMs = directorLoading ? 1150 : 620;
    const timer = window.setTimeout(() => {
      if (!finishCalledRef.current) {
        finishCalledRef.current = true;
        onFinish();
      }
    }, waitMs);
    return () => window.clearTimeout(timer);
  }, [open, autoAdvance, ready, directorLoading, onFinish]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finishCalledRef.current = true;
        onFinish();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onFinish]);

  if (!open) return null;

  const yearStr = analysis.dateEnd.slice(0, 4) || String(new Date().getFullYear());
  const isDone = ready && !curating;
  const progressScale = isDone ? 1 : step === 0 ? 0.24 : step === 1 ? 0.54 : step === 2 ? 0.82 : 0.94;
  const dupCount = analysis.practical.duplicateCharges?.length ?? 0;
  const subCount = analysis.subscriptions.length;

  const pipelineItems = [
    {
      done: step >= 1,
      text:
        analysis.practical.wechatCount > 0 && analysis.practical.alipayCount > 0
          ? `合并去重微信 ${analysis.practical.wechatCount} 笔 + 支付宝 ${analysis.practical.alipayCount} 笔`
          : `本地解析共 ${analysis.totalRecords} 笔年度流水`,
    },
    {
      done: step >= 2,
      text: '正则拦截银行卡 / 手机号 / 身份证 / 长订单号',
    },
    {
      done: step >= 3,
      text:
        dupCount > 0
          ? `揪出 ${subCount} 项连续续费、${dupCount} 组疑似扣重与 ${analysis.totalQuietDays} 天留白`
          : `定位偏爱老店、${subCount} 项续费与 ${analysis.totalQuietDays} 天留白`,
    },
    {
      done: step >= 3 && !directorLoading,
      text:
        directorBrief.source === 'cloud'
          ? 'AI 导演已写完专属开场洞察、各幕手记与省心方案'
          : directorLoading
            ? '云端 AI 导演正在撰写专属开场与各幕手记…'
            : '已生成全片导演手记与个性化省心建议',
    },
  ];

  const handleManualFinish = () => {
    finishCalledRef.current = true;
    onFinish();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="年度胶片暗房显影"
      data-testid="report-developing-overlay"
      className="absolute inset-0 z-50 flex flex-col justify-between overflow-hidden bg-[#171310]/97 px-5 pt-5 pb-5 text-[#FFF9EE] backdrop-blur-md"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6BC72]/35 bg-[#E6BC72]/12 px-2.5 py-1 text-[11px] font-medium text-[#FCE8BA]">
          <Film className="h-3.5 w-3.5" strokeWidth={1.9} />
          <span>{ledgerLabel ? `正在显影 · ${ledgerLabel}` : '暗房读账显影'}</span>
        </span>
        <button
          type="button"
          onClick={handleManualFinish}
          className="pressable rounded-full border border-white/16 bg-white/8 px-3 py-1 text-[11.5px] text-[#E4D8C6] hover:bg-white/14 hover:text-white"
        >
          跳过动画
        </button>
      </div>

      {/* Center Developing Stage (balanced vertical rhythm — zero dead top/bottom voids!) */}
      <div className="flex flex-1 flex-col justify-evenly gap-3 py-3">
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-mono-num text-[12px] text-[#E6BC72]">
              已扫描{' '}
              <span ref={counterRef} className="text-[16px] font-bold text-[#FFF8EC]">
                {analysis.totalRecords}
              </span>{' '}
              笔流水 · 跨越 {analysis.spanDays} 天
            </p>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9AF0C8]">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>正则脱敏护航</span>
            </span>
          </div>

          <h2 className="font-brush mt-1.5 text-[27px] leading-[1.2] tracking-[0.04em] text-[#FFF9EE]">
            {isDone ? `${yearStr} 年度放映与 AI 导读已就绪` : `正在替你显影 ${yearStr} 的生活胶片`}
          </h2>

          {/* Composite-only scaleX scanner progress bar */}
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/12">
            <div
              className="h-full w-full origin-left rounded-full bg-[#E6BC72] transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]"
              style={{ transform: `scaleX(${progressScale})` }}
            />
          </div>
        </div>

        {/* Live 3-Column Darkroom Scan Telemetry Strip */}
        <div className="grid grid-cols-3 divide-x divide-white/10 rounded-2xl border border-white/10 bg-[#221B16]/90 py-2.5 text-center">
          <div className="px-2">
            <p className="text-[10.5px] text-[#D2C4B2]">全年总支出</p>
            <p className="font-mono-num mt-0.5 text-[14px] font-bold text-[#FFF8EC]">
              ¥{analysis.practical.totalSpend.toLocaleString()}
            </p>
          </div>
          <div className="px-2">
            <p className="text-[10.5px] text-[#D2C4B2]">检出续费/扣重</p>
            <p className="font-mono-num mt-0.5 text-[14px] font-bold text-[#FCE8BA]">
              {subCount} 续 · {dupCount} 重
            </p>
          </div>
          <div className="px-2">
            <p className="text-[10.5px] text-[#D2C4B2]">建议每周额度</p>
            <p className="font-mono-num mt-0.5 text-[14px] font-bold text-[#9AF0C8]">
              ¥{analysis.practical.budgetPlan.suggestedWeeklyCap}/周
            </p>
          </div>
        </div>

        {/* 4-Stage Real Agent Pipeline Checklist */}
        <ul className="space-y-2 rounded-2xl border border-white/12 bg-[#201A15]/94 px-3.5 py-3 text-[12.5px]">
          {pipelineItems.map((item, idx) => {
            const active = idx === step && !item.done;
            return (
              <li
                key={item.text}
                className={`flex items-center gap-2 transition-opacity duration-200 ${
                  item.done ? 'text-[#F5EBDC] opacity-100' : active ? 'text-[#FCE8BA] opacity-100' : 'text-[#C8B9A6] opacity-75'
                }`}
              >
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                    item.done
                      ? 'bg-[#175B43] text-[#A4F2D0]'
                      : active
                        ? 'border border-[#E6BC72] bg-[#E6BC72]/15 text-[#E6BC72]'
                        : 'border border-white/25 bg-transparent'
                  }`}
                >
                  {item.done ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  )}
                </span>
                <span className="truncate">{item.text}</span>
              </li>
            );
          })}
        </ul>

        {/* 5-Frame Filmstrip Light-Up (high-contrast legible thumbnails & labels!) */}
        <div className="grid grid-cols-5 gap-1.5" aria-label="即将展开的画幕">
          {PREVIEW_FRAMES.map((frame, i) => {
            const lit = isDone || step >= Math.min(3, Math.floor(i / 2) + 1);
            return (
              <div
                key={frame.label}
                className={`relative aspect-[9/12] overflow-hidden rounded-lg border transition-[transform,opacity] duration-300 ${
                  lit
                    ? 'translate-y-0 border-[#E6BC72]/58 opacity-100'
                    : 'translate-y-0.5 border-white/20 opacity-75'
                }`}
              >
                <img src={frame.src} alt={frame.label} className="h-full w-full object-cover brightness-105" />
                <span className="absolute right-0 bottom-0 left-0 bg-[#100C09]/88 py-0.5 text-center text-[10px] font-medium text-[#FFF7EA]">
                  {frame.label}
                </span>
              </div>
            );
          })}
        </div>

        {/* Live AI Director Opening Hook Preview */}
        <div
          className={`rounded-2xl border border-[#E6BC72]/34 bg-[#251E18]/96 px-3.5 py-3 transition-opacity duration-300 ${
            step >= 1 ? 'opacity-100' : 'opacity-80'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] text-[#FCE8BA]">
            <span className="font-semibold">
              {directorBrief.source === 'cloud' ? '云端 AI 导演初读洞察' : '微光 AI 导演初读洞察'}
            </span>
            <span className="font-mono-num text-[#DDD0BE]">{directorBrief.filmTitle}</span>
          </div>
          <p className="mt-1.5 text-[13px] leading-[1.62] text-[#FFF8EC]">
            “{directorBrief.openingHook}”
          </p>
        </div>

        {/* Real-Bill Optional Finale Mood Picker */}
        {mode === 'real' && (
          <div className="rounded-2xl border border-white/10 bg-[#201A15]/80 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-[11px] text-[#E6BC72]">
              <Feather className="h-3 w-3 shrink-0" />
              <span>挑一句印进终幕海报的心境：</span>
            </p>
            <div className="mt-2 flex flex-col gap-1">
              {MOOD_LINE_OPTIONS.map((line) => {
                const active = chosenMoodLine === line;
                return (
                  <button
                    key={line}
                    type="button"
                    onClick={() => onSelectMoodLine(line)}
                    className={`pressable font-hand flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[13px] transition-colors ${
                      active
                        ? 'border-[#E6BC72] bg-[#E6BC72]/16 text-[#FFF9EE]'
                        : 'border-white/10 bg-white/[0.02] text-[#D7C9B5] hover:border-[#E6BC72]/40'
                    }`}
                  >
                    <span>「{line}」</span>
                    {active && <Check className="h-3 w-3 shrink-0 text-[#E6BC72]" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Footer Enter CTA */}
      <button
        type="button"
        onClick={handleManualFinish}
        className={`pressable flex w-full items-center justify-center gap-2 rounded-full py-3 text-[13.5px] font-semibold transition-colors ${
          isDone
            ? 'bg-[#E6BC72] text-[#1A1106] hover:bg-[#F4D699]'
            : 'border border-[#E6BC72]/45 bg-[#E6BC72]/14 text-[#E6BC72] hover:bg-[#E6BC72]/24'
        }`}
      >
        <span>
          {isDone
            ? autoAdvance
              ? '显影完成 · 立即展开封面'
              : `拉开 ${yearStr} 年度放映帷幕`
            : '正在显影 · 立即进入'}
        </span>
      </button>
    </div>
  );
};
