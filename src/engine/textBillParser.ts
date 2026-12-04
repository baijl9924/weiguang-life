import type { BillRecord } from '../types';
import { normalizeMerchant } from '../data/sampleLedger';

export interface TextBillParseResult {
  records: BillRecord[];
  ignoredLines: number;
}

export const SAMPLE_PASTE_BILL_TEXT = [
  '2026-08-19 12:14 街角炭烤拌饭屋 -36.00 微信',
  '2026-08-19 12:18 街角炭烤拌饭屋 -36.00 微信',
  '2026-09-06 10:00 轻影视频连续包月 ¥25.00 支付宝',
  '2026-10-06 10:00 轻影视频连续包月 ¥25.00 支付宝',
  '2026-11-06 10:00 轻影视频连续包月 ¥25.00 支付宝',
  '2026-11-18 14:32 瑞幸咖啡 19.9元 微信',
].join('\n');

function inferCategoryFromText(merchant: string): string {
  if (/(自动续费|连续包月|会员|网盘|云端|云相册|视频|音乐)/.test(merchant)) return '数字订阅';
  if (/(地铁|公交|打车|滴滴|12306|铁路|航空|单车)/.test(merchant)) return '日常通勤';
  if (/(咖啡|奶茶|拿铁|饭|面|馄饨|火锅|烧烤|食堂|吐司|外卖|小吃|餐饮)/.test(merchant)) return '餐饮美食';
  if (/(超市|盒马|山姆|菜站|菜场|生鲜|便利店)/.test(merchant)) return '柴米油盐';
  return '日常消费';
}

/**
 * Zero-friction everyday bill text / screenshot-OCR / SMS paste parser.
 * Lets ordinary users paste 3..200 copied lines from Alipay/WeChat bill screens or bank SMS
 * without needing to export .xlsx/.csv files first!
 */
export function parsePastedBillText(rawText: string, defaultYear = '2026'): TextBillParseResult {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const records: BillRecord[] = [];
  let ignoredLines = 0;

  lines.forEach((line, idx) => {
    // Ignore pure income/refund lines
    if (/(?:收入|退款成功|转入|红包退回|\+\s*[¥￥]?\d)/.test(line)) {
      ignoredLines += 1;
      return;
    }

    // Extract date: YYYY-MM-DD, YYYY/MM/DD, MM-DD, MM.DD, M月D日
    let dateStr = `${defaultYear}-11-01`;
    let remaining = line;
    const fullDateMatch = remaining.match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?/);
    if (fullDateMatch) {
      dateStr = `${fullDateMatch[1]}-${String(Number(fullDateMatch[2])).padStart(2, '0')}-${String(Number(fullDateMatch[3])).padStart(2, '0')}`;
      remaining = remaining.replace(fullDateMatch[0], ' ');
    } else {
      const shortDateMatch = remaining.match(/(?:^|\s)(\d{1,2})[-.月](\d{1,2})日?(?=\s|$)/);
      if (shortDateMatch) {
        const m = Number(shortDateMatch[1]);
        const d = Number(shortDateMatch[2]);
        if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
          dateStr = `${defaultYear}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          remaining = remaining.replace(shortDateMatch[0], ' ');
        }
      }
    }

    // Extract time: HH:MM(:SS)
    let timeStr = '12:00';
    const timeMatch = remaining.match(/(\d{1,2}):(\d{2})(?::\d{2})?/);
    if (timeMatch) {
      const hh = Math.min(23, Math.max(0, Number(timeMatch[1])));
      const mm = Math.min(59, Math.max(0, Number(timeMatch[2])));
      timeStr = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      remaining = remaining.replace(timeMatch[0], ' ');
    }

    // Extract source hint
    const source: BillRecord['source'] = /支付宝|花呗|余额宝/i.test(line)
      ? 'alipay'
      : /微信|零钱/i.test(line)
        ? 'wechat'
        : 'manual';
    remaining = remaining.replace(/(支付宝|微信支付|微信|花呗|余额宝|零钱)/g, ' ');

    // Extract amount: -36.00, ¥25.00, 19.9元, 28块, or trailing number
    const amountMatch =
      remaining.match(/(?:支出|消费|扣款|付款)?\s*[-−]?\s*[¥￥]\s*(\d+(?:\.\d{1,2})?)/) ||
      remaining.match(/[-−]\s*(\d+(?:\.\d{1,2})?)/) ||
      remaining.match(/(\d+(?:\.\d{1,2})?)\s*(?:元|块|RMB)/i) ||
      remaining.match(/(?:^|\s)(\d+(?:\.\d{1,2})?)(?=\s|$)/);

    if (!amountMatch) {
      ignoredLines += 1;
      return;
    }

    const amount = Number(amountMatch[1]);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 500000) {
      ignoredLines += 1;
      return;
    }
    remaining = remaining.replace(amountMatch[0], ' ');

    // Remaining clean text becomes merchant
    const merchantRaw = remaining
      .replace(/[【】\[\]「」()（）,，;；|｜]/g, ' ')
      .replace(/(支出|消费|付款成功|支付成功|交易成功|账单|扣款)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!merchantRaw || merchantRaw.length < 1) {
      ignoredLines += 1;
      return;
    }

    const merchant = merchantRaw.slice(0, 32);
    const merchantNormalized = normalizeMerchant(merchant);
    records.push({
      id: `paste-${dateStr}-${idx}-${Math.round(amount * 100)}`,
      date: dateStr,
      time: timeStr,
      merchant,
      merchantNormalized,
      item: merchant,
      category: inferCategoryFromText(merchantNormalized),
      amount,
      source,
    });
  });

  return { records, ignoredLines };
}
