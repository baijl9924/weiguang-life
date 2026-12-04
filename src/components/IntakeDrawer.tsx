import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Feather,
  FileSpreadsheet,
  Lock,
  Play,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { BillRecord, PrivacyMode, SamplePersonaId } from '../types';
import { GLIMMER_TAGS, SAMPLE_PERSONAS } from '../data/sampleLedger';
import {
  parseBillCsvText,
  parseBillFile,
} from '../engine/csvParser';
import {
  parsePastedBillText,
  SAMPLE_PASTE_BILL_TEXT,
} from '../engine/textBillParser';

interface IntakeDrawerProps {
  open: boolean;
  initialTab: 'glimmer' | 'import' | 'privacy';
  isSample: boolean;
  samplePersona: SamplePersonaId;
  wechatCount: number;
  alipayCount: number;
  privacyMode: PrivacyMode;
  aiAvailable: boolean;
  aiModel?: string;
  onClose: () => void;
  onStartScreening?: () => void;
  onOpenBillExplorer?: () => void;
  onSelectPersona: (persona: SamplePersonaId) => void;
  onAddGlimmer: (tag: string, text: string, date: string) => void;
  onImportBatch: (
    batches: Array<{ source: 'wechat' | 'alipay' | 'manual'; records: BillRecord[] }>
  ) => void;
  onClearSource: (source: 'wechat' | 'alipay') => void;
  onResetSample: () => void;
  onClearLocalData: () => void;
  onChangePrivacyMode: (mode: PrivacyMode) => void;
  onOpenPayloadPreview?: () => void;
}

