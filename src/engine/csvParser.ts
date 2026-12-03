import type { BillRecord } from '../types';
import { normalizeMerchant } from '../data/sampleLedger';

export const MAX_BILL_FILE_BYTES = 15 * 1024 * 1024; // 15 MB safety ceiling

export interface CsvParseResult {
  records: BillRecord[];
  detectedSource: 'alipay' | 'wechat' | 'manual';
  skippedCount: number;
  refundsMatched?: number;
  warning?: string;
}

/**
 * Non-reversible FNV-1a 32-bit hash for order IDs so we can dedupe exact re-imports
 * without ever retaining raw transaction/order numbers in memory.
 */
function hashOrderId(raw: string): string | undefined {
  const s = raw.trim();
  if (!s || s === '/') return undefined;
  let h1 = 0x811c9dc5;
  let h2 = 0x050c5d1f;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i), 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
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

function isZipXlsxMagicBytes(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 4) return false;
  const bytes = new Uint8Array(buffer, 0, 4);
  return bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

function isLegacyXlsMagicBytes(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 4) return false;
  const bytes = new Uint8Array(buffer, 0, 4);
  return bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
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

function extractDateTime(raw: unknown): { date: string; time: string; timeSec: string } | null {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    const hh = String(raw.getHours()).padStart(2, '0');
    const mm = String(raw.getMinutes()).padStart(2, '0');
    const ss = String(raw.getSeconds()).padStart(2, '0');
    return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}`, timeSec: `${hh}:${mm}:${ss}` };
  }

  if (typeof raw === 'number' && raw > 35000 && raw < 65000) {
    const utcMs = Math.round((raw - 25569) * 86_400_000);
    const dt = new Date(utcMs);
    if (!Number.isNaN(dt.getTime())) {
      const y = dt.getUTCFullYear();
      const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const d = String(dt.getUTCDate()).padStart(2, '0');
      const hh = String(dt.getUTCHours()).padStart(2, '0');
      const mm = String(dt.getUTCMinutes()).padStart(2, '0');
      const ss = String(dt.getUTCSeconds()).padStart(2, '0');
      return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}`, timeSec: `${hh}:${mm}:${ss}` };
    }
  }

  const cleaned = String(raw ?? '').trim().replace(/\//g, '-');
  const isoMatch = cleaned.match(/(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (isoMatch) {
    const [, y, m, d, hh = '12', mm = '00', ss = '00'] = isoMatch;
    const hPad = hh.padStart(2, '0');
    const mPad = mm.padStart(2, '0');
    const sPad = ss.padStart(2, '0');
    return {
      date: `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`,
      time: `${hPad}:${mPad}`,
      timeSec: `${hPad}:${mPad}:${sPad}`,
    };
  }

  const usMatch = cleaned.match(/^(\d{1,2})-(\d{1,2})-(\d{2})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (usMatch) {
    const [, m, d, yy, hh = '12', mm = '00', ss = '00'] = usMatch;
    const hPad = hh.padStart(2, '0');
    const mPad = mm.padStart(2, '0');
    const sPad = ss.padStart(2, '0');
    return {
      date: `20${yy}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`,
      time: `${hPad}:${mPad}`,
      timeSec: `${hPad}:${mPad}:${sPad}`,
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

interface PendingRefund {
  date: string;
  merchantNormalized: string;
  amount: number;
  orderHash?: string;
}

/**
 * Shared row-matrix parser for Alipay / WeChat bills (works identically for CSV, TSV, XLSX).
 * - Drops raw account numbers and order IDs immediately (keeps only 32-bit FNV1a hash for safe dedup).
 * - Preserves second-level timestamps (`timeSec`) so same-minute double charges are never lost.
 * - Keeps "部分退款" spend rows and offsets standalone refund rows against matching spend rows.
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
  const idxOrderId = colIndex(['交易订单号', '交易单号', '商户订单号', '商户单号']);

  const records: BillRecord[] = [];
  const refunds: PendingRefund[] = [];
  // Track spend rows already excluded as full refunds so companion refund rows do NOT double-deduct innocent spend rows
  const alreadyOffsetSpend: Array<{ date: string; merchantNormalized: string; amount: number; orderHash?: string; used: boolean }> = [];
  let skippedCount = 0;

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const cols = rows[i];
    if (!cols || cols.length < 4) {
      skippedCount++;
      continue;
    }

    const dir = idxDir >= 0 ? String(cols[idxDir] ?? '').trim() : '支出';
    const status = idxStatus >= 0 ? String(cols[idxStatus] ?? '').trim() : '';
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
    const normMerchant = normalizeMerchant(cleanMerchant).slice(0, 32);

    const rawOrderId = idxOrderId >= 0 ? String(cols[idxOrderId] ?? '') : '';
    const orderHash = hashOrderId(rawOrderId);
    const roundedAmt = Math.round(amount * 100) / 100;

    // Collect standalone refund rows (income / neutral rows containing 退款/退回) for net-spend offset
    const isRefundRow =
      dir !== '支出' &&
      /(退款|退回)/.test(`${status} ${categoryRaw} ${itemRaw}`);
    if (isRefundRow) {
      refunds.push({
        date: dt.date,
        merchantNormalized: normMerchant,
        amount: roundedAmt,
        orderHash,
      });
      skippedCount++;
      continue;
    }

    if (dir && dir !== '支出') {
      skippedCount++;
      continue;
    }

    // Keep partial refunds including WeChat "已退款(￥XX.XX)" / "部分退款"
    const isPartialRefund = /部分退款|已退款\s*[（(]\s*[¥￥]?\s*\d/.test(status);
    if (status && !isPartialRefund && /(关闭|全额退款|已退款|退款成功|失败|撤回|退回)/.test(status)) {
      if (/(全额退款|已退款|退款成功|退回)/.test(status)) {
        alreadyOffsetSpend.push({
          date: dt.date,
          merchantNormalized: normMerchant,
          amount: roundedAmt,
          orderHash,
          used: false,
        });
      }
      skippedCount++;
      continue;
    }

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
      timeSec: dt.timeSec,
      orderHash,
      merchant: cleanMerchant.slice(0, 42),
      merchantNormalized: normMerchant,
      item: (itemRaw && itemRaw !== '/' ? itemRaw : cleanMerchant).slice(0, 56),
      category: categoryRaw.slice(0, 20),
      amount: roundedAmt,
      source: detectedSource,
    });
  }

  // Offset standalone refunds safely:
  // 1) If this refund corresponds to an already-skipped full-refund spend row, consume that marker & do NOT touch other orders!
  // 2) Otherwise prefer exact orderHash match, then exact amount match, and never match a purchase AFTER the refund date.
  let refundsMatched = 0;
  for (const rf of refunds) {
    const rfMs = Date.parse(`${rf.date}T00:00:00Z`);
    const matchedSkipped = alreadyOffsetSpend.find(
      (sk) =>
        !sk.used &&
        ((rf.orderHash && sk.orderHash === rf.orderHash) ||
          (sk.merchantNormalized === rf.merchantNormalized &&
            Math.abs(sk.amount - rf.amount) <= 0.01 &&
            rfMs >= Date.parse(`${sk.date}T00:00:00Z`) &&
            rfMs - Date.parse(`${sk.date}T00:00:00Z`) <= 30 * 86_400_000))
    );
    if (matchedSkipped) {
      matchedSkipped.used = true;
      refundsMatched++;
      continue;
    }

    let bestIdx = -1;
    let bestScore = Infinity;
    for (let j = 0; j < records.length; j++) {
      const rec = records[j];
      if (rf.orderHash && rec.orderHash && rec.orderHash === rf.orderHash) {
        bestIdx = j;
        break;
      }
      if (rec.merchantNormalized !== rf.merchantNormalized) continue;
      if (rec.amount < rf.amount - 0.01) continue;
      const recMs = Date.parse(`${rec.date}T00:00:00Z`);
      const diff = rfMs - recMs;
      if (diff >= 0 && diff <= 30 * 86_400_000) {
        const exactAmtBonus = Math.abs(rec.amount - rf.amount) <= 0.01 ? 0 : 1_000_000_000;
        const score = exactAmtBonus + diff;
        if (score < bestScore) {
          bestScore = score;
          bestIdx = j;
        }
      }
    }
    if (bestIdx >= 0) {
      const target = records[bestIdx];
      const net = Math.round((target.amount - rf.amount) * 100) / 100;
      refundsMatched++;
      if (net <= 0.01) {
        records.splice(bestIdx, 1);
      } else {
        target.amount = net;
      }
    }
  }

  records.sort((a, b) =>
    `${a.date} ${a.timeSec || a.time}`.localeCompare(`${b.date} ${b.timeSec || b.time}`)
  );

  return {
    records,
    detectedSource,
    skippedCount,
    refundsMatched,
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

  const pasted = parseCasualPastedLines(text);
  if (pasted.length > 0) {
    return { records: pasted, detectedSource: 'manual', skippedCount: 0 };
  }

  return parsed;
}

/**
 * Unified local-only file parser supporting:
 * - WeChat Pay `.xlsx` workbooks via `read-excel-file` (zero-CVE, browser-native)
 * - Alipay `.csv` (GB18030 / UTF-8) & `.tsv` / `.txt`
 * Enforces a 15 MB safety ceiling before reading into memory.
 */
export async function parseBillFile(file: File): Promise<CsvParseResult> {
  if (file.size > MAX_BILL_FILE_BYTES) {
    return {
      records: [],
      detectedSource: 'alipay',
      skippedCount: 0,
      warning: '文件超过 15 MB 安全上限，请按年度或分季度导出账单后再导入。',
    };
  }

  const buffer = await file.arrayBuffer();

  if (/\.xls$/i.test(file.name) || isLegacyXlsMagicBytes(buffer)) {
    return {
      records: [],
      detectedSource: 'wechat',
      skippedCount: 0,
      warning: '出于浏览器安全考虑，暂不支持旧版二进制 .xls，请在 Excel/WPS 另存为 .xlsx 或 .csv 后导入。',
    };
  }

  const looksLikeXlsx = /\.xlsx$/i.test(file.name) || isZipXlsxMagicBytes(buffer);
  if (looksLikeXlsx) {
    const { readSheet } = await import('read-excel-file/browser');
    const rows = await Promise.race([
      readSheet(file),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('XLSX_PARSE_TIMEOUT')), 15_000)
      ),
    ]);
    return parseBillRows(rows as unknown[][]);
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
      /^(?:(\d{4})[-./])?(\d{1,2})[-./月](\d{1,2})日?(?:\s+(\d{1,2}:\d{2})(?::(\d{2}))?)?\s+(.+?)\s+[¥￥]?(\d+(?:\.\d{1,2})?)\s*元?$/
    );
    if (!m) return;
    const [, yStr, moStr, dStr, timeStr = '18:30', secStr = '00', label, amtStr] = m;
    const y = yStr ? Number(yStr) : yearNow;
    const date = `${y}-${moStr.padStart(2, '0')}-${dStr.padStart(2, '0')}`;
    const amount = Number(amtStr);
    if (!Number.isFinite(amount) || amount <= 0) return;
    const clean = label.trim();
    const normTime = timeStr.length === 4 ? `0${timeStr}` : timeStr;
    records.push({
      id: `manual-${Date.now()}-${idx}`,
      date,
      time: normTime,
      timeSec: `${normTime}:${secStr}`,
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
 * Merge records from WeChat + Alipay + manual entries into one timeline.
 * - Exact same `orderHash` is always deduplicated (prevents re-importing the same file twice).
 * - Cross-source duplicates with exact second-level timestamp + amount + normalized merchant are collapsed.
 * - NEVER collapses two distinct rows from the SAME source in the same minute, preserving genuine double-charge alerts!
 */
export function mergeBillSources(lists: BillRecord[][]): {
  records: BillRecord[];
  dedupedCount: number;
} {
  const seenOrderHashes = new Set<string>();
  const seenCrossSource = new Map<string, BillRecord['source']>();
  const merged: BillRecord[] = [];
  let dedupedCount = 0;

  for (const list of lists) {
    for (const r of list) {
      if (r.orderHash) {
        const orderKey = `${r.source}|${r.orderHash}`;
        if (seenOrderHashes.has(orderKey)) {
          dedupedCount++;
          continue;
        }
        seenOrderHashes.add(orderKey);
      }

      const crossKey = `${r.date}|${r.timeSec || r.time}|${r.amount.toFixed(2)}|${r.merchantNormalized}`;
      const existingSource = seenCrossSource.get(crossKey);
      if (existingSource && existingSource !== r.source) {
        dedupedCount++;
        continue;
      }
      if (!existingSource) {
        seenCrossSource.set(crossKey, r.source);
      }
      merged.push(r);
    }
  }

  merged.sort((a, b) =>
    `${a.date} ${a.timeSec || a.time}`.localeCompare(`${b.date} ${b.timeSec || b.time}`)
  );
  return { records: merged, dedupedCount };
}
