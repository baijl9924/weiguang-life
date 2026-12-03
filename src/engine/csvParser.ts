import type { BillRecord } from '../types';
import { normalizeMerchant } from '../data/sampleLedger';

export interface CsvParseResult {
  records: BillRecord[];
  detectedSource: 'alipay' | 'wechat' | 'manual';
  skippedCount: number;
  warning?: string;
}

/**
 * Decode an uploaded CSV/TSV ArrayBuffer cleanly:
 * Alipay exports are typically GB18030/GBK; WeChat CSV exports are usually UTF-8 BOM.
 */
export function decodeBillBytes(buffer: ArrayBuffer): string {
  try {
    const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    return utf8.replace(/^\uFEFF/, '');
  } catch {
    try {
      return new TextDecoder('gb18030').decode(buffer);
    } catch {
      return new TextDecoder('utf-8').decode(buffer);
    }
  }
}

function isExcelMagicBytes(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 4) return false;
  const bytes = new Uint8Array(buffer, 0, 4);
  // ZIP (.xlsx): 50 4B 03 04 ("PK\x03\x04")
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    return true;
  }
  // OLE2 Compound Binary (.xls): D0 CF 11 E0
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
    return true;
  }
  return false;
}

function parseDelimitedLine(line: string, delimiter: ',' | '\t'): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

function parseLineAuto(line: string): string[] {
  const tabs = (line.match(/\t/g) || []).length;
  const commas = (line.match(/,/g) || []).length;
  return parseDelimitedLine(line, tabs > commas ? '\t' : ',');
}

function extractDateTime(raw: unknown): { date: string; time: string } | null {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    const hh = String(raw.getHours()).padStart(2, '0');
    const mm = String(raw.getMinutes()).padStart(2, '0');
    return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}` };
  }

  // Handle raw Excel serial dates (e.g. 46357.85383) if any cell wasn't formatted as string
  if (typeof raw === 'number' && raw > 35000 && raw < 65000) {
    const utcMs = Math.round((raw - 25569) * 86_400_000);
    const dt = new Date(utcMs);
    if (!Number.isNaN(dt.getTime())) {
      const y = dt.getUTCFullYear();
      const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const d = String(dt.getUTCDate()).padStart(2, '0');
      const hh = String(dt.getUTCHours()).padStart(2, '0');
      const mm = String(dt.getUTCMinutes()).padStart(2, '0');
      return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}` };
    }
  }

  const cleaned = String(raw ?? '').trim().replace(/\//g, '-');
  // Standard YYYY-MM-DD HH:mm(:ss)
  const isoMatch = cleaned.match(/(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T]+(\d{1,2}):(\d{2}))?/);
  if (isoMatch) {
    const [, y, m, d, hh = '12', mm = '00'] = isoMatch;
    return {
      date: `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`,
      time: `${hh.padStart(2, '0')}:${mm.padStart(2, '0')}`,
    };
  }

  // SheetJS US short-date fallback (M-D-YY HH:mm)
  const usMatch = cleaned.match(/^(\d{1,2})-(\d{1,2})-(\d{2})(?:[ T]+(\d{1,2}):(\d{2}))?/);
  if (usMatch) {
    const [, m, d, yy, hh = '12', mm = '00'] = usMatch;
    const y = `20${yy}`;
    return {
      date: `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`,
      time: `${hh.padStart(2, '0')}:${mm.padStart(2, '0')}`,
    };
  }

  return null;
}

function parseAmount(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.abs(raw) : NaN;
  }
  const num = Number(String(raw ?? '').replace(/[¥￥,\s元]/g, ''));
  return Number.isFinite(num) ? Math.abs(num) : NaN;
}

const EXCLUDE_MERCHANT_RE = /(余额宝|零钱通|花呗还款|信用卡还款|理财|基金|转账给自己|亲情卡自动|备用金|零钱提现|零钱充值)/;

/**
 * Shared row-matrix parser for Alipay / WeChat bills (works identically for CSV, TSV, XLSX, XLS).
 * Drops account numbers, order IDs, income, neutral transfers, and failed/refunded items immediately.
 */
