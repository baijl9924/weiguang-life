import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownUp,
  Download,
  FileSpreadsheet,
  FilterX,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { BillExplorerFilter, BillRecord, LifeAnalysis } from '../types';
import { formatReadableItem } from '../engine/lifeAnalyzer';

export interface BillExplorerSheetProps {
  open: boolean;
  records: BillRecord[];
  analysis: LifeAnalysis;
  initialFilter?: BillExplorerFilter | null;
  onClose: () => void;
  onDownloadCleanCsv: (filteredRecords?: BillRecord[]) => void;
}

const SUBSCRIPTION_HINT_RE =
  /(自动续费|连续包月|云空间|云端相册|相册空间|iCloud|VIP|订阅|黑胶音乐|视频会员|音乐会员|网盘会员|联合会员|影视超清会员|包月|腾讯视频|爱奇艺|优酷|芒果TV|哔哩哔哩|百度网盘|夸克网盘|WPS|网易云音乐|QQ音乐|喜马拉雅|知乎盐选|ChatGPT|Claude)/i;
const RETAIL_CLUB_NOISE_RE = /(超市|山姆|盒马|奥乐齐|商超|百货|补给|家庭补给|开市客|Costco)/i;

export const BILL_CATEGORY_BUCKETS = [
  '餐饮吃喝',
  '数字订阅',
  '交通出行',
  '旅行与悦己',
  '买菜居家',
  '生活日用',
] as const;

export function classifyBillBucket(r: BillRecord): string {
  if (/(餐饮|美食|小食|夜宵|外卖|咖啡|奶茶|饮品)/.test(`${r.category} ${r.merchant}`)) {
    return '餐饮吃喝';
  }
  if (
    !RETAIL_CLUB_NOISE_RE.test(`${r.merchant} ${r.item}`) &&
    (r.category === '数字订阅' || SUBSCRIPTION_HINT_RE.test(`${r.merchant} ${r.item}`))
  ) {
    return '数字订阅';
  }
  if (/(通勤|出行|地铁|公交|12306|铁路|打车)/.test(`${r.category} ${r.merchant}`)) {
    return '交通出行';
  }
  if (/(旅行|游玩|门票|演出|文化|观影|书店|鲜花|兴趣|悦己|购物|服饰)/.test(`${r.category} ${r.merchant}`)) {
    return '旅行与悦己';
  }
  if (/(生鲜|柴米油盐|买菜|超市|山姆|盒马|补给)/.test(`${r.category} ${r.merchant}`)) {
    return '买菜居家';
  }
  return '生活日用';
}

type SourceFilter = 'all' | 'wechat' | 'alipay' | 'sample' | 'manual';
type SortMode = 'amount-desc' | 'date-desc';

const SOURCE_META: Record<
  Exclude<SourceFilter, 'all'>,
  { label: string; badgeClass: string }
> = {
  wechat: {
    label: '微信',
    badgeClass: 'border-[#43C59E]/35 bg-[#123A2E]/80 text-[#9AF2D4]',
  },
  alipay: {
    label: '支付宝',
    badgeClass: 'border-[#60A5FA]/35 bg-[#112A4A]/80 text-[#BAE0FF]',
  },
  manual: {
    label: '手动',
    badgeClass: 'border-[#C4B5FD]/35 bg-[#2B1F4A]/80 text-[#E4DBFF]',
  },
  sample: {
    label: '样本',
    badgeClass: 'border-[#FCE8BA]/28 bg-[#FCE8BA]/10 text-[#F6DFB0]',
  },
};

function normalizeCategoryFilter(cat?: string): string {
  if (!cat || cat === '全部' || cat === 'all') return 'all';
  return cat;
}

