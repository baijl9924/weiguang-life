import type { BillRecord } from '../types';
import { triggerFileDownload } from './lifeAgent';

const SOURCE_LABEL_MAP: Record<BillRecord['source'], string> = {
  wechat: '微信支付',
  alipay: '支付宝',
  sample: '示例样本',
  manual: '随手记',
};

/**
 * Escapes a CSV cell safely and neutralizes Excel/WPS Formula Injection (CWE-1236)
 * by prefixing a single quote on non-numeric strings starting with =, +, -, @, tab, or CR.
 */
export function escapeCsvField(val: string | number | undefined): string {
  const raw = String(val ?? '');
  const trimmedStart = raw.replace(/^ +/, '');
  const isPureNumber = /^[+-]?\d+(?:\.\d+)?$/.test(trimmedStart);
  const formulaRisk = !isPureNumber && /^[=+\-@\t\r]/.test(trimmedStart);
  const safe = formulaRisk ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCleanMergedCsv(records: BillRecord[]): string {
  const header = ['日期', '时间', '商户名称', '归一化商户', '商品/说明', '分类', '金额(元)', '来源'];
  const rows = [header.map(escapeCsvField).join(',')];

  const sorted = [...records].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  for (const r of sorted) {
    rows.push(
      [
        r.date,
        r.time,
        r.merchant,
        r.merchantNormalized,
        r.item,
        r.category,
        r.amount.toFixed(2),
        SOURCE_LABEL_MAP[r.source] || r.source,
      ]
        .map(escapeCsvField)
        .join(',')
    );
  }

  // UTF-8 BOM for zero-garble direct opening in Excel & WPS
  return `\uFEFF${rows.join('\r\n')}\r\n`;
}

export function triggerCleanCsvDownload(records: BillRecord[], filename = '微光慢账-合并清洗账单.csv') {
  const csv = buildCleanMergedCsv(records);
  triggerFileDownload(csv, filename, 'text/csv;charset=utf-8');
}
