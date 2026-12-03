import React, { useEffect, useState } from 'react';
import { Star, Sun, X } from 'lucide-react';
import type { LifeAnalysis, SeasonId } from '../types';
import { SEASON_META, SEASON_ORDER } from '../data/sampleLedger';

interface SeasonLedgerSheetProps {
  open: boolean;
  analysis: LifeAnalysis;
  activeSeason: SeasonId;
  onSelectSeason: (season: SeasonId) => void;
  onToggleManualFirst: (recordId: string) => void;
  onClose: () => void;
}

export const SeasonLedgerSheet: React.FC<SeasonLedgerSheetProps> = ({
  open,
  analysis,
  activeSeason,
  onSelectSeason,
  onToggleManualFirst,
  onClose,
}) => {
  const chapter = analysis.seasons[activeSeason];
  const [visibleLimit, setVisibleLimit] = useState(40);

  useEffect(() => {
    setVisibleLimit(40);
  }, [activeSeason, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <div data-open={open} className="drawer-root fixed inset-0 z-50" aria-hidden={!open}>
      <div
        data-open={open}
        onClick={onClose}
        className="drawer-backdrop fixed inset-0 bg-[#06040D]/72 backdrop-blur-xs"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="四季完整手账明细"
        data-open={open}
        className="drawer-panel fixed right-0 bottom-0 flex max-h-[86dvh] w-full flex-col rounded-t-2xl border-t border-[var(--gold-hairline-strong)] bg-[#140E22]/96 text-[var(--ink-primary)] backdrop-blur-xl sm:top-0 sm:max-h-none sm:max-w-[500px] sm:rounded-none sm:border-t-0 sm:border-l"
      >
        <div className="flex items-center justify-between border-b border-[var(--gold-hairline)] px-6 py-4">
          <h2 className="font-editorial text-lg font-semibold text-[#FCE8BA]">
            {chapter.meta.shortTitle} · 完整手账
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭手账明细"
            className="pressable rounded-full p-1.5 text-[var(--ink-secondary)] hover:bg-white/10 hover:text-[#FCE8BA]"
          >
            <X className="h-4 w-4" strokeWidth={1.8} />
          </button>
        </div>

        <div className="flex items-center gap-1.5 border-b border-white/10 px-6 py-3">
          {SEASON_ORDER.map((sid) => {
            const active = sid === activeSeason;
            return (
              <button
                key={sid}
                type="button"
                onClick={() => onSelectSeason(sid)}
                className={`pressable rounded-full px-3.5 py-1 text-xs font-medium ${
                  active
                    ? 'bg-[#FCE8BA] text-[#1A1106]'
                    : 'bg-white/8 text-[var(--ink-secondary)] hover:text-white'
                }`}
              >
                {SEASON_META[sid].name} · {analysis.seasons[sid].recordCount}
              </button>
            );
          })}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-6 py-5">
          {chapter.quietDayCount > 0 && (
            <div className="flex items-center justify-between text-[11.5px] text-[#FCE8BA]/82">
              <span>本季共 {chapter.quietDayCount} 天零消费留白</span>
              {chapter.quietDayCount > chapter.quietDays.length && (
                <span className="opacity-75">精选 {chapter.quietDays.length} 帧记忆</span>
              )}
            </div>
          )}
          {chapter.quietDays.map((q) => (
            <div
              key={q.date}
              className="rounded-xl border border-dashed border-[#FCE8BA]/40 bg-[#6D1B30]/35 px-4 py-3.5"
            >
              <div className="flex items-center justify-between text-xs text-[#FCE8BA]">
                <span className="inline-flex items-center gap-1.5">
                  <Sun className="h-3.5 w-3.5" strokeWidth={1.8} />
                  <span className="font-mono-num">{q.date.slice(5).replace('-', '.')}</span>
                  <span>· 零消费安静日</span>
                </span>
                <span className="font-mono-num">¥0.00</span>
              </div>
              <p className="font-editorial mt-2 text-[14.5px] leading-[1.7] text-[#FFF8EA]">
                “{q.customText || q.perhapsText}”
              </p>
            </div>
          ))}

          {chapter.highlights.slice(0, visibleLimit).map((r) => (
            <div
              key={r.id}
              className="rounded-xl border border-white/12 bg-white/5 px-4 py-3.5"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono-num text-xs text-[#FCE8BA]">
                  {r.date.slice(5).replace('-', '.')} {r.time} · {r.category}
                </span>
                <span className="font-mono-num text-sm font-semibold text-white">
                  ¥{r.amount.toFixed(2)}
                </span>
              </div>
              <div className="mt-1.5 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-editorial truncate text-[16px] font-semibold text-[#FFF8EA]">
                    {r.merchantNormalized}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[var(--ink-secondary)]">{r.item}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleManualFirst(r.id)}
                  className={`pressable inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] ${
                    r.manualFirst
                      ? 'bg-[#FCE8BA]/22 text-[#FCE8BA]'
                      : 'bg-white/8 text-[var(--ink-secondary)] hover:text-[#FCE8BA]'
                  }`}
                >
                  <Star
                    className="h-3 w-3"
                    strokeWidth={1.7}
                    fill={r.manualFirst ? 'currentColor' : 'none'}
                  />
                  <span>{r.manualFirst ? '已记初遇' : '记为初遇'}</span>
                </button>
              </div>
            </div>
          ))}

          {chapter.highlights.length > visibleLimit && (
            <button
              type="button"
              onClick={() => setVisibleLimit((n) => n + 60)}
              className="pressable w-full rounded-xl border border-[#FCE8BA]/35 bg-white/6 py-2.5 text-xs font-medium text-[#FCE8BA] hover:bg-white/12"
            >
              展开更多记录（还有 {chapter.highlights.length - visibleLimit} 笔）
            </button>
          )}

          {chapter.glimmers.map((g) => (
            <div
              key={g.id}
              className="rounded-xl border border-[#FCE8BA]/35 bg-[#FCE8BA]/10 px-4 py-3.5"
            >
              <div className="flex items-baseline justify-between text-xs text-[#FCE8BA]">
                <span className="font-mono-num">
                  {g.date.slice(5).replace('-', '.')} · {g.tag}
                </span>
                <span className="font-mono-num">¥0.00</span>
              </div>
              <p className="font-editorial mt-1.5 text-[15px] text-[#FFF8EA]">{g.text}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
