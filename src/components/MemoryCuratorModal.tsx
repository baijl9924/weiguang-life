import React, { useEffect } from 'react';
import { RefreshCw, RotateCcw, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import type { MemoryCurationReport } from '../types';

interface MemoryCuratorModalProps {
  open: boolean;
  report: MemoryCurationReport | null;
  restoredMerchants: Record<string, boolean>;
  curating: boolean;
  onToggleRestore: (merchant: string) => void;
  onRerunCloudAi: () => void;
  onClose: () => void;
}

export const MemoryCuratorModal: React.FC<MemoryCuratorModalProps> = ({
  open,
  report,
  restoredMerchants,
  curating,
  onToggleRestore,
  onRerunCloudAi,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const items = report?.excluded ?? [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="回忆杀审片滤镜"
      className="fixed inset-0 z-[60] flex items-end justify-center bg-[#0C0907]/76 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[82dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-t-3xl border border-[#E6BC72]/24 bg-[#1D1712] text-[#FFF9EE] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] text-[#E6BC72]">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>
                {report?.usedCloudAi
                  ? `云端脱敏主编（${report.model || '审片'}）已筛查`
                  : '本地规则已筛查'}
              </span>
            </p>
            <h2 className="font-brush mt-1 text-[20px] leading-snug text-[#FFF9EE]">
              回忆杀避雷单 · 审片滤镜
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭审片滤镜"
            className="pressable rounded-full p-1.5 text-[#BEB09B] hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          <div className="rounded-xl border border-[#86D2A8]/25 bg-[#86D2A8]/8 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[#D8F3E4]">
            <p className="flex items-center gap-1.5 font-medium">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>只移出温情回忆画面，账单统计 100% 完整保留</span>
            </p>
            <p className="mt-1 opacity-85">
              审片仅向云端发送脱敏后的候选商户名，绝不上传金额、日期与完整流水；被过滤项在「全账单查账台」中仍可随时查账核对。
            </p>
          </div>

          {report?.curatorSummary && (
            <p className="font-hand rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-[14px] leading-[1.6] text-[#FCE8BA]">
              “{report.curatorSummary}”
            </p>
          )}

          {items.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-[#BEB09B]">
              当前账单里没有需要规避的扫兴商户，全部都很温暖。
            </p>
          ) : (
            <div className="space-y-2">
              {items.map((item) => {
                const isRestored = Boolean(restoredMerchants[item.merchant]);
                return (
                  <div
                    key={item.merchant}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                      isRestored
                        ? 'border-[#FCE8BA]/35 bg-[#FCE8BA]/8'
                        : 'border-white/10 bg-white/[0.03]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`truncate text-[13px] font-medium ${
                            isRestored ? 'text-[#FFF9EE]' : 'text-[#E4D8C6] line-through opacity-80'
                          }`}
                        >
                          {item.merchant}
                        </span>
                        <span className="shrink-0 rounded-full bg-white/10 px-1.5 py-0.5 text-[9.5px] text-[#FCE8BA]">
                          {item.source === 'cloud-ai' ? '云端 AI' : '规则'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-[#BEB09B]">
                        {isRestored ? '已由你手动放回回忆杀候选' : item.reason}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleRestore(item.merchant)}
                      className={`pressable inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] ${
                        isRestored
                          ? 'border-white/20 bg-white/8 text-[#E4D8C6] hover:bg-white/16'
                          : 'border-[#FCE8BA]/45 bg-[#FCE8BA]/14 text-[#FCE8BA] hover:bg-[#FCE8BA] hover:text-[#1A1106]'
                      }`}
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>{isRestored ? '再次隐藏' : '放回回忆杀'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-white/10 px-5 py-3.5">
          <button
            type="button"
            disabled={curating}
            onClick={onRerunCloudAi}
            className="pressable inline-flex items-center gap-1.5 rounded-full border border-white/16 bg-white/8 px-3.5 py-1.5 text-[12px] text-[#E4D8C6] hover:bg-white/14 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${curating ? 'animate-spin' : ''}`} />
            <span>{curating ? '云端 AI 审片中…' : '请云端 AI 再看一遍'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="pressable rounded-full bg-[#FCE8BA] px-4 py-1.5 text-[12px] font-semibold text-[#1A1106] hover:bg-white"
          >
            确认并返回
          </button>
        </div>
      </div>
    </div>
  );
};
