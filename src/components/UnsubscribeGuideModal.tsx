import React, { useEffect, useState } from 'react';
import {
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Smartphone,
  X,
} from 'lucide-react';
import type { RecurringSubscription } from '../types';
import { buildUnsubscribeGuide } from '../engine/actionGuides';

interface UnsubscribeGuideModalProps {
  subscription: RecurringSubscription | null;
  isResolved: boolean;
  onClose: () => void;
  onToggleResolved: (subId: string, subName?: string) => void;
  onDownloadSubsIcs: () => void;
  onNotify: (msg: string) => void;
}

/**
 * Interactive Alipay / WeChat Unsubscribe Guide Modal:
 * Solves desktop browsers silently ignoring custom `alipays://` & `weixin://` URL schemes!
 * Gives users an immediate 3-step visual guide, 1-click copy, mobile App launcher (when on mobile),
 * .ics renewal reminder export, and 1-click "我已退订" status backfill.
 */
export const UnsubscribeGuideModal: React.FC<UnsubscribeGuideModalProps> = ({
  subscription,
  isResolved,
  onClose,
  onToggleResolved,
  onDownloadSubsIcs,
  onNotify,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!subscription) return;
    setCopied(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [subscription, onClose]);

  if (!subscription) return null;

  const guide = buildUnsubscribeGuide(subscription);
  const isMobileUa =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(navigator.userAgent);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(guide.copyText);
      setCopied(true);
      onNotify(`已复制「${subscription.name}」${guide.platformLabel}退订步骤，可直接粘到微信/备忘录`);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      onNotify('当前浏览器限制了剪贴板权限，请按弹窗内 3 步手动操作');
    }
  };

  const handleTryOpenApp = () => {
    window.location.href = guide.deeplinkUrl;
    onNotify(`正在尝试唤起手机${guide.platformLabel}；如未跳转请按上方 3 步操作`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${subscription.name} 退订引导`}
      data-testid="unsubscribe-guide-modal"
      className="fixed inset-0 z-[60] flex items-end justify-center bg-[#0B0907]/78 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] overflow-hidden rounded-t-[26px] border border-[#E6BC72]/35 bg-[#191512] text-[#FFF8EC] shadow-[0_36px_96px_-18px_rgba(0,0,0,0.9)] sm:rounded-[26px]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="rounded-full border border-[#8DE0BC]/40 bg-[#175B43]/35 px-2 py-0.5 text-[10.5px] font-semibold text-[#9AF0C8]">
                {guide.platformLabel}自动扣费退订引导
              </span>
              {isResolved && (
                <span className="rounded-full bg-[#175B43] px-2 py-0.5 text-[10.5px] font-semibold text-white">
                  已标记退订
                </span>
              )}
            </div>
            <h2 className="font-cinema mt-1.5 truncate text-[17px] font-semibold text-[#FFF9EE]">
              关闭「{subscription.name}」
            </h2>
            <p className="font-mono-num mt-0.5 text-[11.5px] text-[#D2C4B2]">
              ¥{subscription.avgAmount.toFixed(2)}/月 · 连续 {subscription.occurrences} 个月 · 年计约 ¥
              {subscription.annualEstimate} · 下次约 {subscription.nextEstimatedDate.slice(5)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭退订引导弹窗"
            className="pressable rounded-full p-1.5 text-[#D8CBB8] hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-3.5 px-5 py-4">
          {/* Device-Honest Banner */}
          <div className="flex items-start gap-2.5 rounded-2xl border border-[#E6BC72]/28 bg-[#241D17] px-3.5 py-2.5 text-[12px] leading-[1.6] text-[#EFE4D4]">
            <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#E6BC72]" />
            <span>
              {isMobileUa ? (
                <>
                  点击下方按钮可尝试直接唤起手机 <strong>{guide.platformLabel}</strong>；如被浏览器拦截，照下方 3 步 15 秒即可关掉。
                </>
              ) : (
                <>
                  当前是电脑浏览器，无法直接拉起手机 App。请拿起手机打开 <strong>{guide.platformLabel}</strong> 按下方 3 步操作，或先一键复制步骤发到微信。
                </>
              )}
            </span>
          </div>

          {/* Exact 3-Step Path */}
          <ol className="space-y-2 rounded-2xl border border-white/10 bg-[#14100D] p-3.5 text-[12.5px] leading-[1.6] text-[#F5ECDE]">
            {guide.steps.map((stepText, i) => (
              <li key={stepText} className="flex items-start gap-2.5">
                <span className="font-mono-num mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E6BC72]/18 text-[11px] font-bold text-[#FCE8BA]">
                  {i + 1}
                </span>
                <span>{stepText}</span>
              </li>
            ))}
          </ol>

          {/* Action Buttons */}
          <div className="space-y-2 pt-1">
            <div className="grid grid-cols-2 gap-2">
              {isMobileUa ? (
                <button
                  type="button"
                  onClick={handleTryOpenApp}
                  className="pressable inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E6BC72] px-3 py-2.5 text-[12.5px] font-semibold text-[#1A1106] hover:bg-[#F3D598]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>唤起{guide.platformLabel}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="pressable inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E6BC72] px-3 py-2.5 text-[12.5px] font-semibold text-[#1A1106] hover:bg-[#F3D598]"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? '已复制 3 步路径' : '一键复制退订步骤'}</span>
                </button>
              )}

              <button
                type="button"
                data-testid="unsub-modal-mark-done"
                onClick={() => {
                  onToggleResolved(subscription.id, subscription.name);
                  onClose();
                }}
                className={`pressable inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-[12.5px] font-semibold transition-colors ${
                  isResolved
                    ? 'border border-white/18 bg-white/8 text-[#EFE4D4] hover:bg-white/14'
                    : 'bg-[#175B43] text-[#EFFFF7] hover:bg-[#1E7557]'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{isResolved ? '撤销已退订' : '我已关掉 · 标记完成'}</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              {isMobileUa && (
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="pressable inline-flex items-center gap-1 text-[11.5px] font-medium text-[#E6BC72] hover:underline"
                >
                  <Copy className="h-3 w-3" />
                  <span>{copied ? '已复制步骤' : '复制步骤备用'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onDownloadSubsIcs}
                className="pressable ml-auto inline-flex items-center gap-1 text-[11.5px] font-medium text-[#9AF0C8] hover:underline"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                <span>先不退？导扣款前 2 天日历提醒 .ics</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