export const BillExplorerSheet: React.FC<BillExplorerSheetProps> = ({
  open,
  records,
  analysis,
  initialFilter,
  onClose,
  onDownloadCleanCsv,
}) => {
  const [query, setQuery] = useState('');
  const [month, setMonth] = useState('all');
  const [category, setCategory] = useState('all');
  const [source, setSource] = useState<SourceFilter>('all');
  const [sort, setSort] = useState<SortMode>('date-desc');
  const [visibleLimit, setVisibleLimit] = useState(150);

  // Sync internal filter state whenever drawer opens or initialFilter changes
  useEffect(() => {
    if (!open) return;
    setQuery(initialFilter?.query?.trim() || '');
    setMonth(initialFilter?.month && initialFilter.month !== 'all' ? initialFilter.month : 'all');
    setCategory(normalizeCategoryFilter(initialFilter?.category));
    setSource(initialFilter?.source || 'all');
    setSort(initialFilter?.sort || 'date-desc');
    setVisibleLimit(150);
  }, [open, initialFilter]);

  // Reset pagination whenever user updates filters
  useEffect(() => {
    setVisibleLimit(150);
  }, [query, month, category, source, sort]);

  // Escape key closes drawer cleanly
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Pre-annotate each record once with its bucket & readable item for zero-jank filtering
  const annotatedRecords = useMemo(
    () =>
      records.map((r) => ({
        record: r,
        bucket: classifyBillBucket(r),
        readableItem: formatReadableItem(r.item, r.merchant, r.amount),
        monthKey: r.date.slice(0, 7),
        searchHay: `${r.merchant} ${r.merchantNormalized} ${r.item} ${r.category} ${r.date} ${r.date.slice(5)} ${r.date.slice(5).replace('-', '.')}`.toLowerCase(),
      })),
    [records]
  );

  // Lookup keys for gentle duplicate-charge markers
  const duplicateKeySet = useMemo(() => {
    const set = new Set<string>();
    const alerts = analysis.practical.duplicateCharges || [];
    for (const d of alerts) {
      set.add(`${d.date}|${d.merchant}|${d.amount.toFixed(2)}`);
    }
    return set;
  }, [analysis.practical.duplicateCharges]);

  // Available months sorted chronologically
  const availableMonths = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of annotatedRecords) {
      map.set(item.monthKey, (map.get(item.monthKey) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [annotatedRecords]);

  // Available source toggles (gracefully shows sources present in the bill)
  const sourceOptions = useMemo(() => {
    const counts: Record<Exclude<SourceFilter, 'all'>, number> = {
      wechat: 0,
      alipay: 0,
      manual: 0,
      sample: 0,
    };
    for (const r of records) {
      counts[r.source] = (counts[r.source] || 0) + 1;
    }
    const opts: Array<{ id: SourceFilter; label: string; count: number }> = [
      { id: 'all', label: '全部', count: records.length },
    ];
    const hasReal = counts.wechat > 0 || counts.alipay > 0;
    if (hasReal) {
      if (counts.wechat > 0 || source === 'wechat') {
        opts.push({ id: 'wechat', label: '微信', count: counts.wechat });
      }
      if (counts.alipay > 0 || source === 'alipay') {
        opts.push({ id: 'alipay', label: '支付宝', count: counts.alipay });
      }
      if (counts.manual > 0 || source === 'manual') {
        opts.push({ id: 'manual', label: '手动', count: counts.manual });
      }
    } else {
      if (counts.sample > 0 || source === 'sample') {
        opts.push({ id: 'sample', label: '样本', count: counts.sample });
      }
      if (counts.manual > 0 || source === 'manual') {
        opts.push({ id: 'manual', label: '手动', count: counts.manual });
      }
    }
    return opts;
  }, [records, source]);

  // Category chips ordered by spend descending (keeping all buckets that appear in the ledger)
  const categoryOptions = useMemo(() => {
    const stats = new Map<string, { count: number; total: number }>();
    for (const item of annotatedRecords) {
      const prev = stats.get(item.bucket) || { count: 0, total: 0 };
      prev.count += 1;
      prev.total += item.record.amount;
      stats.set(item.bucket, prev);
    }
    const orderedBuckets = Array.from(stats.entries())
      .sort((a, b) => b[1].total - a[1].total)
      .map(([name, st]) => ({ id: name, label: name, count: st.count }));

    if (category !== 'all' && !orderedBuckets.some((b) => b.id === category)) {
      orderedBuckets.push({ id: category, label: category, count: 0 });
    }
    return [{ id: 'all', label: '全部', count: records.length }, ...orderedBuckets];
  }, [annotatedRecords, category, records.length]);

  // Execute live filter & sort
  const filteredItems = useMemo(() => {
    const tokens = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    const matched = annotatedRecords.filter((item) => {
      if (month !== 'all' && item.monthKey !== month) return false;
      if (source !== 'all' && item.record.source !== source) return false;
      if (category !== 'all' && item.bucket !== category) return false;
      if (tokens.length > 0) {
        for (const t of tokens) {
          if (!item.searchHay.includes(t)) return false;
        }
      }
      return true;
    });

    const sorted = [...matched];
    if (sort === 'amount-desc') {
      sorted.sort((a, b) => {
        if (b.record.amount !== a.record.amount) return b.record.amount - a.record.amount;
        return `${b.record.date} ${b.record.time}`.localeCompare(`${a.record.date} ${a.record.time}`);
      });
    } else {
      sorted.sort((a, b) =>
        `${b.record.date} ${b.record.time}`.localeCompare(`${a.record.date} ${a.record.time}`)
      );
    }
    return sorted;
  }, [annotatedRecords, query, month, source, category, sort]);

  const filteredRecords = useMemo(
    () => filteredItems.map((i) => i.record),
    [filteredItems]
  );

  const summary = useMemo(() => {
    let total = 0;
    for (const r of filteredRecords) total += r.amount;
    const count = filteredRecords.length;
    const avg = count > 0 ? total / count : 0;
    return {
      count,
      total: Math.round(total * 100) / 100,
      avg: Math.round(avg * 10) / 10,
    };
  }, [filteredRecords]);

  const hasActiveFilter =
    query.trim().length > 0 || month !== 'all' || category !== 'all' || source !== 'all';

  const resetFilters = () => {
    setQuery('');
    setMonth('all');
    setCategory('all');
    setSource('all');
    setSort('date-desc');
  };

  const visibleItems = filteredItems.slice(0, visibleLimit);
  const remainingCount = filteredItems.length - visibleItems.length;

  return (
    <div
      data-open={open}
      data-testid="bill-explorer-sheet"
      className="drawer-root fixed inset-0 z-50"
      aria-hidden={!open}
    >
      <div
        data-open={open}
        onClick={onClose}
        className="drawer-backdrop fixed inset-0 bg-[#06040D]/74 backdrop-blur-xs"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="全账单合并查账台"
        data-open={open}
        className="drawer-panel fixed right-0 bottom-0 flex h-[88dvh] w-full flex-col rounded-t-[24px] border-t border-[var(--gold-hairline-strong)] bg-[#130E20]/98 text-[var(--ink-primary)] backdrop-blur-xl sm:top-0 sm:h-full sm:max-w-[540px] sm:rounded-none sm:border-t-0 sm:border-l"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--gold-hairline)] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="font-editorial text-[18px] font-semibold tracking-[0.03em] text-[#FCE8BA]">
              全账单合并查账台
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-[#C8BBA6]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#66D9B3]" strokeWidth={1.8} />
              <span>
                纯本地零上传 · 共{' '}
                <span className="font-mono-num font-medium text-[#F6E9D2]">
                  {records.length.toLocaleString()}
                </span>{' '}
                笔
                {analysis.practical.dualSourceMerged ? '（微信 + 支付宝已去重合并）' : ''}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭全账单查账台"
            className="pressable rounded-full p-1.5 text-[#D8CBB8] hover:bg-white/10 hover:text-[#FCE8BA]"
          >
            <X className="h-4.5 w-4.5" strokeWidth={1.8} />
          </button>
        </div>

        {/* Search & Filter Controls */}
        <div className="space-y-2.5 border-b border-white/10 bg-white/[0.025] px-5 py-3.5 sm:px-6">
          {/* Instant Search Bar */}
          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#BEB09B]"
              strokeWidth={1.8}
            />
            <label htmlFor="bill-explorer-search" className="sr-only">
              搜索商户、商品或日期
            </label>
            <input
              id="bill-explorer-search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜商户、商品或日期（如 咖啡 / 迪士尼）"
              className="w-full rounded-xl border border-white/16 bg-[#0B0814]/80 py-2.5 pr-9 pl-10 text-[13px] text-[#FFF9EE] placeholder:text-[#A89B87] transition-colors focus:border-[#FCE8BA]/65 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="清空搜索词"
                className="pressable absolute right-2.5 rounded-full p-1 text-[#C8BBA6] hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
            )}
          </div>

          {/* Month Dropdown + Sort Toggle + Source Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="bill-explorer-month" className="sr-only">
              按月份筛选
            </label>
            <select
              id="bill-explorer-month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="font-mono-num rounded-lg border border-white/16 bg-[#1B142C] px-2.5 py-1.5 text-[12px] text-[#FFF5E2] transition-colors focus:border-[#FCE8BA]/65 focus:outline-none"
            >
              <option value="all" className="bg-[#1B142C] text-[#FFF5E2]">
                全部月份（{availableMonths.length}个月）
              </option>
              {availableMonths.map(([ym, cnt]) => (
                <option key={ym} value={ym} className="bg-[#1B142C] text-[#FFF5E2]">
                  {ym.replace('-', '年')}月（{cnt}笔）
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setSort((s) => (s === 'date-desc' ? 'amount-desc' : 'date-desc'))}
              className="pressable inline-flex items-center gap-1.5 rounded-lg border border-[#FCE8BA]/32 bg-[#FCE8BA]/10 px-2.5 py-1.5 text-[12px] font-medium text-[#FCE8BA] hover:bg-[#FCE8BA]/18"
            >
              <ArrowDownUp className="h-3.5 w-3.5" strokeWidth={1.8} />
              <span>{sort === 'amount-desc' ? '按金额从高到低' : '按时间最新'}</span>
            </button>

            <div className="flex flex-wrap items-center gap-1">
              {sourceOptions.map((opt) => {
                const active = source === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSource(opt.id)}
                    className={`pressable rounded-full px-2.5 py-1 text-[11px] transition-colors ${
                      active
                        ? 'bg-[#FCE8BA] font-semibold text-[#1B1208]'
                        : 'bg-white/8 text-[#DED2BE] hover:bg-white/14 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Category Bucket Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            {categoryOptions.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`pressable rounded-full border px-2.5 py-1 text-[11.5px] transition-colors ${
                    active
                      ? 'border-[#FCE8BA] bg-[#FCE8BA]/20 font-semibold text-[#FFF4DC]'
                      : 'border-white/12 bg-white/[0.04] text-[#D4C7B2] hover:border-white/25 hover:text-white'
                  }`}
                >
                  <span>{cat.label}</span>
                  <span className="font-mono-num ml-1 text-[10.5px] opacity-75">{cat.count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Summary & 1-Click CSV Export Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 bg-[#0C0816]/75 px-5 py-2.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[#DED2BE]">
            <span>
              筛选命中{' '}
              <strong className="font-mono-num font-semibold text-[#FCE8BA]">
                {summary.count.toLocaleString()}
              </strong>{' '}
              笔
            </span>
            <span className="text-white/25" aria-hidden="true">
              ·
            </span>
            <span>
              合计{' '}
              <strong className="font-mono-num font-semibold text-[#FFF9EE]">
                ¥{summary.total.toLocaleString('zh-CN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
              </strong>
            </span>
            <span className="text-white/25" aria-hidden="true">
              ·
            </span>
            <span>
              均价{' '}
              <strong className="font-mono-num font-semibold text-[#E8DBC6]">
                ¥{summary.avg.toFixed(1)}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={filteredRecords.length === 0}
              onClick={() => onDownloadCleanCsv(filteredRecords)}
              className="pressable inline-flex items-center gap-1 rounded-full bg-[#FCE8BA] px-3 py-1 text-[11px] font-semibold text-[#1B1105] hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" strokeWidth={1.9} />
              <span>导出当前清单 .csv</span>
            </button>
            <button
              type="button"
              onClick={() => onDownloadCleanCsv()}
              className="pressable inline-flex items-center gap-1 rounded-full border border-[#FCE8BA]/38 bg-[#FCE8BA]/10 px-2.5 py-1 text-[11px] font-medium text-[#FCE8BA] hover:bg-[#FCE8BA]/20"
            >
              <Download className="h-3 w-3" strokeWidth={1.9} />
              <span>导出全部合并 .csv</span>
            </button>
          </div>
        </div>

        {/* Scrollable Capped Bill List (Top 150 + Show More -> Smooth on 2,000+ rows) */}
        <div
          data-scrollable-scene="true"
          className="flex-1 overflow-y-auto overscroll-contain px-5 py-3 sm:px-6"
        >
          {visibleItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/16 bg-white/[0.025] px-6 py-12 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FCE8BA]/12 text-[#FCE8BA]">
                <FilterX className="h-5 w-5" strokeWidth={1.7} />
              </div>
              <p className="font-editorial mt-3.5 text-[16px] font-semibold text-[#FFF7EA]">
                当前筛选条件下没有找到对应记录
              </p>
              <p className="mt-1.5 max-w-[30ch] text-[12.5px] leading-relaxed text-[#C4B7A3]">
                换一个商户关键词，或者放宽月份与渠道条件，就能重新看见完整流水。
              </p>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="pressable mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#FCE8BA] px-4 py-1.5 text-[12px] font-semibold text-[#1B1105] hover:bg-white"
                >
                  <span>清空筛选</span>
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {visibleItems.map(({ record: r, bucket, readableItem }) => {
                const srcInfo = SOURCE_META[r.source] || SOURCE_META.sample;
                const isPossibleDup = duplicateKeySet.has(
                  `${r.date}|${r.merchantNormalized}|${r.amount.toFixed(2)}`
                );
                return (
                  <div
                    key={r.id}
                    className="py-3 first:pt-1.5 last:pb-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="font-mono-num text-[11.5px] text-[#C8BBA6]">
                          {r.date.slice(5).replace('-', '.')} {r.time}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] leading-none font-medium ${srcInfo.badgeClass}`}
                        >
                          {srcInfo.label}
                        </span>
                        <span className="inline-flex items-center rounded-md bg-white/8 px-1.5 py-0.5 text-[10.5px] leading-none text-[#DED2BE]">
                          {bucket}
                        </span>
                        {isPossibleDup && (
                          <span className="inline-flex items-center gap-0.5 rounded-md border border-[#F2C46D]/45 bg-[#3A2812]/80 px-1.5 py-0.5 text-[10px] leading-none font-medium text-[#FCE8BA]">
                            <AlertCircle className="h-2.5 w-2.5" strokeWidth={2} />
                            <span>疑似同日重复</span>
                          </span>
                        )}
                      </div>
                      <span className="font-mono-num shrink-0 text-[14.5px] font-semibold text-[#FFF9EE]">
                        ¥{r.amount.toFixed(2)}
                      </span>
                    </div>

                    <div className="mt-1 flex items-baseline justify-between gap-3">
                      <p
                        title={r.merchantNormalized}
                        className="font-editorial truncate text-[14.5px] font-semibold text-[#FFF7EA]"
                      >
                        {r.merchantNormalized}
                      </p>
                      <p
                        title={readableItem}
                        className="max-w-[52%] truncate text-right text-[12px] text-[#BEB09C]"
                      >
                        {readableItem}
                      </p>
                    </div>
                  </div>
                );
              })}

              {remainingCount > 0 && (
                <div className="pt-4 pb-2">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((n) => n + 150)}
                    className="pressable w-full rounded-xl border border-[#FCE8BA]/35 bg-white/[0.06] py-2.5 text-[12.5px] font-medium text-[#FCE8BA] hover:bg-white/[0.12]"
                  >
                    显示更多（还有{' '}
                    <span className="font-mono-num">{remainingCount.toLocaleString()}</span> 笔）
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
