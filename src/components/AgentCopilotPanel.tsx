import React, { useMemo, useRef, useState , useEffect} from 'react';
import {
  Bot,
  CalendarPlus,
  CheckCircle2,
  ChevronRight,
  Copy,
  FileSpreadsheet,
  FileText,
  PanelRightClose,
  PanelRightOpen,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  BillExplorerFilter,
  BillRecord,
  LifeAnalysis,
  PrivacyMode,
  SamplePersonaId,
} from '../types';
import { SAMPLE_PERSONAS } from '../data/sampleLedger';
import {
  buildProactiveSceneBrief,
  runLifeAgentQuery,
  type AgentAction,
  type AgentMutationCallbacks,
  type AgentReply,
} from '../engine/lifeAgent';

const STARTER_PROMPTS = [
  '体检大额异常 + 查重复扣款 + 全选续费',
  '帮我算下月每周自由预算和无痛省钱方案',
  '我今年在咖啡和吃喝上花了多少？',
  '把 10.18 留白日改成“和朋友在江边看落日”',
];

interface ChatTurn {
  id: string;
  role: 'user' | 'agent';
  text?: string;
  reply?: AgentReply;
}

export interface AgentCopilotPanelProps {
  sceneIndex: number;
  analysis: LifeAnalysis;
  records: BillRecord[];
  markedSubs: Record<string, boolean>;
  privacyMode: PrivacyMode;
  aiAvailable: boolean;
  isSample: boolean;
  samplePersona: SamplePersonaId;
  desktopOpen: boolean;
  mobileOpen: boolean;
  mutations: AgentMutationCallbacks;
  onToggleDesktop: () => void;
  onCloseMobile: () => void;
  onSelectPersona: (persona: SamplePersonaId) => void;
  onDownloadSubsIcs: () => void;
  onDownloadMarkdown: () => void;
  onOpenImport: () => void;
  onOpenBillExplorer: (filter?: BillExplorerFilter) => void;
  onDownloadCleanCsv: () => void;
  onNotify: (msg: string) => void;
  onEditingChange: (editing: boolean) => void;
}

