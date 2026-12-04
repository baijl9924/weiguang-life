import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Compass,
  Copy,
  FileSpreadsheet,
  FileText,
  MessageSquareText,
  PanelRightClose,
  PanelRightOpen,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AiDirectorBrief,
  BillExplorerFilter,
  BillRecord,
  LifeAnalysis,
  PrivacyMode,
  RecurringSubscription,
  SamplePersonaId,
} from '../types';
import { SAMPLE_PERSONAS } from '../data/sampleLedger';
import { buildDuplicateDisputeScript, buildUnsubscribeGuide } from '../engine/actionGuides';
import {
  buildProactiveSceneBrief,
  runLifeAgentQuery,
  type AgentAction,
  type AgentBudgetCardData,
  type AgentMutationCallbacks,
  type AgentReply,
} from '../engine/lifeAgent';

const STARTER_PROMPTS = [
  '钱都花哪了？顺便看看有没有悄悄扣费和扣重的',
  '下个月想轻轻松松少花点，每周给自己留多少合适？',
  '我今年喝咖啡和吃喝花了多少？最常去哪家？',
];

const BUDGET_TIERS = [
  { pct: 10, label: '宽松 -10%' },
  { pct: 15, label: '平衡 -15%' },
  { pct: 25, label: '积极 -25%' },
] as const;

interface ChatTurn {
  id: string;
  role: 'user' | 'agent';
  text?: string;
  reply?: AgentReply;
}

const InteractiveBudgetCard: React.FC<{
  budget: AgentBudgetCardData;
  onCopy: (text: string) => void;
  onApplyWeeklyCap?: (cap: number) => void;
}> = ({ budget, onCopy, onApplyWeeklyCap }) => {
  const [trimPct, setTrimPct] = useState<number>(budget.initialTrimPct || 15);
  const [appliedCap, setAppliedCap] = useState<number | null>(null);
  const discTrim = Math.round((budget.flexibleMonthly * trimPct) / 100);
  const weeklyCap = Math.max(
    80,
    Math.round(((budget.flexibleMonthly - discTrim) / 4.33) / 5) * 5
  );
  const monthlySave = budget.subMonthly + discTrim + budget.lateMonthly;
  const annualSave = monthlySave * 12;
  const hasCustomTier =
    budget.initialTrimPct &&
    !BUDGET_TIERS.some((t) => t.pct === budget.initialTrimPct);
  const tierButtons = hasCustomTier
    ? [...BUDGET_TIERS, { pct: budget.initialTrimPct!, label: `目标 -${budget.initialTrimPct}%` }]
    : BUDGET_TIERS;

  return (
    <div className="mt-3 rounded-xl border border-[#1E6B52]/40 bg-[#14231C]/90 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold text-[#A7E8CB]">
          下月自由预算档位（点击微调并一键生效）
        </p>
        <span className="font-mono-num text-[10.5px] text-[#E6BC72]">
          年留 ¥{annualSave.toLocaleString()}
        </span>
      </div>

      <div
        className={`mt-2 grid gap-1 rounded-lg bg-[#0E1813] p-1 ${
          tierButtons.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
        }`}
      >
        {tierButtons.map((tier) => {
          const active = trimPct === tier.pct;
          return (
            <button
              key={tier.pct}
              type="button"
              onClick={() => setTrimPct(tier.pct)}
              className={`pressable rounded-md py-1 text-[10px] font-medium transition-colors ${
                active
                  ? 'bg-[#E6BC72] font-semibold text-[#1A1106]'
                  : 'text-[#C8BCAE] hover:text-white'
              }`}
            >
              {tier.label}
            </button>
          );
        })}
      </div>

      <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
        <div className="rounded-lg bg-[#0E1813]/85 px-1.5 py-1.5">
          <p className="text-[9.5px] text-[#9BB8AA]">固定底线</p>
          <p className="font-mono-num mt-0.5 text-[11.5px] font-semibold text-[#F5ECDE]">
            ¥{budget.fixedMonthly.toLocaleString()}
          </p>
        </div>
        <div className="rounded-lg bg-[#0E1813]/85 px-1.5 py-1.5">
          <p className="text-[9.5px] text-[#9BB8AA]">每周自由额</p>
          <p className="font-mono-num mt-0.5 text-[12px] font-bold text-[#E6BC72]">
            ¥{weeklyCap}/周
          </p>
        </div>
        <div className="rounded-lg bg-[#0E1813]/85 px-1.5 py-1.5">
          <p className="text-[9.5px] text-[#9BB8AA]">每月可省</p>
          <p className="font-mono-num mt-0.5 text-[11.5px] font-semibold text-[#84DFB8]">
            ¥{monthlySave.toLocaleString()}
          </p>
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-white/10 pt-2">
        {onApplyWeeklyCap && (
          <button
            type="button"
            data-testid="budget-apply-weekly-cap"
            onClick={() => {
              onApplyWeeklyCap(weeklyCap);
              setAppliedCap(weeklyCap);
            }}
            className="pressable inline-flex shrink-0 items-center gap-1 rounded-full bg-[#8DE0BC] px-2.5 py-1 text-[10.5px] font-semibold text-[#0F241C] hover:bg-[#B2F1D5]"
          >
            <Check className="h-3 w-3" />
            <span>
              {appliedCap === weeklyCap ? `已应用 ¥${weeklyCap}/周` : `应用 ¥${weeklyCap}/周 到阿宝护航`}
            </span>
          </button>
        )}
        <button
          type="button"
          onClick={() =>
            onCopy(
              `【微光慢账 · 下月每周预算计划】\n档位：弹性微调 -${trimPct}%\n固定底线：¥${budget.fixedMonthly}/月\n建议每周自由预算：¥${weeklyCap}/周\n预计每月多留 ¥${monthlySave}（全年 ¥${annualSave}），留给「${budget.selfCareGoal}」`
            )
          }
          className="pressable inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E6BC72]/45 bg-[#E6BC72]/12 px-2.5 py-1 text-[10.5px] font-semibold text-[#F5DEB0] hover:bg-[#E6BC72] hover:text-[#1A1106]"
        >
          <Copy className="h-3 w-3" />
          <span>复制计划</span>
        </button>
      </div>
    </div>
  );
};

