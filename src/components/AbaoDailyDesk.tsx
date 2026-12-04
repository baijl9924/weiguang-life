import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Feather,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { LifeAnalysis, RecurringSubscription } from '../types';
import { parseNaturalQuickInput } from '../engine/aiCompanion';
import { buildUnsubscribeGuide } from '../engine/actionGuides';

export interface DailyQuickEntry {
  id: string;
  createdAt: string; // HH:mm
  date: string; // YYYY-MM-DD
  kind: 'spend' | 'glimmer';
  label: string;
  amount: number;
  rawText: string;
}

interface AbaoDailyDeskProps {
  open: boolean;
  analysis: LifeAnalysis;
  weeklyBudgetCap: number;
  dailyEntries: DailyQuickEntry[];
  markedSubs: Record<string, boolean>;
  onClose: () => void;
  onChangeWeeklyCap: (nextCap: number) => void;
  onAddQuickSentence: (sentence: string) => void;
  onRemoveEntry: (id: string) => void;
  onToggleMarkSub: (subId: string) => void;
  onOpenUnsubscribeGuide?: (sub: RecurringSubscription) => void;
  onDownloadSubsIcs: () => void;
  onOpenPayloadPreview: () => void;
}

const DAILY_QUICK_PRESETS = [
  '午饭吃砂锅米线花了 26 元',
  '楼下买了杯冰美式 18 块',
  '今晚自己在家煮了热汤，零消费',
] as const;

/**
 * Alipay "Abao" Daily Light Companion Desk ("阿宝日常护航"):
 * Turns Weiguang from a once-a-year H5 report into a weekly/daily habit loop:
 * 1. Real-time Weekly Free-Budget Progress Bar (live-deducted as user logs spend)
 * 2. One-sentence natural quick log (spend OR ¥0 glimmer) with instant undo
 * 3. Upcoming auto-renewal countdown guard + .ics reminder export
 */