export const AgentCopilotPanel: React.FC<AgentCopilotPanelProps> = React.memo(
  ({
    sceneIndex,
    analysis,
    records,
    markedSubs,
    privacyMode,
    aiAvailable,
    isSample,
    samplePersona,
    desktopOpen,
    mobileOpen,
    mutations,
    onToggleDesktop,
    onCloseMobile,
    onSelectPersona,
    onDownloadSubsIcs,
    onDownloadMarkdown,
    onOpenImport,
    onOpenBillExplorer,
    onDownloadCleanCsv,
    onNotify,
    onEditingChange,
  }) => {
    const [turns, setTurns] = useState<ChatTurn[]>([]);
    const [input, setInput] = useState('');
    const [thinking, setThinking] = useState(false);

    useEffect(() => {
      if (!mobileOpen) return;
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onCloseMobile();
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [mobileOpen, onCloseMobile]);
    const desktopScrollRef = useRef<HTMLDivElement | null>(null);
    const mobileScrollRef = useRef<HTMLDivElement | null>(null);

    const scrollBothToBottom = () => {
      for (const el of [desktopScrollRef.current, mobileScrollRef.current]) {
        if (el) {
          el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
        }
      }
    };

    const brief = useMemo(
      () => buildProactiveSceneBrief(sceneIndex, analysis, records),
      [sceneIndex, analysis, records]
    );

    const executeQuery = async (promptText: string) => {
      const clean = promptText.trim();
      if (!clean || thinking) return;

      setTurns((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: clean }]);
      setInput('');
      setThinking(true);

      window.setTimeout(scrollBothToBottom, 40);

      const wiredMutations: AgentMutationCallbacks = {
        ...mutations,
        onOpenBillExplorer: (filter) => {
          if (mutations.onOpenBillExplorer) {
            mutations.onOpenBillExplorer(filter);
          } else {
            onOpenBillExplorer(filter);
          }
          if (mobileOpen) {
            onCloseMobile();
          }
        },
        onDownloadCleanCsv: () => {
          if (mutations.onDownloadCleanCsv) {
            mutations.onDownloadCleanCsv();
          } else {
            onDownloadCleanCsv();
          }
        },
      };

      try {
        const recentHistory = turns.slice(-4).map((t) => ({
          role: t.role,
          text: t.role === 'user' ? (t.text ?? '') : (t.reply?.answer ?? ''),
        }));
        const reply = await runLifeAgentQuery(
          clean,
          records,
          analysis,
          markedSubs,
          privacyMode,
          wiredMutations,
          recentHistory
        );
        setTurns((prev) => [...prev, { id: reply.id, role: 'agent', reply }]);
        window.setTimeout(scrollBothToBottom, 60);
        window.setTimeout(scrollBothToBottom, 240);
      } finally {
        setThinking(false);
      }
    };

    const handleAction = async (act: AgentAction) => {
      if (act.kind === 'download-ics') {
        onDownloadSubsIcs();
        return;
      }
      if (act.kind === 'download-md') {
        onDownloadMarkdown();
        return;
      }
      if (act.kind === 'download-csv') {
        onDownloadCleanCsv();
        return;
      }
      if (act.kind === 'open-explorer') {
        onOpenBillExplorer(act.explorerFilter);
        onCloseMobile();
        return;
      }
      if (act.kind === 'jump-scene' && typeof act.sceneIndex === 'number') {
        mutations.onJumpScene(act.sceneIndex);
        onCloseMobile();
        return;
      }
      if (act.kind === 'open-import') {
        onOpenImport();
        onCloseMobile();
        return;
      }
      if (act.kind === 'copy-text' && act.copyPayload) {
        try {
          await navigator.clipboard.writeText(act.copyPayload);
          onNotify('已复制预算与省钱方案到剪贴板');
        } catch {
          onNotify('浏览器限制了剪贴板权限，请手动复制');
        }
        return;
      }
      if (act.kind === 'ask-followup' && act.followupPrompt) {
        void executeQuery(act.followupPrompt);
      }
    };

    const renderActionIcon = (kind: AgentAction['kind']) => {
      if (kind === 'download-ics') return <CalendarPlus className="h-3 w-3" />;
      if (kind === 'download-md') return <FileText className="h-3 w-3" />;
      if (kind === 'download-csv') return <FileSpreadsheet className="h-3 w-3" />;
      if (kind === 'open-explorer') return <Search className="h-3 w-3" />;
      if (kind === 'open-import') return <Upload className="h-3 w-3" />;
      if (kind === 'copy-text') return <Copy className="h-3 w-3" />;
      return null;
    };

    const isPrimaryActionKind = (kind: AgentAction['kind']) =>
      kind === 'download-ics' || kind === 'download-md' || kind === 'download-csv';

    const renderPanelBody = (isMobileSheet: boolean) => (
      <div className="flex h-full flex-col overflow-hidden text-[#F5ECDE]">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FCE8BA]/16 text-[#FCE8BA]">
              <Bot className="h-4 w-4" strokeWidth={2} />
            </span>
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="font-cinema text-[15px] tracking-[0.04em] text-[#FFF8EC]">
                  微光生活智能体
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#43C59E]/18 px-2 py-0.5 text-[10px] font-medium text-[#84E7C6]">
                  <ShieldCheck className="h-2.5 w-2.5" />
                  {privacyMode === 'ai-summary' && aiAvailable ? '脱敏 AI' : '本地沙盒'}
                </span>
              </div>
              <p className="text-[10.5px] text-[#BEB09C]">
                原始账单 0 上传 · 查账 / 体检 / 双向操控
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onOpenBillExplorer();
                if (isMobileSheet) onCloseMobile();
              }}
              aria-label="打开全账单合并查账台"
              title="全账单查账台"
              className="pressable rounded-full p-1.5 text-[#D8CBB8] hover:bg-white/10 hover:text-[#FCE8BA]"
            >
              <Search className="h-3.5 w-3.5" />
            </button>
            {turns.length > 0 && (
              <button
                type="button"
                onClick={() => setTurns([])}
                aria-label="清空智能体对话记录"
                title="清空对话"
                className="pressable rounded-full p-1.5 text-[#BEB09C] hover:bg-white/10 hover:text-white"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={isMobileSheet ? onCloseMobile : onToggleDesktop}
              aria-label={isMobileSheet ? '关闭智能体面板' : '收起智能体进入影院纯享'}
              title={isMobileSheet ? '关闭' : '收起副驾'}
              className="pressable rounded-full p-1.5 text-[#BEB09C] hover:bg-white/10 hover:text-white"
            >
              {isMobileSheet ? <X className="h-4 w-4" /> : <PanelRightClose className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* 1-Click 5-Persona Sample Switcher (compact flex-wrap, zero clipping/overflow) */}
        {isSample && (
          <div className="border-b border-white/8 bg-white/[0.03] px-5 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-0.5 shrink-0 text-[10.5px] text-[#BFB29F]">体验样本</span>
              {SAMPLE_PERSONAS.map((p) => {
                const active = p.id === samplePersona;
                return (
                  <button
                    key={p.id}
                    type="button"
                    title={p.tagline}
                    onClick={() => {
                      onSelectPersona(p.id);
                      setTurns([]);
                    }}
                    className={`pressable rounded-full px-2.5 py-0.5 text-[10.5px] transition-colors ${
                      active
                        ? 'bg-[#FCE8BA] font-semibold text-[#1B1208]'
                        : 'bg-white/8 text-[#DED2BE] hover:bg-white/15 hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Main Scrollable Stream */}
        <div
          ref={isMobileSheet ? mobileScrollRef : desktopScrollRef}
          data-scrollable-scene="true"
          className="flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-5 py-4"
        >
          {/* Proactive Scene-Aware Agent Card */}
          <div
            key={`brief-${sceneIndex}-${samplePersona}-${records.length}`}
            className="rounded-2xl border border-[#FCE8BA]/22 bg-[#FCE8BA]/[0.06] p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#FCE8BA]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>{brief.badge}</span>
              </span>
              <span className="font-mono-num text-[10px] text-[#BFB29E]">
                第 {String(sceneIndex + 1).padStart(2, '0')} / 08 幕
              </span>
            </div>

            <ul className="mt-2 space-y-1 rounded-xl bg-[#0D0A16]/45 px-2.5 py-2 text-[10.5px] text-[#CFC1AC]">
              {brief.toolTrace.map((step, i) => (
                <li key={i} className="leading-snug">
                  · {step}
                </li>
              ))}
            </ul>

            <h3 className="mt-3 text-[14px] font-semibold leading-snug text-[#FFF8EC]">
              {brief.headline}
            </h3>
            <p className="mt-1 text-[12px] leading-[1.66] text-[#E4D8C5]">{brief.detail}</p>

            <div className="mt-3 grid grid-cols-3 gap-1.5">
              {brief.metrics.map((m) => (
                <div
                  key={m.label}
                  className="rounded-xl border border-white/10 bg-[#0D0A16]/55 px-1.5 py-2 text-center"
                >
                  <p className="text-[10px] text-[#BFB29E]">{m.label}</p>
                  <p
                    className={`font-mono-num mt-0.5 text-[11.5px] leading-tight font-semibold ${
                      m.highlight ? 'text-[#FCE8BA]' : 'text-[#FFF7EA]'
                    }`}
                  >
                    {m.value}
                  </p>
                </div>
              ))}
            </div>

            {brief.actions.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {brief.actions.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => void handleAction(act)}
                    className={`pressable inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold ${
                      isPrimaryActionKind(act.kind)
                        ? 'bg-[#FCE8BA] text-[#1A1106] hover:bg-white'
                        : 'border border-[#FCE8BA]/38 bg-[#FCE8BA]/12 text-[#FCE8BA] hover:bg-[#FCE8BA]/24'
                    }`}
                  >
                    {renderActionIcon(act.kind)}
                    <span>{act.label}</span>
                    {act.kind === 'ask-followup' && <ChevronRight className="h-3 w-3" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Starter Prompts */}
          {turns.length === 0 && (
            <div>
              <p className="mb-2 text-[11px] font-medium text-[#C4B7A3]">
                试试复合多工具指令或直接操控报告：
              </p>
              <div className="space-y-1.5">
                {STARTER_PROMPTS.map((prompt, idx) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void executeQuery(prompt)}
                    className={`pressable flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-[12px] ${
                      idx === 0
                        ? 'border-[#FCE8BA]/40 bg-[#FCE8BA]/10 font-medium text-[#FCE8BA] hover:bg-[#FCE8BA]/18'
                        : 'border-white/10 bg-white/[0.04] text-[#EDE1CF] hover:border-[#FCE8BA]/45 hover:bg-white/[0.09]'
                    }`}
                  >
                    <span>{prompt}</span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#FCE8BA]/80" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Live Conversational Q&A History with Inline Charts & Executed Mutation Badges */}
          {turns.map((turn) =>
            turn.role === 'user' ? (
              <div key={turn.id} className="flex justify-end">
                <div className="max-w-[88%] rounded-2xl rounded-br-md bg-[#FCE8BA] px-3.5 py-2 text-[12.5px] font-medium text-[#1C1208]">
                  {turn.text}
                </div>
              </div>
            ) : turn.reply ? (
              <div
                key={turn.id}
                className="rounded-2xl rounded-bl-md border border-white/12 bg-white/[0.06] p-3.5 text-left"
              >
                {/* Transparent Multi-Tool Execution Trace */}
                <div className="space-y-0.5 border-b border-white/8 pb-2 text-[10px] text-[#BFB29E]">
                  {turn.reply.toolTrace.map((step, i) => (
                    <p key={i} className="leading-snug">
                      {step}
                    </p>
                  ))}
                </div>

                {/* Executed Live Mutations Confirmation Banner */}
                {turn.reply.executedMutations && (
                  <div className="mt-2 space-y-1">
                    {turn.reply.executedMutations.map((msg, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-1.5 rounded-lg border border-[#43C59E]/40 bg-[#123D30]/70 px-2.5 py-1.5 text-[11px] font-medium text-[#B8FCE4]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#43C59E]" />
                        <span>{msg}</span>
                      </div>
                    ))}
                  </div>
                )}

                <p className="mt-2.5 whitespace-pre-line text-[12px] leading-[1.68] text-[#FFF8EC]">
                  {turn.reply.answer}
                </p>

                {/* Inline Mini Visual Chart (12-Month Spend Bars OR Category Breakdown!) */}
                {turn.reply.inlineChart && (
                  <div className="mt-3 rounded-xl border border-white/10 bg-[#0C0916]/70 p-3">
                    <p className="text-[10.5px] font-semibold text-[#FCE8BA]">
                      {turn.reply.inlineChart.title}
                    </p>
                    {turn.reply.inlineChart.kind === 'monthly' ? (
                      <div className="mt-2.5 flex h-[74px] items-end justify-between gap-1">
                        {turn.reply.inlineChart.items.map((bar) => (
                          <div
                            key={bar.label}
                            title={`${bar.label}月：${bar.displayValue}`}
                            className="flex flex-1 flex-col items-center gap-1"
                          >
                            <div
                              className={`w-full max-w-[16px] rounded-t-sm ${
                                bar.highlight ? 'bg-[#E88D5A]' : 'bg-[#FCE8BA]/70'
                              }`}
                              style={{ height: `${Math.max(8, Math.round(bar.ratio * 50))}px` }}
                            />
                            <span className="font-mono-num text-[9px] text-[#BFB29F]">
                              {bar.label}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-2 space-y-1.5">
                        {turn.reply.inlineChart.items.map((bar) => (
                          <div key={bar.label} className="space-y-0.5">
                            <div className="flex justify-between text-[10.5px]">
                              <span className="text-[#EAE0D0]">{bar.label}</span>
                              <span className="font-mono-num text-[#FCE8BA]">
                                {bar.displayValue}
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                              <div
                                className={`h-full rounded-full ${
                                  bar.highlight ? 'bg-[#E88D5A]' : 'bg-[#FCE8BA]/75'
                                }`}
                                style={{ width: `${Math.round(bar.ratio * 100)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {turn.reply.metrics && turn.reply.metrics.length > 0 && (
                  <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                    {turn.reply.metrics.map((m) => (
                      <div
                        key={m.label}
                        className="rounded-lg bg-[#0D0A16]/60 px-1.5 py-1.5 text-center"
                      >
                        <p className="text-[9.5px] text-[#BFB29E]">{m.label}</p>
                        <p
                          className={`font-mono-num mt-0.5 text-[11.5px] font-semibold ${
                            m.highlight ? 'text-[#FCE8BA]' : 'text-white'
                          }`}
                        >
                          {m.value}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {((turn.reply.actions && turn.reply.actions.length > 0) ||
                  (isMobileSheet &&
                    turn.reply.executedMutations &&
                    turn.reply.executedMutations.length > 0)) && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {isMobileSheet &&
                      turn.reply.executedMutations &&
                      turn.reply.executedMutations.length > 0 && (
                        <button
                          type="button"
                          onClick={onCloseMobile}
                          className="pressable inline-flex items-center gap-1 rounded-full border border-[#5EEAD4]/55 bg-[#123A2E] px-3 py-1 text-[11px] font-semibold text-[#C8FFE8]"
                        >
                          <span>收起查看报告变化</span>
                          <ChevronRight className="h-3 w-3" />
                        </button>
                      )}
                    {turn.reply.actions?.map((act) => (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => void handleAction(act)}
                        className={`pressable inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold ${
                          isPrimaryActionKind(act.kind)
                            ? 'bg-[#FCE8BA] text-[#1A1106] hover:bg-white'
                            : 'border border-[#FCE8BA]/40 bg-[#FCE8BA]/12 text-[#FCE8BA] hover:bg-[#FCE8BA]/22'
                        }`}
                      >
                        {renderActionIcon(act.kind)}
                        <span>{act.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : null
          )}

          {thinking && (
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-[11.5px] text-[#FCE8BA]">
              正在并行调用本地工具并推理…
            </div>
          )}
        </div>

        {/* Bottom Natural-Language Ask Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void executeQuery(input);
          }}
          className="border-t border-white/10 bg-[#0D0916]/65 px-4 py-3"
        >
          <div className="flex items-center gap-2">
            <label htmlFor={isMobileSheet ? 'agent-input-m' : 'agent-input-d'} className="sr-only">
              向微光生活智能体提问或下指令
            </label>
            <input
              id={isMobileSheet ? 'agent-input-m' : 'agent-input-d'}
              type="text"
              value={input}
              onFocus={() => onEditingChange(true)}
              onBlur={() => onEditingChange(false)}
              onChange={(e) => setInput(e.target.value)}
              placeholder="提问或下指令：如“查重复扣款并算每周预算”"
              className="flex-1 rounded-xl border border-white/15 bg-white/[0.07] px-3.5 py-2 text-[12px] text-white placeholder:text-[#B4A692] transition-colors focus:border-[#FCE8BA]/65 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || thinking}
              aria-label="发送给微光智能体"
              className="pressable inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FCE8BA] text-[#1A1106] disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    );

    return (
      <>
        {/* Desktop Companion Studio Panel */}
        {desktopOpen ? (
          <aside
            data-testid="agent-copilot-desktop"
            aria-label="微光生活智能体副驾"
            className="relative z-10 hidden h-[min(856px,93dvh)] w-[392px] shrink-0 overflow-hidden rounded-[32px] border border-white/14 bg-[#120E1D]/84 shadow-[0_32px_84px_-18px_rgba(0,0,0,0.72)] backdrop-blur-md lg:flex lg:flex-col"
          >
            {renderPanelBody(false)}
          </aside>
        ) : (
          <button
            type="button"
            onClick={onToggleDesktop}
            aria-label="展开微光生活智能体"
            className="pressable fixed right-24 bottom-7 z-30 hidden items-center gap-2 rounded-full border border-[#FCE8BA]/40 bg-[#140F22]/88 px-4 py-2 text-xs font-semibold text-[#FCE8BA] shadow-xl hover:bg-[#1E1733] lg:inline-flex"
          >
            <PanelRightOpen className="h-4 w-4" />
            <span>展开微光智能体</span>
          </button>
        )}

        {/* Mobile Bottom Half-Sheet Agent Drawer (Triggered cleanly from top CinemaChrome -> ZERO overlap!) */}
        <div
          data-open={mobileOpen}
          className="drawer-root fixed inset-0 z-50 lg:hidden"
          aria-hidden={!mobileOpen}
        >
          <div
            data-open={mobileOpen}
            onClick={onCloseMobile}
            className="drawer-backdrop fixed inset-0 bg-[#07050E]/68"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="微光生活智能体对话抽屉"
            data-open={mobileOpen}
            className="drawer-panel fixed right-0 bottom-0 left-0 flex h-[84dvh] flex-col rounded-t-[28px] border-t border-[#FCE8BA]/28 bg-[#140F22]"
          >
            {renderPanelBody(true)}
          </div>
        </div>
      </>
    );
  }
);