export interface AgentCopilotPanelProps {
  sceneIndex: number;
  analysis: LifeAnalysis;
  records: BillRecord[];
  markedSubs: Record<string, boolean>;
  resolvedSubs?: Record<string, boolean>;
  resolvedDuplicates?: Record<string, boolean>;
  privacyMode: PrivacyMode;
  aiAvailable: boolean;
  isSample: boolean;
  samplePersona: SamplePersonaId;
  desktopOpen: boolean;
  mobileOpen: boolean;
  directorBrief?: AiDirectorBrief;
  directorLoading?: boolean;
  weeklyBudgetCap?: number;
  weeklySpentTotal?: number;
  onOpenDailyDesk?: () => void;
  onOpenPayloadPreview?: () => void;
  ledgerResetKey?: string;
  pendingPrompt?: { id: number; text: string } | null;
  onConsumePendingPrompt?: () => void;
  mutations: AgentMutationCallbacks;
  onToggleDesktop: () => void;
  onCloseMobile: () => void;
  onSelectPersona: (persona: SamplePersonaId) => void;
  onToggleMarkSub: (subId: string) => void;
  onToggleResolvedSub?: (subId: string, subName?: string) => void;
  onToggleResolvedDup?: (dupId: string, merchant?: string) => void;
  onOpenUnsubscribeGuide?: (sub: RecurringSubscription) => void;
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
    resolvedSubs = {},
    resolvedDuplicates = {},
    privacyMode,
    aiAvailable,
    isSample,
    samplePersona,
    desktopOpen,
    mobileOpen,
    directorBrief,
    directorLoading: _directorLoading = false,
    weeklyBudgetCap,
    weeklySpentTotal = 0,
    onOpenDailyDesk,
    onOpenPayloadPreview,
    ledgerResetKey,
    pendingPrompt = null,
    onConsumePendingPrompt,
    mutations,
    onToggleDesktop,
    onCloseMobile,
    onSelectPersona,
    onToggleMarkSub,
    onToggleResolvedSub,
    onToggleResolvedDup,
    onOpenUnsubscribeGuide,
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
    const lastHandledPromptIdRef = useRef<number | null>(null);
    const prevLedgerKeyRef = useRef<string | undefined>(ledgerResetKey);

    useEffect(() => {
      if (ledgerResetKey && prevLedgerKeyRef.current && prevLedgerKeyRef.current !== ledgerResetKey) {
        setTurns([]);
        setInput('');
      }
      prevLedgerKeyRef.current = ledgerResetKey;
    }, [ledgerResetKey]);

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

    const scrollToLatestExchange = () => {
      for (const el of [desktopScrollRef.current, mobileScrollRef.current]) {
        if (!el) continue;
        const userBubbles = el.querySelectorAll<HTMLElement>('[data-turn-role="user"]');
        const lastUser = userBubbles[userBubbles.length - 1];
        if (lastUser) {
          const topOffset = Math.max(0, lastUser.offsetTop - 4);
          el.scrollTo({ top: topOffset, behavior: 'smooth' });
        } else {
          el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
        }
      }
    };

    const scrollIfNearBottom = (force = false) => {
      for (const el of [desktopScrollRef.current, mobileScrollRef.current]) {
        if (!el) continue;
        const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
        if (force || distFromBottom < 180) {
          el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
        }
      }
    };

    const brief = useMemo(
      () => buildProactiveSceneBrief(sceneIndex, analysis, records),
      [sceneIndex, analysis, records]
    );

