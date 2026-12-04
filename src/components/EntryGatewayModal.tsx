import React, { useEffect } from 'react';
import { ChevronRight, Film, ShieldCheck, Upload, X } from 'lucide-react';
import type { SamplePersonaId } from '../types';
import {
  getSamplePersonaPreviewStats,
  SAMPLE_PERSONAS,
} from '../data/sampleLedger';

interface EntryGatewayModalProps {
  open: boolean;
  activePersona: SamplePersonaId;
  onSelectPersona: (persona: SamplePersonaId) => void;
  onChooseOwnImport: () => void;
  onOpenPayloadPreview?: () => void;
  onDismiss: () => void;
}

/**
 * Opening Cinema Ticket Selector ("入场选片台"):
 * Gives first-time visitors & contest judges an unmistakable, zero-friction choice:
 * pick any of the 5 richly crafted 2026 Chinese life ledgers to experience with
 * full developing animation & Cloud AI Director analysis, OR jump straight into
 * dual-source WeChat + Alipay real-bill import.
 */
export const EntryGatewayModal: React.FC<EntryGatewayModalProps> = ({
  open,
  activePersona,
  onSelectPersona,
  onChooseOwnImport,
  onOpenPayloadPreview,
  onDismiss,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onDismiss]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="选择体验样本或导入自己的账单"
      data-testid="entry-gateway-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0907]/84 p-3 backdrop-blur-md sm:p-5"
    >
      <div className="relative flex max-h-[92dvh] w-full max-w-[820px] flex-col overflow-hidden rounded-[26px] border border-[#E6BC72]/28 bg-[#171310] text-[#FFF8EC] shadow-[0_36px_96px_-18px_rgba(0,0,0,0.88)]">
        {/* Subtle Editorial Top Film Strip Accent */}
        <div
          aria-hidden="true"
          className="h-[3px] w-full"
          style={{
            background:
              'linear-gradient(90deg, rgba(183,38,33,0.9) 0%, rgba(230,188,114,0.95) 52%, rgba(23,91,67,0.85) 100%)',
          }}
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4 sm:px-7 sm:py-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6BC72]/35 bg-[#E6BC72]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#FCE8BA]">
                <Film className="h-3 w-3" />
                <span>微光慢账 · 2026 年度生活放映</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-[#8DE0BC]">
                <ShieldCheck className="h-3 w-3" />
                <span>原件仅存本地 · 正则挡敏感号，AI 深度总结</span>
              </span>
            </div>
            <h1 className="font-brush mt-2 text-[24px] leading-tight tracking-[0.04em] text-[#FFF9EE] sm:text-[29px]">
              想先试映哪一本人生账本，还是导入你自己的？
            </h1>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="跳过选片台直接看默认报告"
            className="pressable inline-flex shrink-0 items-center gap-1 rounded-full border border-white/15 bg-white/6 px-3 py-1.5 text-[11.5px] text-[#DFD2C0] hover:border-[#E6BC72]/45 hover:bg-white/12 hover:text-white"
          >
            <span className="hidden sm:inline">先看默认报告</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Scrollable 6-Card Balanced Showcase (5 Rich Personas + 1 Own-Bill Import Card) */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-7 sm:py-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {/* Primary Own-Bill Import Card: first on mobile for instant access, 6th slot on desktop to complete 3x2 grid */}
            <button
              type="button"
              onClick={onChooseOwnImport}
              data-testid="gateway-import-own"
              className="pressable group order-first flex flex-col justify-between rounded-2xl border border-dashed border-[#E6BC72]/58 bg-[linear-gradient(155deg,rgba(183,38,33,0.22)_0%,rgba(34,26,20,0.96)_62%)] p-4 text-left transition-colors hover:border-[#FCE8BA] hover:bg-[linear-gradient(155deg,rgba(183,38,33,0.3)_0%,rgba(42,32,24,0.98)_62%)] sm:order-last"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#B72621] text-[#FFF8EC] shadow-[0_8px_20px_-6px_rgba(183,38,33,0.65)]">
                    <Upload className="h-4 w-4" strokeWidth={2.2} />
                  </span>
                  <span className="rounded-full border border-[#E6BC72]/40 bg-[#E6BC72]/14 px-2 py-0.5 text-[10.5px] font-semibold text-[#FCE8BA]">
                    真实账单
                  </span>
                </div>

                <h2 className="mt-3 text-[16px] font-semibold text-[#FFF9EE]">
                  导入我的微信 / 支付宝账单
                </h2>
                <p className="mt-1.5 text-[12.5px] leading-[1.6] text-[#EDE1CF]">
                  支持微信 .xlsx + 支付宝 .csv 双源合并，也可直接粘贴账单文字零门槛体检；正则挡敏感号后由 AI 写专属手记。
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/12 pt-3">
                <span className="truncate text-[11px] text-[#DDD0BE]">双账单 · 粘贴即析 · 0落库</span>
                <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full bg-[#E6BC72] px-3 py-1 text-[11.5px] font-semibold text-[#1A1106] transition-transform duration-150 group-hover:translate-x-0.5">
                  <span>去导入</span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                </span>
              </div>
            </button>

            {/* 5 Richly Crafted Life Personas */}
            {SAMPLE_PERSONAS.map((p) => {
              const stats = getSamplePersonaPreviewStats(p.id);
              const isCurrent = p.id === activePersona;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectPersona(p.id)}
                  data-testid={`gateway-persona-${p.id}`}
                  className={`pressable group flex flex-col justify-between rounded-2xl border p-4 text-left transition-colors ${
                    isCurrent
                      ? 'border-[#E6BC72]/65 bg-[#241D17]'
                      : 'border-white/12 bg-[#1E1813] hover:border-[#E6BC72]/48 hover:bg-[#251E18]'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="inline-block h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: p.accentHex }}
                          />
                          <h2 className="truncate text-[15.5px] font-semibold text-[#FFF9EE]">
                            {p.label}
                          </h2>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#C8B9A6]">
                          {p.city} · {p.roleTag}
                        </p>
                      </div>
                      <span className="font-mono-num shrink-0 rounded-lg border border-white/10 bg-[#14100D] px-2 py-1 text-[11.5px] font-semibold text-[#FCE8BA]">
                        ¥{stats.totalSpend.toLocaleString()}
                      </span>
                    </div>

                    <p className="mt-2.5 text-[13px] leading-[1.6] text-[#EFE4D4]">
                      {p.storyHook}
                    </p>
                  </div>

                  <div className="mt-3 space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      <span className="font-mono-num rounded-md bg-white/[0.08] px-2 py-0.5 text-[11px] text-[#E4D8C6]">
                        微信 {stats.wechatCount} + 支付宝 {stats.alipayCount} 笔
                      </span>
                      <span className="rounded-md bg-white/[0.08] px-2 py-0.5 text-[11px] text-[#EDE1CF]">
                        {p.highlights[1]}
                      </span>
                    </div>

                    <div className="flex items-center justify-between border-t border-white/10 pt-2.5 text-[12px]">
                      <span className="text-[#D2C4B2]">{p.highlights[2]}</span>
                      <span className="inline-flex items-center gap-0.5 font-semibold text-[#FCE8BA] transition-transform duration-150 group-hover:translate-x-0.5">
                        <span>显影试映</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer subtle hint + Verifiable AI Privacy Preview */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/12 bg-[#130F0C] px-5 py-3 text-[12px] text-[#E5D9C8] sm:px-7">
          <span>免注册开箱即用 · 支持年度放映与阿宝日常周度护航</span>
          <div className="flex items-center gap-3.5">
            {onOpenPayloadPreview && (
              <button
                type="button"
                onClick={onOpenPayloadPreview}
                className="pressable inline-flex items-center gap-1 font-semibold text-[#9AF0C8] hover:underline"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>亲眼查看发给 AI 的内容</span>
              </button>
            )}
            <span className="hidden font-mono-num text-[#E5D9C8] sm:inline">5 套厚重样本 · 双源合并</span>
          </div>
        </div>
      </div>
    </div>
  );
};