export const IntakeDrawer: React.FC<IntakeDrawerProps> = ({
  open,
  initialTab,
  isSample,
  samplePersona,
  wechatCount,
  alipayCount,
  privacyMode,
  aiAvailable,
  aiModel,
  onClose,
  onStartScreening,
  onOpenBillExplorer,
  onSelectPersona,
  onAddGlimmer,
  onImportBatch,
  onClearSource,
  onResetSample,
  onClearLocalData,
  onChangePrivacyMode,
  onOpenPayloadPreview,
}) => {
  const [tab, setTab] = useState<'glimmer' | 'import' | 'privacy'>(initialTab);
  const [selectedTag, setSelectedTag] = useState<string>(GLIMMER_TAGS[0]);
  const [glimmerText, setGlimmerText] = useState('');
  const [glimmerDate, setGlimmerDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pasteText, setPasteText] = useState('');
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [showExportGuide, setShowExportGuide] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleSaveGlimmer = (e: React.FormEvent) => {
    e.preventDefault();
    const body = glimmerText.trim() || `静静遇见了一阵${selectedTag}。`;
    onAddGlimmer(selectedTag, body, glimmerDate);
    setGlimmerText('');
    onClose();
  };

  const processUploadedFiles = async (files: FileList | File[]) => {
    const fileArr = Array.from(files);
    if (fileArr.length === 0) return;

    setParsing(true);
    setImportFeedback(null);
    try {
      const batches: Array<{ source: 'wechat' | 'alipay' | 'manual'; records: BillRecord[] }> = [];
      const errors: string[] = [];

      for (const file of fileArr) {
        const parsed = await parseBillFile(file);
        if (parsed.records.length > 0) {
          batches.push({ source: parsed.detectedSource, records: parsed.records });
        } else {
          errors.push(`${file.name}：${parsed.warning || '未能识别出有效支出记录'}`);
        }
      }

      if (batches.length === 0) {
        setImportFeedback(errors[0] || '未能识别出有效的账单记录。');
        return;
      }

      setImportFeedback(errors.length > 0 ? `已成功载入部分账单；${errors[0]}` : null);
      onImportBatch(batches);
      // Do NOT auto-close! Keep drawer open so user can also drop the second bill (WeChat + Alipay) and then click Start Screening.
    } catch {
      setImportFeedback('读取文件失败，请确认上传的是未加密的微信 .xlsx 或支付宝 .csv 账单文件。');
    } finally {
      setParsing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      await processUploadedFiles(files);
    } finally {
      e.target.value = '';
    }
  };

  const handleParsePaste = () => {
    const csvParsed = parseBillCsvText(pasteText);
    if (csvParsed.records.length > 0 && csvParsed.detectedSource !== 'manual') {
      setPasteText('');
      onImportBatch([{ source: csvParsed.detectedSource, records: csvParsed.records }]);
      setImportFeedback(null);
      return;
    }

    const smartParsed = parsePastedBillText(pasteText);
    const chosen = smartParsed.records.length >= csvParsed.records.length ? smartParsed.records : csvParsed.records;
    if (chosen.length === 0) {
      setImportFeedback('未识别到账单记录：可粘贴微信/支付宝账单截屏文字、银行消费短信，或点上方「填入 6 条示例」体验。');
      return;
    }

    const wx = chosen.filter((r) => r.source === 'wechat');
    const ali = chosen.filter((r) => r.source === 'alipay');
    const man = chosen.filter((r) => r.source === 'manual');
    const batches: Array<{ source: 'wechat' | 'alipay' | 'manual'; records: BillRecord[] }> = [];
    if (wx.length > 0) batches.push({ source: 'wechat', records: wx });
    if (ali.length > 0) batches.push({ source: 'alipay', records: ali });
    if (man.length > 0) batches.push({ source: 'manual', records: man });

    setPasteText('');
    onImportBatch(batches);
    setImportFeedback(
      `已零门槛解析 ${chosen.length} 笔账单文本（微信 ${wx.length} · 支付宝 ${ali.length}${man.length > 0 ? ` · 随手 ${man.length}` : ''}），点上方即可开始放映！`
    );
  };

  return (
    <div
      data-open={open}
      className="drawer-root fixed inset-0 z-50"
      aria-hidden={!open}
    >
      <div
        data-open={open}
        onClick={onClose}
        className="drawer-backdrop fixed inset-0 bg-[#0B0907]/72 backdrop-blur-xs"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="放映室抽屉：添微光、导账单或隐私设置"
        data-open={open}
        className="drawer-panel fixed right-0 bottom-0 flex max-h-[88dvh] w-full flex-col rounded-t-2xl border-t border-[var(--gold-hairline-strong)] bg-[#1B1612] text-[var(--ink-primary)] sm:top-0 sm:max-h-none sm:max-w-[452px] sm:rounded-none sm:border-t-0 sm:border-l"
      >
        {/* Drawer header */}
        <div className="flex items-center justify-between border-b border-[var(--gold-hairline)] px-6 py-4">
          <h2 className="font-editorial text-lg font-semibold text-[#FCE6B2]">
            放映室抽屉
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭抽屉"
            className="pressable rounded-full p-1.5 text-[var(--ink-secondary)] hover:bg-white/10 hover:text-[#FCE6B2]"
          >
            <X className="h-4 w-4" strokeWidth={1.8} />
          </button>
        </div>

        {/* Drawer tabs */}
        <div className="flex border-b border-[var(--gold-hairline)] px-6">
          {(
            [
              { id: 'import', label: '导入账单' },
              { id: 'glimmer', label: '记一缕微光' },
              { id: 'privacy', label: '隐私与模式' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`pressable relative mr-5 py-3 text-[13.5px] ${
                tab === t.id
                  ? 'font-semibold text-[#FCE6B2]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {t.label}
              {tab === t.id && (
                <span className="absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-[var(--gold-foil)]" />
              )}
            </button>
          ))}
        </div>

        {/* Drawer body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-6">
          {tab === 'glimmer' && (
            <form onSubmit={handleSaveGlimmer} className="space-y-5">
              <p className="text-[13.5px] leading-[1.75] text-[var(--ink-secondary)]">
                有些珍贵的片刻没有标价。点一个微光签，或随手写一句，它会以 ¥0.00 放进当季画卷与终幕海报里。
              </p>

              <div>
                <p className="mb-2.5 text-xs text-[var(--ink-muted)]">选一个此刻的微光签</p>
                <div className="flex flex-wrap gap-2">
                  {GLIMMER_TAGS.map((tag) => {
                    const active = selectedTag === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setSelectedTag(tag)}
                        className={`pressable rounded-full border px-3 py-1.5 text-xs ${
                          active
                            ? 'border-[var(--gold-foil)] bg-[#FCE6B2]/18 font-semibold text-[#FCE6B2]'
                            : 'border-white/14 bg-white/6 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="glimmer-date"
                  className="mb-1.5 block text-xs text-[var(--ink-muted)]"
                >
                  日期
                </label>
                <input
                  id="glimmer-date"
                  name="glimmerDate"
                  type="date"
                  value={glimmerDate}
                  onChange={(e) => setGlimmerDate(e.target.value)}
                  className="font-mono-num w-full rounded-xl border border-[var(--gold-hairline)] bg-[#14100D] px-3.5 py-2 text-sm text-[var(--ink-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor="glimmer-note"
                  className="mb-1.5 block text-xs text-[var(--ink-muted)]"
                >
                  写一句话（不填也会收好这缕微光）
                </label>
                <textarea
                  id="glimmer-note"
                  name="glimmerText"
                  rows={3}
                  maxLength={80}
                  value={glimmerText}
                  onChange={(e) => setGlimmerText(e.target.value)}
                  placeholder="比如：下班在过街天桥停了三分钟，看见整片粉紫色晚霞。"
                  className="w-full resize-none rounded-xl border border-[var(--gold-hairline)] bg-[#14100D] px-3.5 py-2.5 text-sm leading-[1.7] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
                />
              </div>

              <button
                type="submit"
                className="gold-cta-btn pressable inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold"
              >
                <Feather className="h-4 w-4" strokeWidth={1.8} />
                <span>收进微光画卷</span>
              </button>
            </form>
          )}

          {tab === 'import' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-[var(--gold-hairline)] bg-white/6 px-4 py-3 text-[12.5px] leading-[1.7] text-[var(--ink-secondary)]">
                <strong className="font-semibold text-[#FCE6B2]">导入账单后，AI 怎么帮我总结？</strong>
                <p className="mt-1">
                  ① 微信 / 支付宝原件仅在你的浏览器本地解析合并，绝不上传整表也不落库；② 开启云端 AI 时，本地先用正则挡住银行卡号、手机号、身份证号与订单号，再把脱敏后的真实账单摘要交给 AI 深度总结与自由对话（用完即焚）；也可切到「隐私与模式」开纯本地离线 0 联网。
                </p>
                {onOpenPayloadPreview && (
                  <button
                    type="button"
                    onClick={onOpenPayloadPreview}
                    className="pressable mt-2 inline-flex items-center gap-1 rounded-full border border-[#8DE0BC]/40 bg-[#12261F]/80 px-2.5 py-1 text-[11px] font-semibold text-[#B8FCE4] hover:bg-[#175B43]"
                  >
                    <Lock className="h-3 w-3" />
                    <span>亲眼查看发给 AI 的脱敏内容 ›</span>
                  </button>
                )}
              </div>

              {/* 1-Click 5-Persona Sample Switcher for Zero-Friction Testing */}
              <div className="rounded-xl border border-white/12 bg-white/4 p-3">
                <p className="text-[11.5px] font-semibold text-[#FCE6B2]">
                  零门槛试玩：1 秒切换 5 套真实中国生活原型
                </p>
                <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {SAMPLE_PERSONAS.map((p) => {
                    const active = isSample && samplePersona === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          onSelectPersona(p.id);
                          onClose();
                        }}
                        className={`pressable rounded-lg border px-2 py-2 text-left text-[11px] ${
                          active
                            ? 'border-[#FCE8BA] bg-[#FCE8BA]/18 text-[#FCE8BA]'
                            : 'border-white/10 bg-white/4 text-[#D8CBB8] hover:border-white/30'
                        }`}
                      >
                        <p className="font-semibold">{p.label}</p>
                        <p className="mt-0.5 line-clamp-1 text-[9.5px] opacity-80">{p.tagline}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dual-Source Merge Slots (WeChat + Alipay simultaneously — clickable to upload) */}
              <div className="grid grid-cols-2 gap-2.5">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    if (!parsing) fileInputRef.current?.click();
                  }}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && !parsing) {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  aria-label="微信账单导入槽位"
                  className={`pressable cursor-pointer rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                    wechatCount > 0
                      ? 'border-[#43C59E]/55 bg-[#124234]/45 text-[#E8FFF6]'
                      : 'border-white/14 bg-white/4 text-[var(--ink-secondary)] hover:border-[#FCE8BA]/45 hover:bg-white/8'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      {wechatCount > 0 && <CheckCircle2 className="h-3.5 w-3.5 text-[#43C59E]" />}
                      微信账单
                    </span>
                    {wechatCount > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onClearSource('wechat');
                        }}
                        aria-label="移除已导入的微信账单"
                        className="pressable text-[11px] text-[#C6D8D0] hover:text-white"
                      >
                        移除
                      </button>
                    )}
                  </div>
                  <p className="font-mono-num mt-1 text-[11px] opacity-85">
                    {wechatCount > 0 ? `已载入 ${wechatCount} 笔` : '点击导入 .xlsx / .csv'}
                  </p>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    if (!parsing) fileInputRef.current?.click();
                  }}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && !parsing) {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  aria-label="支付宝账单导入槽位"
                  className={`pressable cursor-pointer rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                    alipayCount > 0
                      ? 'border-[#49B6F2]/55 bg-[#12304D]/55 text-[#E8F6FF]'
                      : 'border-white/14 bg-white/4 text-[var(--ink-secondary)] hover:border-[#FCE8BA]/45 hover:bg-white/8'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      {alipayCount > 0 && <CheckCircle2 className="h-3.5 w-3.5 text-[#49B6F2]" />}
                      支付宝账单
                    </span>
                    {alipayCount > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onClearSource('alipay');
                        }}
                        aria-label="移除已导入的支付宝账单"
                        className="pressable text-[11px] text-[#C4DDF0] hover:text-white"
                      >
                        移除
                      </button>
                    )}
                  </div>
                  <p className="font-mono-num mt-1 text-[11px] opacity-85">
                    {alipayCount > 0 ? `已载入 ${alipayCount} 笔` : '点击导入 .csv / .xlsx'}
                  </p>
                </div>
              </div>

              {wechatCount > 0 && alipayCount > 0 && (
                <p className="rounded-xl border border-[#43C59E]/40 bg-[#123D30]/60 px-3.5 py-2 text-xs text-[#E8FFF6]">
                  已本地合并微信 + 支付宝双账单并自动去重，零消费留白、城市足迹与续费体检已同步对齐。
                </p>
              )}

              {/* Ready-to-Launch Bar once at least 1 real bill is loaded (never auto-yanks user away!) */}
              {(wechatCount > 0 || alipayCount > 0) && (
                <div className="rounded-2xl border border-[#E6BC72]/45 bg-[#251E18] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#FCE8BA]">
                      已就绪 · 共 {wechatCount + alipayCount} 笔本地流水
                    </span>
                    <span className="text-[11px] text-[#C8B9A6]">
                      {wechatCount > 0 && alipayCount > 0
                        ? '双账单已齐'
                        : wechatCount > 0
                          ? '可继续导支付宝合并'
                          : '可继续导微信合并'}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (onStartScreening) onStartScreening();
                        else onClose();
                      }}
                      className="gold-cta-btn pressable inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-[13px] font-semibold"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>开始我的年度放映</span>
                    </button>
                    {onOpenBillExplorer && (
                      <button
                        type="button"
                        onClick={onOpenBillExplorer}
                        className="pressable inline-flex items-center justify-center gap-1 rounded-xl border border-white/16 bg-white/6 px-3 py-2.5 text-[12px] font-medium text-[#EFE2CF] hover:border-[#E6BC72]/50 hover:text-[#FCE8BA]"
                      >
                        <Search className="h-3.5 w-3.5" />
                        <span>查明细</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".xlsx,.csv,.tsv,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={handleFileChange}
                  className="sr-only"
                  id="bill-csv-upload"
                />
                <button
                  type="button"
                  disabled={parsing}
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    if (e.dataTransfer.files?.length) {
                      void processUploadedFiles(e.dataTransfer.files);
                    }
                  }}
                  className={`pressable flex w-full flex-col items-center justify-center rounded-2xl border border-dashed px-5 py-6 text-center disabled:opacity-60 ${
                    dragging
                      ? 'border-[#FCE8BA] bg-[#FCE8BA]/18'
                      : 'border-[#FCE8BA]/48 bg-[#FCE8BA]/[0.07] hover:border-[#FCE8BA] hover:bg-[#FCE8BA]/[0.14]'
                  }`}
                >
                  <Upload className="h-6 w-6 text-[#FCE6B2]" strokeWidth={1.7} />
                  <p className="mt-2.5 text-sm font-semibold text-[#FFF8EA]">
                    {parsing
                      ? '正在浏览器本地解析账单…'
                      : wechatCount > 0 && alipayCount === 0
                        ? '继续补导支付宝 .csv 合并双账单'
                        : alipayCount > 0 && wechatCount === 0
                          ? '继续补导微信 .xlsx 合并双账单'
                          : '选择或拖入微信 .xlsx + 支付宝 .csv（支持多选）'}
                  </p>
                  <p className="mt-1 text-xs text-[#DFCBB0]">
                    支持同时多选两份账单，或分两次导入自动合并去重
                  </p>
                </button>
              </div>

              <div className="rounded-xl border border-white/12 bg-white/5 px-4 py-3">
                <button
                  type="button"
                  onClick={() => setShowExportGuide((v) => !v)}
                  className="flex w-full items-center justify-between text-xs font-medium text-[#FCE6B2]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <FileSpreadsheet className="h-3.5 w-3.5" strokeWidth={1.7} />
                    微信 / 支付宝怎么导出账单？
                  </span>
                  <span className="text-[var(--ink-muted)]">{showExportGuide ? '收起' : '展开'}</span>
                </button>
                {showExportGuide && (
                  <div className="mt-3 space-y-3 text-xs leading-[1.7] text-[var(--ink-secondary)]">
                    <div>
                      <p className="font-semibold text-[#FCE6B2]">微信支付（导出 .xlsx）</p>
                      <ol className="mt-1 list-decimal space-y-1 pl-4">
                        <li>微信「我」→「服务」→「钱包」→ 右上角「账单」</li>
                        <li>点击右上角「常见问题」→「下载账单」→「用于个人对账」</li>
                        <li>选择时间范围并填邮箱，解压邮件里的 .xlsx 直接拖进这里即可</li>
                      </ol>
                    </div>
                    <div>
                      <p className="font-semibold text-[#FCE6B2]">支付宝（导出 .csv）</p>
                      <ol className="mt-1 list-decimal space-y-1 pl-4">
                        <li>支付宝「我的」→「账单」→ 右上角「···」→「开具交易流水证明」</li>
                        <li>选择「用于个人对账」与时间范围，填邮箱后用身份证后 6 位解压 .csv</li>
                      </ol>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[#E6BC72]/24 bg-white/[0.03] p-3.5">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="paste-bill-lines"
                    className="text-xs font-semibold text-[#FCE8BA]"
                  >
                    零门槛快捷入口 · 直接粘贴账单文字或短信
                  </label>
                  <button
                    type="button"
                    data-testid="fill-sample-paste-btn"
                    onClick={() => setPasteText(SAMPLE_PASTE_BILL_TEXT)}
                    className="pressable rounded-full border border-[#E6BC72]/40 bg-[#E6BC72]/12 px-2.5 py-0.5 text-[10.5px] font-medium text-[#FCE8BA] hover:bg-[#E6BC72] hover:text-[#1A1106]"
                  >
                    填入 6 条示例
                  </button>
                </div>
                <p className="mb-2 text-[11px] leading-[1.55] text-[#D8CBB8]">
                  不想导出 .xlsx/.csv？直接复制支付宝/微信账单页文字或消费短信粘进来，自动识别渠道、续费与重复扣款。
                </p>
                <textarea
                  id="paste-bill-lines"
                  name="pasteBillLines"
                  rows={3}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={'2026-08-19 12:14 街角炭烤拌饭屋 -36.00 微信\n2026-09-06 10:00 轻影视频连续包月 ¥25.00 支付宝'}
                  className="font-mono-num w-full rounded-xl border border-[var(--gold-hairline)] bg-[#14100D] px-3.5 py-2.5 text-xs leading-[1.7] text-[var(--ink-primary)] placeholder:text-[#A89A88]"
                />
                <button
                  type="button"
                  data-testid="parse-pasted-bill-btn"
                  disabled={!pasteText.trim()}
                  onClick={handleParsePaste}
                  className="pressable mt-2.5 w-full rounded-xl border border-[var(--gold-hairline-strong)] bg-[#FCE8BA]/16 py-2 text-xs font-semibold text-[#FCE6B2] hover:bg-[var(--gold-foil)] hover:text-[#1C1208] disabled:opacity-40"
                >
                  解析粘贴账单并导入
                </button>
              </div>

              {importFeedback && (
                <p className="rounded-xl border border-[#F48453]/40 bg-[#F48453]/14 px-3.5 py-2.5 text-xs text-[#FFE5D8]">
                  {importFeedback}
                </p>
              )}

              {!isSample && (
                <button
                  type="button"
                  onClick={() => {
                    onResetSample();
                    onClose();
                  }}
                  className="pressable inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/14 py-2 text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.7} />
                  <span>切回 2026 示例生活样本</span>
                </button>
              )}
            </div>
          )}

          {tab === 'privacy' && (
            <div className="space-y-5">
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-[#FCE6B2]">
                  <Lock className="h-4 w-4" strokeWidth={1.7} />
                  你的隐私掌控模式
                </p>
                <p className="text-[13px] leading-[1.75] text-[var(--ink-secondary)]">
                  无论哪种模式，原始账单文件仅在你的浏览器本地解析合并，不写数据库、不留云端备份。
                </p>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => onChangePrivacyMode('local-only')}
                  className={`pressable block w-full rounded-xl border px-4 py-3.5 text-left ${
                    privacyMode === 'local-only'
                      ? 'border-[var(--gold-foil)] bg-[#FCE6B2]/14'
                      : 'border-white/14 bg-white/5'
                  }`}
                >
                  <p className="text-sm font-semibold text-[#FFF8EA]">
                    纯本地离线模式（0 网络请求）
                  </p>
                  <p className="mt-1 text-xs leading-[1.65] text-[var(--ink-secondary)]">
                    账单明细仅在浏览器本地解析，不向 AI 发送任何请求，所有四季画幕、零消费日、初遇、重逢与寄语均由本地算法生成。
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onChangePrivacyMode('ai-summary')}
                  className={`pressable block w-full rounded-xl border px-4 py-3.5 text-left ${
                    privacyMode === 'ai-summary'
                      ? 'border-[var(--gold-foil)] bg-[#FCE6B2]/14'
                      : 'border-white/14 bg-white/5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#FFF8EA]">
                      正则脱敏 AI 深度分析（默认推荐）
                    </p>
                    <span className="font-mono-num text-[11px] text-[#FCE6B2]">
                      {aiAvailable ? `已就绪 · ${aiModel || 'OpenCode Go'}` : '离线回退本地'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-[1.65] text-[var(--ink-secondary)]">
                    本地先用正则自动拦截银行卡号、手机号、身份证号、邮箱与长订单号，再将包含真实品类、金额与高频门店的账单摘要交给云端 AI 做年度总结与自由对话（用完即焚、绝不落库）。
                  </p>
                </button>
              </div>

              <div className="border-t border-[var(--gold-hairline)] pt-5">
                <button
                  type="button"
                  onClick={() => {
                    onClearLocalData();
                    onClose();
                  }}
                  className="pressable inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/16 bg-white/6 py-2.5 text-xs text-[var(--ink-secondary)] hover:border-[#F48453]/60 hover:text-[#FFE5D8]"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.7} />
                  <span>清空我写下的微光与本地账单痕迹</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