    // Scene-Adaptive Dynamic Proactive Questions (refreshes cleanly on every Act transition!)
    const sceneProactiveMeta = useMemo(() => {
      const fav = analysis.favoritePlace;
      const ln = analysis.lateNight;
      const bp = analysis.practical.budgetPlan;
      const dup = analysis.practical.duplicateCharges?.[0];
      const sub1 = analysis.subscriptions[0];
      const peak = analysis.practical.peakSpendMonth;

      if (sceneIndex === 1) {
        return {
          heading: '结合「四季画卷」，直接点一句深挖：',
          prompts: [
            peak
              ? `${peak.label}支出 ¥${peak.total.toLocaleString()} 是全年峰值，主要花在哪了？`
              : '画出我的 12 个月支出波动柱图并找峰值原因',
            '帮我对比四季开销节奏，哪一季最节制？',
            `下个月想轻轻松松省点钱，按 ¥${bp.suggestedWeeklyCap}/周 够不够花？`,
          ],
        };
      }
      if (sceneIndex === 2 && fav) {
        return {
          heading: '结合「偏爱老店」，直接点一句深挖：',
          prompts: [
            `我去了「${fav.name}」${fav.visitCount} 次（¥${fav.totalAmount}），在全年吃喝里占比高吗？`,
            '我今年在咖啡饮品和日常吃喝上分别花了多少？',
            `不戒掉「${fav.name}」，下月每周自由预算怎么定最舒服？`,
          ],
        };
      }
      if (sceneIndex === 3) {
        return {
          heading: '结合「最晚那盏灯」，直接点一句深挖：',
          prompts: [
            ln.count > 0
              ? `我 22 点后下单 ${ln.count} 次多在${ln.peakWeekday}，帮我分析深夜消费习惯`
              : '我今年晚间消费规律吗？有没有容易冲动下单的时段？',
            '帮我总结一下今年的花钱风格，情绪消费多不多？',
            `把每周自由预算设为 ¥${bp.suggestedWeeklyCap}，帮我开启阿宝护航`,
          ],
        };
      }
      if (sceneIndex === 4) {
        return {
          heading: '结合「城市足迹」，直接点一句深挖：',
          prompts: [
            '我今年在交通出行和跨城旅行上一共花了多少？',
            '我今年最贵的 3 笔大额消费是什么？值不值？',
            '打开全账单查账台，按金额从高到低排一下',
          ],
        };
      }
      if (sceneIndex === 8) {
        return {
          heading: '结合「省心优化台」，直接点一句执行：',
          prompts: [
            dup
              ? `帮我核对 08-19「${dup.merchant}」两笔 ¥${dup.amount} 并给出止损优先级`
              : '帮我排一下自动续费的退订优先级',
            sub1
              ? `「${sub1.name}」连续扣了 ${sub1.occurrences} 个月，停掉加上弹性压降能省多少？`
              : '下个月想轻轻松松省出 500 块，每周自由预算留多少合适？',
            `把每周预算设为 ${Math.max(100, bp.suggestedWeeklyCap - 20)}`,
          ],
        };
      }
      return {
        heading:
          directorBrief?.source === 'cloud'
            ? 'AI 读完这本账后，最建议你先问这 3 句：'
            : '结合当前账单，直接点一句试试：',
        prompts: directorBrief?.proactiveQuestions || STARTER_PROMPTS,
      };
    }, [sceneIndex, analysis, directorBrief]);

    const copyTextWithToast = async (payload: string, toastText: string) => {
      try {
        await navigator.clipboard.writeText(payload);
        onNotify(toastText);
      } catch {
        onNotify('当前浏览器限制了剪贴板权限，请手动选择复制');
      }
    };

    const executeQuery = async (promptText: string) => {
      const clean = promptText.trim();
      if (!clean || thinking) return;

      setTurns((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: clean }]);
      setInput('');
      setThinking(true);

      requestAnimationFrame(() => scrollIfNearBottom(true));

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
        onDownloadCleanCsv: (filteredRecords) => {
          if (mutations.onDownloadCleanCsv) {
            mutations.onDownloadCleanCsv(filteredRecords);
          } else {
            onDownloadCleanCsv();
          }
        },
        onDownloadSubsIcs: () => {
          if (mutations.onDownloadSubsIcs) {
            mutations.onDownloadSubsIcs();
          } else {
            onDownloadSubsIcs();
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
        requestAnimationFrame(() => scrollToLatestExchange());
        window.setTimeout(() => scrollToLatestExchange(), 140);
      } finally {
        setThinking(false);
      }
    };

    const executeQueryRef = useRef(executeQuery);
    executeQueryRef.current = executeQuery;

