/**
 * Regex PII Scrubber for Weiguang Life Agent.
 *
 * Strips ONLY truly sensitive personal identifiers before sending a structured
 * bill summary or user question to Cloud AI:
 * - 18-digit Chinese national ID numbers
 * - 16~19-digit bank card numbers (contiguous or space/hyphen-grouped)
 * - 11-digit Chinese mobile phone numbers (with optional +86 / spacing)
 * - Email addresses
 * - Long numeric account / transaction / order IDs (14+ contiguous digits)
 *
 * Intentionally PRESERVES merchant names, categories, yuan amounts, dates,
 * times, and city names so the LLM can actually understand the user's life
 * and produce meaningful, grounded summaries and answers.
 */

export interface PiiScrubResult {
  text: string;
  redactedCount: number;
}

const PII_PATTERNS: Array<{ re: RegExp; replacement: string }> = [
  // 18-digit Chinese resident ID card (birth year 19xx/20xx)
  {
    re: /(?<!\d)[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)/g,
    replacement: '[身份证已脱敏]',
  },
  // 16~19-digit bank card numbers (contiguous or grouped by spaces/hyphens)
  {
    re: /(?<!\d)(?:[3-6]\d{3}(?:[\s-]?\d{4}){3}(?:[\s-]?\d{1,3})?)(?!\d)/g,
    replacement: '[银行卡已脱敏]',
  },
  // Email addresses
  {
    re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
    replacement: '[邮箱已脱敏]',
  },
  // 11-digit Chinese mobile numbers (optional +86 / 86 prefix and space/hyphen separators)
  {
    re: /(?<!\d)(?:\+?86[\s-]?)?1[3-9]\d[\s-]?\d{4}[\s-]?\d{4}(?!\d)/g,
    replacement: '[手机号已脱敏]',
  },
  // Remaining long contiguous numeric sequences (14+ digits: order IDs, account IDs, tracking numbers)
  {
    re: /(?<!\d)\d{14,}(?!\d)/g,
    replacement: '[单号已脱敏]',
  },
];

export function scrubSensitivePii(raw: string): PiiScrubResult {
  let text = String(raw ?? '');
  let redactedCount = 0;

  for (const { re, replacement } of PII_PATTERNS) {
    text = text.replace(re, () => {
      redactedCount += 1;
      return replacement;
    });
  }

  return { text, redactedCount };
}