export function parseBillRows(rows: unknown[][]): CsvParseResult {
  if (rows.length === 0) {
    return { records: [], detectedSource: 'alipay', skippedCount: 0, warning: '文件内容为空。' };
  }

  let headerIdx = -1;
  let headers: string[] = [];
  let detectedSource: 'alipay' | 'wechat' = 'alipay';

  for (let i = 0; i < Math.min(rows.length, 60); i++) {
    const cols = rows[i].map((c) => String(c ?? '').trim());
    const joined = cols.join('|');
    if (
      joined.includes('交易时间') &&
      (joined.includes('金额') || joined.includes('金额(元)') || joined.includes('金额（元）'))
    ) {
      headerIdx = i;
      headers = cols;
      if (
        joined.includes('金额(元)') ||
        joined.includes('金额（元）') ||
        joined.includes('交易类型') ||
        joined.includes('当前状态')
      ) {
        detectedSource = 'wechat';
      } else {
        detectedSource = 'alipay';
      }
      break;
    }
  }

  if (headerIdx === -1) {
    return {
      records: [],
      detectedSource: 'alipay',
      skippedCount: rows.length,
      warning: '未识别到支付宝或微信账单表头（需包含“交易时间”和“金额”列）。',
    };
  }

  const colIndex = (candidates: string[]): number => {
    for (const c of candidates) {
      const idx = headers.findIndex((h) => h.replace(/\s+/g, '').includes(c));
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const idxTime = colIndex(['交易时间']);
  const idxType = colIndex(['交易分类', '交易类型']);
  const idxMerchant = colIndex(['交易对方']);
  const idxItem = colIndex(['商品说明', '商品']);
  const idxDir = colIndex(['收/支']);
  const idxAmount = colIndex(['金额(元)', '金额（元）', '金额']);
  const idxStatus = colIndex(['交易状态', '当前状态']);

  const records: BillRecord[] = [];
  let skippedCount = 0;

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const cols = rows[i];
    if (!cols || cols.length < 4) {
      skippedCount++;
      continue;
    }

    const dir = idxDir >= 0 ? String(cols[idxDir] ?? '').trim() : '支出';
    if (dir && dir !== '支出') {
      skippedCount++;
      continue;
    }

    const status = idxStatus >= 0 ? String(cols[idxStatus] ?? '').trim() : '';
    if (status && /(关闭|退款|失败|撤回|退回)/.test(status)) {
      skippedCount++;
      continue;
    }

    const dt = extractDateTime(cols[idxTime]);
    const amount = parseAmount(cols[idxAmount]);
    if (!dt || !Number.isFinite(amount) || amount <= 0) {
      skippedCount++;
      continue;
    }

    const merchantRaw = idxMerchant >= 0 ? String(cols[idxMerchant] ?? '').trim() : '';
    const itemRaw = idxItem >= 0 ? String(cols[idxItem] ?? '').trim() : '';
    const categoryRaw = (idxType >= 0 ? String(cols[idxType] ?? '').trim() : '') || '日常消费';

    const cleanMerchant =
      merchantRaw && merchantRaw !== '/' ? merchantRaw : itemRaw && itemRaw !== '/' ? itemRaw : '日常小店';
    if (
      EXCLUDE_MERCHANT_RE.test(cleanMerchant) ||
      EXCLUDE_MERCHANT_RE.test(itemRaw) ||
      EXCLUDE_MERCHANT_RE.test(categoryRaw)
    ) {
      skippedCount++;
      continue;
    }

    records.push({
      id: `${detectedSource}-${i}-${dt.date}`,
      date: dt.date,
      time: dt.time,
      merchant: cleanMerchant.slice(0, 42),
      merchantNormalized: normalizeMerchant(cleanMerchant).slice(0, 32),
      item: (itemRaw && itemRaw !== '/' ? itemRaw : cleanMerchant).slice(0, 56),
      category: categoryRaw.slice(0, 20),
      amount: Math.round(amount * 100) / 100,
      source: detectedSource,
    });
  }

  records.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

  return {
    records,
    detectedSource,
    skippedCount,
    warning:
      records.length === 0
        ? '未解析到有效支出记录，请确认账单文件包含已完成的“支出”明细。'
        : undefined,
  };
}

/**
 * Pure local browser parser for Alipay / WeChat CSV, TSV, or Excel-pasted bill text.
 */
export function parseBillCsvText(text: string): CsvParseResult {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    return { records: [], detectedSource: 'alipay', skippedCount: 0, warning: '文件内容为空。' };
  }

  const rows = lines.map((line) => parseLineAuto(line));
  const parsed = parseBillRows(rows);
  if (parsed.records.length > 0 || !parsed.warning?.includes('未识别到')) {
    return parsed;
  }

  // Fallback to casual pasted lines
  const pasted = parseCasualPastedLines(text);
  if (pasted.length > 0) {
    return { records: pasted, detectedSource: 'manual', skippedCount: 0 };
  }

  return parsed;
}