    useEffect(() => {
      if (!pendingPrompt || pendingPrompt.id === lastHandledPromptIdRef.current) return;
      lastHandledPromptIdRef.current = pendingPrompt.id;
      onConsumePendingPrompt?.();
      void executeQueryRef.current(pendingPrompt.text);
    }, [pendingPrompt, onConsumePendingPrompt]);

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
        await copyTextWithToast(act.copyPayload, '已复制预算计划');
        return;
      }
      if (act.kind === 'apply-weekly-cap' && typeof act.weeklyCapValue === 'number') {
        mutations.onSetWeeklyBudgetCap?.(act.weeklyCapValue);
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
      if (kind === 'apply-weekly-cap') return <CheckCircle2 className="h-3 w-3" />;
      return null;
    };

    const isPrimaryActionKind = (kind: AgentAction['kind']) =>
      kind === 'download-ics' || kind === 'download-md' || kind === 'download-csv' || kind === 'apply-weekly-cap';

    const renderPanelBody = (isMobileSheet: boolean) => (
      <div className="flex h-full flex-col overflow-hidden text-[#F5ECDE]">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#E6BC72]/14 text-[#E6BC72]">
              <MessageSquareText className="h-4 w-4" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="font-cinema whitespace-nowrap text-[14.5px] tracking-[0.03em] text-[#FFF8EC]">
                  问微光
                </h2>
                <button
                  type="button"
                  onClick={onOpenPayloadPreview}
                  title="点击亲眼查看实际发给 AI 的脱敏内容"
                  className="pressable inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#1E6B52]/40 px-2 py-0.5 text-[10px] font-medium text-[#8DE0BC] hover:bg-[#1E6B52]/70"
                >
                  <ShieldCheck className="h-2.5 w-2.5" />
                  {privacyMode === 'ai-summary' && aiAvailable ? '脱敏验真' : '纯本地验真'}
                </button>
              </div>
              <p className="truncate text-[10.5px] text-[#BFB2A0]">
                {privacyMode === 'ai-summary' && aiAvailable
                  ? '正则挡敏感号 · 真账单 AI 深度总结'
                  : '纯本地离线 · 0 联网算账与止损'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onOpenBillExplorer();
                if (isMobileSheet) onCloseMobile();
              }}
              aria-label="打开全账单查账台"
              title="全账单查账台"
              className="pressable rounded-full p-1.5 text-[#D8CBB8] hover:bg-white/10 hover:text-[#E6BC72]"
            >
              <Search className="h-3.5 w-3.5" />
            </button>
            {turns.length > 0 && (
              <button
                type="button"
                onClick={() => setTurns([])}
                aria-label="清空对话记录"
                title="清空对话"
                className="pressable rounded-full p-1.5 text-[#BFB2A0] hover:bg-white/10 hover:text-white"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
            {isMobileSheet ? (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="关闭微光助手"
                title="关闭"
                className="pressable rounded-full p-1.5 text-[#BFB2A0] hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggleDesktop}
                aria-label="收起微光助手，进入专注放映"
                title="收起助手，独享电影放映"
                className="pressable inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-white/14 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-[#D8CBB8] hover:border-[#E6BC72]/45 hover:text-[#E6BC72]"
              >
                <PanelRightClose className="h-3.5 w-3.5 shrink-0" />
                <span>专注放映</span>
              </button>
            )}
          </div>
        </div>

        {/* 1-Click 5-Persona Sample Switcher */}
        {isSample && (
          <div className="border-b border-white/8 bg-white/[0.025] px-5 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-0.5 shrink-0 text-[10.5px] text-[#BFB2A0]">体验样本</span>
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
                        ? 'bg-[#E6BC72] font-semibold text-[#1B1208]'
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

        {/* Permanent Slim Abao Daily Guard Bar (34px, always reachable without pushing prompts off-screen!) */}
        {onOpenDailyDesk && typeof weeklyBudgetCap === 'number' && (
          <button
            type="button"
            onClick={onOpenDailyDesk}
            data-testid="copilot-open-daily-desk"
            className="pressable flex items-center justify-between gap-2 border-b border-[#8DE0BC]/18 bg-[#12241D] px-4 py-1.5 text-left transition-colors hover:bg-[#173026]"
          >
            <span className="truncate text-[11px] font-medium text-[#C8FCE8]">
              阿宝周护航 · 本周余{' '}
              <strong className="font-mono-num text-[#8DE0BC]">
                ¥{Math.max(0, weeklyBudgetCap - weeklySpentTotal).toFixed(0)}
              </strong>{' '}
              / ¥{weeklyBudgetCap}
            </span>
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#8DE0BC] px-2 py-0.5 text-[10px] font-semibold text-[#0F241C]">
              <span>日常记一笔</span>
              <ChevronRight className="h-2.5 w-2.5" />
            </span>
          </button>
        )}

        {/* Main Scrollable Stream with Bottom Safe Padding + Soft Fade Mask */}
        <div className="relative min-h-0 flex-1">
          <div
            ref={isMobileSheet ? mobileScrollRef : desktopScrollRef}
            data-scrollable-scene="true"
            className="h-full space-y-3 overflow-y-auto overscroll-contain px-4 pt-3.5 pb-12"
          >
          {/* Proactive Scene-Aware Brief */}
          <div
            key={`brief-${sceneIndex}-${samplePersona}-${records.length}`}
            className="rounded-2xl border border-[#E6BC72]/20 bg-[#221C17] p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#E6BC72]">
                <Compass className="h-3.5 w-3.5" />
                <span>{brief.badge}</span>
              </span>
              <span className="font-mono-num text-[10px] text-[#BFB2A0]">
                第 {sceneIndex + 1} / 10 幕
              </span>
            </div>

            <h3 className="mt-2.5 text-[15px] font-semibold leading-snug text-[#FFF8EC]">
              {sceneIndex === 0 && directorBrief?.filmTitle
                ? `${directorBrief.filmTitle} · ${brief.headline}`
                : brief.headline}
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-[1.7] text-[#DDD0BE]">
              {sceneIndex === 0 && directorBrief?.personaSummary
                ? directorBrief.personaSummary
                : brief.detail}
            </p>

            <div className="mt-3 grid grid-cols-3 divide-x divide-white/10 rounded-xl border border-white/10 bg-[#171310]/85 py-2 text-center">
              {brief.metrics.map((m) => (
                <div key={m.label} className="px-1.5">
                  <p className="text-[10px] text-[#BFB2A0]">{m.label}</p>
                  <p
                    className={`font-mono-num mt-0.5 text-[11.5px] leading-tight font-semibold ${
                      m.highlight ? 'text-[#E6BC72]' : 'text-[#FFF7EA]'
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
                        ? 'bg-[#E6BC72] text-[#1A1106] hover:bg-[#F3D598]'
                        : 'border border-[#E6BC72]/38 bg-[#E6BC72]/10 text-[#F3D598] hover:bg-[#E6BC72]/20'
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

          {/* Scene-Adaptive AI Proactive Starter Prompts (zero stale loading label!) */}
          {turns.length === 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between gap-2 text-[11.5px] font-medium text-[#D2C4B2]">
                <span>{sceneProactiveMeta.heading}</span>
              </div>
              <div className="space-y-1.5">
                {sceneProactiveMeta.prompts.map((prompt, idx) => (
                  <button
                    key={`${sceneIndex}-${idx}-${prompt}`}
                    type="button"
                    onClick={() => void executeQuery(prompt)}
                    className={`pressable flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-[13.5px] leading-[1.5] ${
                      idx === 0
                        ? 'border-[#E6BC72]/42 bg-[#E6BC72]/12 font-medium text-[#FCE8BA] hover:bg-[#E6BC72]/20'
                        : 'border-white/12 bg-white/[0.035] text-[#F2E7D6] hover:border-[#E6BC72]/45 hover:bg-white/[0.08]'
                    }`}
                  >
                    <span>{prompt}</span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#E6BC72]/85" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Live Conversational Replies with Native Interactive Action Cards */}
          {turns.map((turn) =>
            turn.role === 'user' ? (
              <div key={turn.id} data-turn-role="user" className="flex justify-end">
                <div className="max-w-[88%] rounded-2xl rounded-br-md bg-[#E6BC72] px-3.5 py-2 text-[13.5px] leading-[1.55] font-medium text-[#1C1208]">
                  {turn.text}
                </div>
              </div>
            ) : turn.reply ? (
              <div
                key={turn.id}
                className="rounded-2xl rounded-bl-md border border-white/10 bg-[#221C17]/95 p-3.5 text-left"
              >
                {/* Executed Live Mutations Confirmation Banner */}
                {turn.reply.executedMutations && (
                  <div className="mb-2.5 space-y-1">
                    {turn.reply.executedMutations.map((msg, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-1.5 rounded-lg border border-[#1E6B52]/55 bg-[#132920] px-2.5 py-1.5 text-[11px] font-medium text-[#B8FCE4]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#59C89C]" />
                        <span>{msg}</span>
                      </div>
                    ))}
                  </div>
                )}

                <p className="whitespace-pre-line text-[13.5px] leading-[1.62] text-[#FFF8EC]">
                  {turn.reply.answer}
                </p>

                {/* Interactive Action Card 1: Subscription Stop-Loss Checklist (live-synced with Scene 7!) */}
                {turn.reply.actionCards?.subscriptions &&
                  turn.reply.actionCards.subscriptions.items.length > 0 && (() => {
                    const items = turn.reply.actionCards.subscriptions.items;
                    const checkedSave = items.reduce(
                      (sum, s) => sum + (markedSubs[s.id] ? s.annualEstimate : 0),
                      0
                    );
                    return (
                      <div className="mt-3 rounded-xl border border-[#E6BC72]/24 bg-[#171310] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#E6BC72]">
                            续费止损清单（点击即可勾选）
                          </span>
                          <span className="font-mono-num text-[10.5px] text-[#8DE0BC]">
                            {checkedSave > 0
                              ? `已选年省 ¥${checkedSave}`
                              : `年计 ¥${turn.reply.actionCards.subscriptions.totalAnnual}`}
                          </span>
                        </div>
                        <div className="mt-2 divide-y divide-white/8">
                          {items.map((sub) => {
                            const checked = Boolean(markedSubs[sub.id]);
                            const resolved = Boolean(resolvedSubs[sub.id]);
                            const guide = buildUnsubscribeGuide(sub);
                            return (
                              <div
                                key={sub.id}
                                className="space-y-1.5 py-2 first:pt-0.5 last:pb-0.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="min-w-0 flex-1">
                                    <p
                                      className={`truncate text-[12px] font-medium ${
                                        resolved ? 'text-[#8DE0BC] line-through' : 'text-[#FFF7EA]'
                                      }`}
                                    >
                                      {sub.name}
                                    </p>
                                    <p className="font-mono-num text-[10px] text-[#B8AA98]">
                                      {guide.platformLabel} · ¥{sub.avgAmount.toFixed(0)}/月 · 连续 {sub.occurrences} 月 · 下次约 {sub.nextEstimatedDate.slice(5)}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onToggleMarkSub(sub.id);
                                      onNotify(
                                        checked
                                          ? `已从止损清单移出「${sub.name}」`
                                          : `已将「${sub.name}」加入止损清单`
                                      );
                                    }}
                                    className={`pressable inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                                      checked
                                        ? 'bg-[#1E6B52] text-[#EFFFF7]'
                                        : 'border border-white/18 bg-white/6 text-[#E4D8C6] hover:border-[#E6BC72]/55 hover:text-[#E6BC72]'
                                    }`}
                                  >
                                    <Check className="h-3 w-3" />
                                    <span>{checked ? '已入清单' : '加入止损'}</span>
                                  </button>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onOpenUnsubscribeGuide?.(sub)}
                                    title={guide.shortPath}
                                    className="pressable inline-flex items-center gap-1 rounded-full bg-[#E6BC72] px-2.5 py-0.5 text-[10px] font-semibold text-[#1A1106] hover:bg-[#F3D598]"
                                  >
                                    <span>{guide.deeplinkLabel}</span>
                                    <ChevronRight className="h-2.5 w-2.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void copyTextWithToast(
                                        guide.copyText,
                                        `已复制「${sub.name}」${guide.platformLabel}退订步骤`
                                      )
                                    }
                                    className="pressable inline-flex items-center gap-1 rounded-full border border-[#E6BC72]/35 bg-[#E6BC72]/10 px-2 py-0.5 text-[10px] font-medium text-[#F5DEB0] hover:bg-[#E6BC72] hover:text-[#1A1106]"
                                  >
                                    <Copy className="h-2.5 w-2.5" />
                                    <span>复制步骤</span>
                                  </button>
                                  {onToggleResolvedSub && (
                                    <button
                                      type="button"
                                      onClick={() => onToggleResolvedSub(sub.id, sub.name)}
                                      className={`pressable inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                        resolved
                                          ? 'bg-[#1E6B52] text-[#EFFFF7]'
                                          : 'border border-white/14 bg-white/[0.04] text-[#D8CBB8] hover:border-[#8DE0BC]/55 hover:text-[#8DE0BC]'
                                      }`}
                                    >
                                      <Check className="h-2.5 w-2.5" />
                                      <span>{resolved ? '已退订' : '标记已退订'}</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                {/* Interactive Action Card 2: Same-Day Duplicate Charge Checkup */}
                {turn.reply.actionCards?.duplicates &&
                  turn.reply.actionCards.duplicates.items.length > 0 && (
                    <div className="mt-3 rounded-xl border border-[#D4974B]/35 bg-[#241B12] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F1BE75]">
                          <AlertCircle className="h-3.5 w-3.5" />
                          <span>同日疑似重复扣款</span>
                        </span>
                        <span className="font-mono-num text-[10.5px] text-[#E6BC72]">
                          多出约 ¥{turn.reply.actionCards.duplicates.extraAmount.toFixed(2)}
                        </span>
                      </div>
                      <div className="mt-2 space-y-1.5">
                        {turn.reply.actionCards.duplicates.items.slice(0, 3).map((dup) => {
                          const isResolved = Boolean(resolvedDuplicates[dup.id]);
                          const script = buildDuplicateDisputeScript(dup);
                          return (
                            <div
                              key={dup.id}
                              className="space-y-1.5 rounded-lg bg-[#171310]/85 px-2.5 py-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <p
                                    className={`truncate text-[11.5px] font-medium ${
                                      isResolved ? 'text-[#8DE0BC] line-through' : 'text-[#FFF7EA]'
                                    }`}
                                  >
                                    {dup.merchant}
                                  </p>
                                  <p className="font-mono-num text-[10px] text-[#BFB2A0]">
                                    {dup.date.slice(5)} · {dup.times.join(' / ')} · 隔 {dup.gapMinutes} 分钟 · ¥{dup.amount.toFixed(2)}×{dup.count}
                                  </p>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void copyTextWithToast(
                                      script,
                                      `已复制「${dup.merchant}」重复扣款申诉话术`
                                    )
                                  }
                                  className="pressable inline-flex items-center gap-1 rounded-full bg-[#E6BC72] px-2.5 py-0.5 text-[10px] font-semibold text-[#1A1106] hover:bg-[#F3D598]"
                                >
                                  <Copy className="h-2.5 w-2.5" />
                                  <span>复制申诉话术</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onOpenBillExplorer({ query: dup.merchant, sort: 'date-desc' });
                                    onCloseMobile();
                                  }}
                                  className="pressable rounded-full border border-[#E6BC72]/45 bg-[#E6BC72]/12 px-2.5 py-0.5 text-[10px] font-semibold text-[#F5DEB0] hover:bg-[#E6BC72] hover:text-[#1A1106]"
                                >
                                  核对明细
                                </button>
                                {onToggleResolvedDup && (
                                  <button
                                    type="button"
                                    onClick={() => onToggleResolvedDup(dup.id, dup.merchant)}
                                    className={`pressable ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                      isResolved
                                        ? 'bg-[#1E6B52] text-[#EFFFF7]'
                                        : 'border border-white/14 bg-white/[0.04] text-[#D8CBB8] hover:border-[#8DE0BC]/55 hover:text-[#8DE0BC]'
                                    }`}
                                  >
                                    <Check className="h-2.5 w-2.5" />
                                    <span>{isResolved ? '已核对' : '标记已核对'}</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                {/* Interactive Action Card 3: Adjustable Monthly/Weekly Budget Planner */}
                {turn.reply.actionCards?.budget && (
                  <InteractiveBudgetCard
                    budget={turn.reply.actionCards.budget}
                    onCopy={(text) => void copyTextWithToast(text, '已复制预算计划')}
                    onApplyWeeklyCap={mutations.onSetWeeklyBudgetCap}
                  />
                )}

                {/* Inline Mini Visual Chart (12-Month Spend Bars OR GPU-Scaled Category Breakdown) */}
                {turn.reply.inlineChart && (
                  <div className="mt-3 rounded-xl border border-white/10 bg-[#171310] p-3">
                    <p className="text-[10.5px] font-semibold text-[#E6BC72]">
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
                                bar.highlight ? 'bg-[#C96B49]' : 'bg-[#E6BC72]/72'
                              }`}
                              style={{ height: `${Math.max(8, Math.round(bar.ratio * 50))}px` }}
                            />
                            <span className="font-mono-num text-[9px] text-[#BFB2A0]">
                              {bar.label}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
                        {turn.reply.inlineChart.items.map((bar) => (
                          <div key={bar.label} className="min-w-0 space-y-1">
                            <div className="flex items-baseline justify-between gap-1 text-[10.5px]">
                              <span className="truncate text-[#F2E7D6]">{bar.label}</span>
                              <span className="font-mono-num shrink-0 text-[#FCE8BA]">
                                {bar.displayValue}
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                              <div
                                className={`h-full w-full origin-left rounded-full ${
                                  bar.highlight ? 'bg-[#C96B49]' : 'bg-[#E6BC72]/82'
                                }`}
                                style={{ transform: `scaleX(${Math.max(0.06, Math.min(1, bar.ratio))})` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {turn.reply.metrics && turn.reply.metrics.length > 0 && (
                  <div className="mt-2.5 grid grid-cols-3 divide-x divide-white/8 rounded-lg bg-[#171310]/80 py-1.5 text-center">
                    {turn.reply.metrics.map((m) => (
                      <div key={m.label} className="px-1">
                        <p className="text-[9.5px] text-[#BFB2A0]">{m.label}</p>
                        <p
                          className={`font-mono-num mt-0.5 text-[11.5px] font-semibold ${
                            m.highlight ? 'text-[#E6BC72]' : 'text-white'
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
                          className="pressable inline-flex items-center gap-1 rounded-full border border-[#59C89C]/55 bg-[#132920] px-3 py-1 text-[11px] font-semibold text-[#C8FFE8]"
                        >
                          <span>收起看报告变化</span>
                          <ChevronRight className="h-3 w-3" />
                        </button>
                      )}
                    {turn.reply.actions?.map((act) => (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => void handleAction(act)}
                        className={`pressable inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold ${
                          act.kind === 'apply-weekly-cap'
                            ? 'bg-[#1E6B52] text-[#EFFFF7] hover:bg-[#258062]'
                            : isPrimaryActionKind(act.kind)
                              ? 'bg-[#E6BC72] text-[#1A1106] hover:bg-[#F3D598]'
                              : 'border border-[#E6BC72]/38 bg-[#E6BC72]/10 text-[#F3D598] hover:bg-[#E6BC72]/20'
                        }`}
                      >
                        {renderActionIcon(act.kind)}
                        <span>{act.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Collapsible Human-Readable Verification Trace */}
                {turn.reply.toolTrace.length > 0 && (
                  <details className="group mt-2.5 border-t border-white/8 pt-2">
                    <summary className="flex cursor-pointer list-none items-center justify-between text-[10.5px] text-[#A89A88] hover:text-[#DFD2C0]">
                      <span>核查过程（已用 {turn.reply.toolTrace.length} 项本地能力）</span>
                      <ChevronDown className="h-3 w-3 transition-transform duration-200 group-open:rotate-180" />
                    </summary>
                    <ul className="mt-1.5 space-y-1 text-[10.5px] leading-snug text-[#BFB2A0]">
                      {turn.reply.toolTrace.map((step, i) => (
                        <li key={i}>· {step}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            ) : null
          )}

          {/* Structure-Matched Action Card Skeleton (zero jump when reply lands) */}
          {thinking && (
            <div
              role="status"
              aria-label="正在本地核查账单"
              className="rounded-2xl rounded-bl-md border border-white/10 bg-[#221C17]/90 p-3.5"
            >
              <div className="space-y-2">
                <div className="h-3 w-3/4 animate-pulse rounded bg-white/10" />
                <div className="h-3 w-full animate-pulse rounded bg-white/8" />
                <div className="h-3 w-2/3 animate-pulse rounded bg-white/8" />
              </div>
              <div className="mt-3 grid grid-cols-3 gap-1.5">
                <div className="h-10 animate-pulse rounded-lg bg-[#171310]" />
                <div className="h-10 animate-pulse rounded-lg bg-[#171310]" />
                <div className="h-10 animate-pulse rounded-lg bg-[#171310]" />
              </div>
              <p className="mt-2.5 text-[10.5px] text-[#BFB2A0]">
                正在本地核查流水并整理行动卡片…
              </p>
            </div>
          )}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 bottom-0 left-0 h-4 bg-gradient-to-t from-[#171310]/90 to-transparent"
          />
        </div>

        {/* Bottom Natural-Language Ask Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void executeQuery(input);
          }}
          className="border-t border-white/10 bg-[#14100D]/80 px-4 py-3"
        >
          <div className="flex items-center gap-2">
            <label htmlFor={isMobileSheet ? 'agent-input-m' : 'agent-input-d'} className="sr-only">
              向微光生活助手提问或下指令
            </label>
            <input
              id={isMobileSheet ? 'agent-input-m' : 'agent-input-d'}
              type="text"
              value={input}
              onFocus={() => onEditingChange(true)}
              onBlur={() => onEditingChange(false)}
              onChange={(e) => setInput(e.target.value)}
              placeholder="直接问：如“有没有悄悄扣费”或“每周花多少合适”"
              className="flex-1 rounded-xl border border-white/14 bg-white/[0.06] px-3.5 py-2 text-[13.5px] text-white placeholder:text-[#A89A88] transition-colors focus:border-[#E6BC72]/65 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || thinking}
              aria-label="发送问题"
              className="pressable inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E6BC72] text-[#1A1106] disabled:opacity-40"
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
            aria-label="问微光生活助手面板"
            className="relative z-10 hidden h-[min(856px,93dvh)] w-[430px] shrink-0 overflow-hidden rounded-[32px] border border-[#E6BC72]/22 bg-[#1A1613]/96 shadow-[0_32px_84px_-18px_rgba(0,0,0,0.72)] backdrop-blur-md lg:flex lg:flex-col"
          >
            {renderPanelBody(false)}
          </aside>
        ) : (
          <button
            type="button"
            onClick={onToggleDesktop}
            aria-label="打开问微光生活助手"
            className="pressable fixed right-24 bottom-7 z-30 hidden items-center gap-2 rounded-full border border-[#E6BC72]/40 bg-[#1B1612]/92 px-4 py-2 text-xs font-semibold text-[#E6BC72] shadow-xl hover:bg-[#261F19] lg:inline-flex"
          >
            <PanelRightOpen className="h-4 w-4" />
            <span>展开微光助手</span>
          </button>
        )}

        {/* Mobile Bottom Half-Sheet Agent Drawer */}
        <div
          data-open={mobileOpen}
          className="drawer-root fixed inset-0 z-50 lg:hidden"
          aria-hidden={!mobileOpen}
        >
          <div
            data-open={mobileOpen}
            onClick={onCloseMobile}
            className="drawer-backdrop fixed inset-0 bg-[#0B0907]/70"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="问微光生活助手抽屉"
            data-open={mobileOpen}
            className="drawer-panel fixed right-0 bottom-0 left-0 flex h-[84dvh] flex-col rounded-t-[28px] border-t border-[#E6BC72]/28 bg-[#171310]"
          >
            {renderPanelBody(true)}
          </div>
        </div>
      </>
    );
  }
);