export const AbaoDailyDesk: React.FC<AbaoDailyDeskProps> = ({
  open,
  analysis,
  weeklyBudgetCap,
  dailyEntries,
  markedSubs,
  onClose,
  onChangeWeeklyCap,
  onAddQuickSentence,
  onRemoveEntry,
  onToggleMarkSub,
  onOpenUnsubscribeGuide,
  onDownloadSubsIcs,
  onOpenPayloadPreview,
}) => {
  const [input, setInput] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const weeklySpent = useMemo(
    () =>
      dailyEntries
        .filter((e) => e.kind === 'spend')
        .reduce((sum, e) => sum + e.amount, 0),
    [dailyEntries]
  );

  const safeCap = Math.max(80, weeklyBudgetCap);
  const remaining = safeCap - weeklySpent;
  const ratio = Math.min(1, weeklySpent / safeCap);
  const isOver = remaining < 0;
  const isTight = !isOver && ratio >= 0.78;

  // Days left in current week (Mon..Sun)
  const daysLeftThisWeek = useMemo(() => {
    const dow = new Date().getDay(); // 0=Sun..6=Sat
    return dow === 0 ? 1 : 8 - dow;
  }, []);
  const dailySafeAllowance = Math.max(0, Math.floor(remaining / Math.max(1, daysLeftThisWeek)));

  // Upcoming recurring renewals sorted soonest-first
  const upcomingSubs = useMemo(() => {
    const todayMs = Date.now();
    return analysis.subscriptions
      .map((sub) => {
        const ts = Date.parse(`${sub.nextEstimatedDate}T09:00:00`);
        const diffDays = Number.isFinite(ts)
          ? Math.max(1, Math.ceil((ts - todayMs) / 86_400_000))
          : 14;
        return { ...sub, daysUntil: Math.min(diffDays, 31) };
      })
      .sort((a, b) => a.daysUntil - b.daysUntil);
  }, [analysis.subscriptions]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = input.trim();
    if (!clean) return;
    onAddQuickSentence(clean);
    setInput('');
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="阿宝日常轻护航工作台"
      data-testid="abao-daily-desk"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0B0907]/78 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-[468px] flex-col overflow-hidden rounded-t-[26px] border border-[#E6BC72]/32 bg-[#171310] text-[#FFF8EC] shadow-[0_36px_96px_-18px_rgba(0,0,0,0.88)] sm:rounded-[26px]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#175B43] text-[#D8FFF0]">
                <Feather className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <h2 className="font-cinema text-[15.5px] font-semibold text-[#FFF9EE]">
                  阿宝日常轻护航 · 每周预算与随手记
                </h2>
                <p className="text-[11px] text-[#C8B9A6]">
                  不止年底看一次，平时下班也能一句话记账与盯续费
                </p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭阿宝日常护航"
            className="pressable rounded-full p-1.5 text-[#D8CBB8] hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4">
          {/* Module 1: Real-Time Weekly Free-Budget Progress Guard */}
          <div
            data-testid="weekly-budget-guard"
            className="rounded-2xl border border-[#E6BC72]/28 bg-[#211B16] p-4"
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[12px] font-semibold text-[#FCE8BA]">
                本周自由预算实时进度
              </span>
              <div className="flex items-center gap-1">
                {[
                  Math.max(100, Math.round((safeCap - 30) / 10) * 10),
                  safeCap,
                  Math.round((safeCap + 40) / 10) * 10,
                ]
                  .filter((v, i, arr) => arr.indexOf(v) === i)
                  .map((capVal) => (
                    <button
                      key={capVal}
                      type="button"
                      onClick={() => onChangeWeeklyCap(capVal)}
                      className={`pressable font-mono-num rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                        capVal === safeCap
                          ? 'border-[#E6BC72] bg-[#E6BC72]/20 text-[#FCE8BA]'
                          : 'border-white/14 bg-white/4 text-[#C8B9A6] hover:text-white'
                      }`}
                    >
                      ¥{capVal}
                    </button>
                  ))}
              </div>
            </div>

            <div className="mt-2.5 flex items-baseline justify-between gap-2">
              <div>
                <p className="text-[11px] text-[#C8B9A6]">
                  {isOver ? '本周已超出额度' : '本周剩余可用'}
                </p>
                <p
                  className={`font-marquee tabular-nums text-[34px] leading-none font-semibold ${
                    isOver ? 'text-[#F48453]' : isTight ? 'text-[#E6BC72]' : 'text-[#8DE0BC]'
                  }`}
                >
                  {isOver ? `-¥${Math.abs(remaining).toFixed(0)}` : `¥${remaining.toFixed(0)}`}
                </p>
              </div>
              <div className="text-right font-mono-num">
                <p className="text-[11px] text-[#C8B9A6]">
                  已花 ¥{weeklySpent.toFixed(0)} / ¥{safeCap}
                </p>
                <p className="mt-1 text-[11px] text-[#E6BC72]">
                  {isOver
                    ? '明天尽量在家做饭缓冲一下'
                    : `未来 ${daysLeftThisWeek} 天日均可用 ¥${dailySafeAllowance}`}
                </p>
              </div>
            </div>

            {/* 120Hz composite-only scaleX bar */}
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full w-full origin-left rounded-full transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                  isOver ? 'bg-[#D9534F]' : isTight ? 'bg-[#E6BC72]' : 'bg-[#43C59E]'
                }`}
                style={{ transform: `scaleX(${Math.max(0.03, ratio)})` }}
              />
            </div>

            {/* 80% Overspend Early-Warning Trigger + Recent Monthly Light Recap Strip */}
            {(isOver || isTight) && (
              <p className="mt-2 rounded-lg border border-[#F48453]/35 bg-[#F48453]/12 px-2.5 py-1.5 text-[11px] font-medium text-[#FFD9C4]">
                {isOver
                  ? '阿宝超支护航已触发：建议明后两天优先在家就餐，下周一自动重置自由额度。'
                  : '阿宝 80% 预警触发：本周额度接近尾声，喝咖啡与外食可稍微放慢半拍。'}
              </p>
            )}
            {analysis.practical.monthlyTotals.length > 0 && (
              <div className="mt-3 grid grid-cols-3 divide-x divide-white/10 rounded-xl bg-[#16120F] py-2 text-center">
                <div className="px-1.5">
                  <p className="text-[10px] text-[#D2C4B2]">最近月支出</p>
                  <p className="font-mono-num mt-0.5 text-[12px] font-semibold text-[#FFF8EC]">
                    ¥{(analysis.practical.monthlyTotals[analysis.practical.monthlyTotals.length - 1]?.total ?? 0).toLocaleString()}
                  </p>
                </div>
                <div className="px-1.5">
                  <p className="text-[10px] text-[#D2C4B2]">距下笔续费</p>
                  <p className="font-mono-num mt-0.5 text-[12px] font-semibold text-[#FCE8BA]">
                    {upcomingSubs[0] ? `${upcomingSubs[0].daysUntil} 天` : '暂无'}
                  </p>
                </div>
                <div className="px-1.5">
                  <p className="text-[10px] text-[#D2C4B2]">月均无痛省</p>
                  <p className="font-mono-num mt-0.5 text-[12px] font-semibold text-[#8DE0BC]">
                    ¥{analysis.practical.budgetPlan.reclaimableMonthly}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Module 2: One-Sentence Daily Quick Log (Live deducts weekly budget!) */}
          <div className="rounded-2xl border border-white/12 bg-[#1D1712] p-4">
            <p className="text-[12px] font-semibold text-[#FFF8EC]">
              一句话随手记（自动扣减本周额度 / ¥0 记为留白微光）
            </p>
            <form onSubmit={handleSubmit} className="mt-2.5 flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="如：午饭吃牛肉面 26 块，或 晚霞很美"
                aria-label="一句话随手记账或记微光"
                className="flex-1 rounded-xl border border-white/16 bg-[#130F0C] px-3 py-2 text-[13px] text-[#FFF8EC] placeholder:text-[#9E8F7D] focus:border-[#E6BC72] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!input.trim()}
                aria-label="记一笔"
                className="pressable inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-xl bg-[#E6BC72] px-3 text-[12px] font-semibold text-[#1A1106] hover:bg-[#F3D598] disabled:opacity-45"
              >
                <Send className="h-3.5 w-3.5" />
                <span>记下</span>
              </button>
            </form>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {DAILY_QUICK_PRESETS.map((preset) => {
                const preview = parseNaturalQuickInput(preset);
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onAddQuickSentence(preset)}
                    className="pressable inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] text-[#DDD0BE] hover:border-[#E6BC72]/50 hover:text-[#FCE8BA]"
                  >
                    <Plus className="h-3 w-3 text-[#E6BC72]" />
                    <span>
                      {preview.kind === 'spend'
                        ? `${preview.merchant} ¥${preview.amount}`
                        : '今晚在家做饭 ¥0'}
                    </span>
                  </button>
                );
              })}
            </div>

            {dailyEntries.length > 0 && (
              <ul className="mt-3 divide-y divide-white/8 border-t border-white/10 pt-2">
                {dailyEntries.slice(0, 5).map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-2 py-2 text-[12px]"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-medium text-[#FFF8EC]">{entry.label}</span>
                      <span className="font-mono-num ml-2 text-[10.5px] text-[#AFA08D]">
                        {entry.date.slice(5)} {entry.createdAt}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`font-mono-num font-semibold ${
                          entry.kind === 'spend' ? 'text-[#FCE8BA]' : 'text-[#8DE0BC]'
                        }`}
                      >
                        {entry.kind === 'spend' ? `-¥${entry.amount.toFixed(0)}` : '¥0 微光'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveEntry(entry.id)}
                        aria-label={`撤销 ${entry.label}`}
                        className="pressable rounded-full p-1 text-[#AFA08D] hover:bg-white/10 hover:text-[#F48453]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Module 3: Upcoming Auto-Renewal Countdown Guard */}
          <div className="rounded-2xl border border-white/12 bg-[#1D1712] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#FFF8EC]">
                <Clock className="h-3.5 w-3.5 text-[#E6BC72]" />
                <span>近期自动续费扣款预警（{upcomingSubs.length} 项）</span>
              </span>
              {upcomingSubs.length > 0 && (
                <button
                  type="button"
                  onClick={onDownloadSubsIcs}
                  className="pressable inline-flex items-center gap-1 rounded-full border border-[#E6BC72]/42 bg-[#E6BC72]/12 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#FCE8BA] hover:bg-[#E6BC72] hover:text-[#1A1106]"
                >
                  <CalendarPlus className="h-3 w-3" />
                  <span>导入手机日历 .ics</span>
                </button>
              )}
            </div>

            {upcomingSubs.length > 0 ? (
              <div className="mt-2.5 divide-y divide-white/8">
                {upcomingSubs.slice(0, 4).map((sub) => {
                  const marked = Boolean(markedSubs[sub.id]);
                  const guide = buildUnsubscribeGuide(sub);
                  return (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-2 py-2 first:pt-1 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12.5px] font-medium text-[#FFF8EC]">
                          {sub.name}
                        </p>
                        <p className="font-mono-num text-[10.5px] text-[#D2C4B2]">
                          约 {sub.daysUntil} 天后（{sub.nextEstimatedDate.slice(5)}）扣 ¥{sub.avgAmount.toFixed(0)} · {guide.platformLabel}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenUnsubscribeGuide?.(sub)}
                          title={guide.shortPath}
                          className="pressable inline-flex items-center rounded-full border border-[#E6BC72]/45 bg-[#E6BC72]/12 px-2 py-1 text-[10px] font-semibold text-[#FCE8BA] hover:bg-[#E6BC72] hover:text-[#1A1106]"
                        >
                          {guide.deeplinkLabel}
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleMarkSub(sub.id)}
                          className={`pressable inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold ${
                            marked
                              ? 'bg-[#175B43] text-[#E6FFF5]'
                              : 'border border-white/16 bg-white/5 text-[#DDD0BE] hover:border-[#E6BC72]/55 hover:text-[#FCE8BA]'
                          }`}
                        >
                          {marked ? <CheckCircle2 className="h-3 w-3" /> : <Check className="h-3 w-3" />}
                          <span>{marked ? '已入止损' : '止损'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-2 text-[12px] text-[#C8B9A6]">
                当前账单没有检测到隐形连续月扣，非常清爽。
              </p>
            )}
          </div>
        </div>

        {/* Footer Privacy Transparency & Open-Agent Manifest Shortcut */}
        <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#130F0C] px-5 py-3 text-[11px]">
          <a
            href="./api/abao/manifest"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#D2C4B2] underline underline-offset-2 hover:text-[#FCE8BA]"
          >
            阿宝开放技能协议 JSON
          </a>
          <button
            type="button"
            onClick={onOpenPayloadPreview}
            className="pressable inline-flex items-center gap-1 font-semibold text-[#8DE0BC] hover:underline"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>查看发给 AI 的内容</span>
          </button>
        </div>
      </div>
    </div>
  );
};