/**
 * Unified local-only file parser supporting:
 * - WeChat Pay `.xlsx` / `.xls` workbooks (lazy-loads SheetJS purely in browser memory)
 * - Alipay `.csv` (GB18030 / UTF-8) & `.tsv` / `.txt`
 */
export async function parseBillFile(file: File): Promise<CsvParseResult> {
  const buffer = await file.arrayBuffer();
  const looksLikeExcel = /\.(xlsx|xls)$/i.test(file.name) || isExcelMagicBytes(buffer);

  if (looksLikeExcel) {
    const XLSX = await import('xlsx');
    const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
    const firstSheetName = wb.SheetNames[0];
    if (!firstSheetName) {
      return { records: [], detectedSource: 'wechat', skippedCount: 0, warning: 'Excel 工作簿中未找到数据表。' };
    }
    const sheet = wb.Sheets[firstSheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: false,
      dateNF: 'yyyy-mm-dd hh:mm:ss',
      defval: '',
    });
    return parseBillRows(rows);
  }

  const decoded = decodeBillBytes(buffer);
  return parseBillCsvText(decoded);
}

/**
 * Allows casual pasted notes like:
 * "2026-10-22 22:48 巷口老鸭粉丝汤 24" or "10.15 阿婆馄饨铺 26"
 */
export function parseCasualPastedLines(text: string): BillRecord[] {
  const yearNow = new Date().getFullYear();
  const records: BillRecord[] = [];
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  lines.forEach((line, idx) => {
    const m = line.match(
      /^(?:(\d{4})[-./])?(\d{1,2})[-./月](\d{1,2})日?(?:\s+(\d{1,2}:\d{2}))?\s+(.+?)\s+[¥￥]?(\d+(?:\.\d{1,2})?)\s*元?$/
    );
    if (!m) return;
    const [, yStr, moStr, dStr, timeStr = '18:30', label, amtStr] = m;
    const y = yStr ? Number(yStr) : yearNow;
    const date = `${y}-${moStr.padStart(2, '0')}-${dStr.padStart(2, '0')}`;
    const amount = Number(amtStr);
    if (!Number.isFinite(amount) || amount <= 0) return;
    const clean = label.trim();
    records.push({
      id: `manual-${Date.now()}-${idx}`,
      date,
      time: timeStr.length === 4 ? `0${timeStr}` : timeStr,
      merchant: clean,
      merchantNormalized: normalizeMerchant(clean),
      item: clean,
      category: '随手记录',
      amount,
      source: 'manual',
    });
  });

  return records;
}

/**
 * Merge records from WeChat + Alipay + manual entries into one deduplicated timeline.
 * Exact duplicates (same date, time, amount, normalized merchant) are collapsed cleanly.
 */
export function mergeBillSources(lists: BillRecord[][]): {
  records: BillRecord[];
  dedupedCount: number;
} {
  const seen = new Set<string>();
  const merged: BillRecord[] = [];
  let dedupedCount = 0;

  for (const list of lists) {
    for (const r of list) {
      const key = `${r.date}|${r.time}|${r.amount.toFixed(2)}|${r.merchantNormalized}`;
      if (seen.has(key)) {
        dedupedCount++;
        continue;
      }
      seen.add(key);
      merged.push(r);
    }
  }

  merged.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  return { records: merged, dedupedCount };
}
