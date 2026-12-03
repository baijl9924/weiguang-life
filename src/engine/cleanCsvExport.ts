import type { BillRecord } from '../types';
import { classifySpendBucket } from './lifeAnalyzer';

const CSV_HEADER = [
  '交易日期',
  '交易时间',
  '账单来源',
  '原始商户',
  '清洗商户',
  '统一品类',
  '商品说明',
  '金额(元)',
  '备注',
];

function formatSourceLabel(source: BillRecord['source']): string {
  switch (source) {
    case 'wechat':
      return '微信账单';
    case 'alipay':
      return '支付宝账单';
    case 'manual':
      return '手动记录';
    default:
      return '示例账单';
  }
}

/**
 * Escapes a single CSV field per RFC 4180:
 * Wraps in double quotes whenever it contains commas, double quotes, CR, or LF,
 * doubling internal double quotes.
 */
function escapeCsvField(raw: string | number | undefined | null): string {
  const str = raw === undefined || raw === null ? '' : String(raw);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Builds a UTF-8 BOM-prefixed, RFC 4180-compliant CSV string from merged & cleaned bills
 * so Windows Excel, macOS Numbers, and WPS open Chinese columns with zero mojibake.
 */
export function buildCleanMergedCsv(records: BillRecord[]): string {
  const sorted = [...records].sort((a, b) =>
    `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
  );

  const lines: string[] = [CSV_HEADER.map(escapeCsvField).join(',')];

  for (const r of sorted) {
    const unifiedCategory = classifySpendBucket(r);
    const amountText = Number.isFinite(r.amount) ? r.amount.toFixed(2) : '0.00';
    const row = [
      r.date,
      r.time,
      formatSourceLabel(r.source),
      r.merchant,
      r.merchantNormalized,
      unifiedCategory,
      r.item,
      amountText,
      r.userNote || '',
    ];
    lines.push(row.map(escapeCsvField).join(','));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

/**
 * Triggers a clean browser file download of the UTF-8 BOM merged bill CSV.
 */
export function triggerCleanCsvDownload(
  records: BillRecord[],
  filename = '微光慢账-微信支付宝合并清洗账单.csv'
): void {
  const csv = buildCleanMergedCsv(records);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
