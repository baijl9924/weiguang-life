import type { LifeAnalysis, SeasonId } from '../types';
import { resolveAssetUrl } from './assetUrl';

export type PosterFinishId = 'paper' | 'midnight' | 'holo';

const KINSOKU_NO_START = new Set([
  '。', '，', '、', '；', '：', '！', '？', '》', '」', '】', '）', '”', '’', '…', '·', '.', ',', ';', ':', '!', '?', ')',
]);

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const ch of text) {
    const test = cur + ch;
    if (ctx.measureText(test).width > maxWidth && cur.length > 0) {
      if (KINSOKU_NO_START.has(ch)) {
        if (cur.length > 2) {
          lines.push(cur.slice(0, -2));
          cur = cur.slice(-2) + ch;
        } else if (cur.length > 1) {
          lines.push(cur.slice(0, -1));
          cur = cur.slice(-1) + ch;
        } else {
          lines.push(test);
          cur = '';
        }
      } else {
        lines.push(cur);
        cur = ch;
      }
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length >= 2) {
    const last = lines[lines.length - 1];
    const prev = lines[lines.length - 2];
    const lastNonPunct = [...last].filter((c) => !KINSOKU_NO_START.has(c)).length;
    if (lastNonPunct <= 1 && prev.length >= 6) {
      const moved = prev.slice(-2);
      lines[lines.length - 2] = prev.slice(0, -2);
      lines[lines.length - 1] = moved + last;
    }
  }
  return lines;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * 100% WYSIWYG Editorial 9:16 (900x1600) Annual Report Poster Canvas Renderer.
 * Faithfully matches all 3 collectible finishes ('paper' | 'midnight' | 'holo'),
 * refined magazine 3-column fine-line metrics, aura color orb, exact 5 lines, and chosen film title.
 */
export async function renderReceiptPosterDataUrl(
  analysis: LifeAnalysis,
  whisper: string,
  _season: SeasonId,
  customFilmTitle?: string,
  finish: PosterFinishId = 'paper'
): Promise<string> {
  const effectiveTitle = customFilmTitle || analysis.annualFilm.filmTitle;
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed gracefully with fallback fonts
    }
  }
  const W = 900;
  const H = 1600;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const yearStr = analysis.dateEnd.slice(0, 4) || '2026';
  const topGap = analysis.reunions[0]?.gapDays ?? 0;
  const { aura } = analysis.annualFilm;
  const isDark = finish === 'midnight';
  const isHolo = finish === 'holo';

  // 1. Finish-Specific Editorial Backdrop
  const [deskImg, panoramaImg] = await Promise.all([
    loadImage(resolveAssetUrl('./art/desk-receipt-bg.webp')),
    loadImage(resolveAssetUrl('./art/prologue-panorama.webp')),
  ]);

  if (isHolo) {
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#F7ECFA');
    bg.addColorStop(0.45, '#EAF3FE');
    bg.addColorStop(1, '#FBF2E6');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const orb1 = ctx.createRadialGradient(180, 260, 20, 180, 260, 420);
    orb1.addColorStop(0, `${aura.hexPrimary}44`);
    orb1.addColorStop(1, 'transparent');
    ctx.fillStyle = orb1;
    ctx.fillRect(0, 0, W, H);

    const orb2 = ctx.createRadialGradient(740, 1280, 20, 740, 1280, 460);
    orb2.addColorStop(0, `${aura.hexSecondary}38`);
    orb2.addColorStop(1, 'transparent');
    ctx.fillStyle = orb2;
    ctx.fillRect(0, 0, W, H);
  } else if (isDark) {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#110D1E');
    bg.addColorStop(0.5, '#090711');
    bg.addColorStop(1, '#120C1E');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const halo = ctx.createRadialGradient(W / 2, 240, 20, W / 2, 240, 560);
    halo.addColorStop(0, `${aura.hexPrimary}36`);
    halo.addColorStop(1, 'transparent');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);
  } else if (deskImg) {
    const scale = Math.max(W / deskImg.width, H / deskImg.height);
    const dw = deskImg.width * scale;
    const dh = deskImg.height * scale;
    ctx.drawImage(deskImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
    ctx.fillStyle = 'rgba(18, 12, 26, 0.30)';
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = '#1B131C';
    ctx.fillRect(0, 0, W, H);
  }

  // 2. Collector Ticket Body (Serrated Paper / Crisp Midnight Foil / Pearl Holo)
  const rx = 84;
  const ry = 82;
  const rw = W - rx * 2;
  const rh = 1416;
  const teeth = 30;
  const toothW = rw / teeth;
  const toothH = 14;

  ctx.save();
  ctx.shadowColor = isHolo ? 'rgba(72, 42, 132, 0.28)' : 'rgba(6, 3, 14, 0.72)';
  ctx.shadowBlur = 54;
  ctx.shadowOffsetY = 22;
  if (isHolo) {
    const holoBody = ctx.createLinearGradient(rx, ry, rx + rw * 0.4, ry + rh);
    holoBody.addColorStop(0, '#FCF6FF');
    holoBody.addColorStop(0.32, '#EAF2FF');
    holoBody.addColorStop(0.60, '#FEF5E7');
    holoBody.addColorStop(0.82, '#F3EBFF');
    holoBody.addColorStop(1, '#F3EBFF');
    ctx.fillStyle = holoBody;
  } else {
    ctx.fillStyle = isDark ? '#171226' : '#FCF7EC';
  }

  ctx.beginPath();
  ctx.moveTo(rx, ry);
  ctx.lineTo(rx + rw, ry);
  ctx.lineTo(rx + rw, ry + rh);
  if (!isDark) {
    for (let i = teeth - 1; i >= 0; i--) {
      const xEnd = rx + i * toothW;
      const xMid = xEnd + toothW / 2;
      ctx.lineTo(xMid, ry + rh + toothH);
      ctx.lineTo(xEnd, ry + rh);
    }
  } else {
    ctx.lineTo(rx, ry + rh);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  if (isDark) {
    ctx.save();
    ctx.strokeStyle = 'rgba(252, 232, 186, 0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.restore();
  } else if (isHolo) {
    ctx.save();
    const sheen = ctx.createLinearGradient(rx, ry + 120, rx + rw, ry + rh - 180);
    sheen.addColorStop(0.15, 'rgba(255, 130, 198, 0.0)');
    sheen.addColorStop(0.32, 'rgba(255, 130, 198, 0.16)');
    sheen.addColorStop(0.46, 'rgba(255, 232, 152, 0.18)');
    sheen.addColorStop(0.58, 'rgba(94, 234, 212, 0.16)');
    sheen.addColorStop(0.72, 'rgba(125, 211, 252, 0.16)');
    sheen.addColorStop(0.84, 'rgba(192, 132, 252, 0.0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(rx, ry, rw, rh - 18);
    // Stroke ONLY top, left & right edges so no horizontal seam slices across serrated teeth!
    ctx.strokeStyle = 'rgba(154, 124, 226, 0.52)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(rx + 1, ry + rh);
    ctx.lineTo(rx + 1, ry + 1);
    ctx.lineTo(rx + rw - 1, ry + 1);
    ctx.lineTo(rx + rw - 1, ry + rh);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Embedded 4-Season Panoramic Still Banner
  const bannerH = 228;
  ctx.save();
  ctx.beginPath();
  ctx.rect(rx, ry, rw, bannerH);
  ctx.clip();
  if (panoramaImg) {
    const scale = Math.max(rw / panoramaImg.width, bannerH / panoramaImg.height);
    const pw = panoramaImg.width * scale;
    const ph = panoramaImg.height * scale;
    ctx.drawImage(panoramaImg, rx + (rw - pw) / 2, ry + (bannerH - ph) / 2, pw, ph);
  } else {
    ctx.fillStyle = '#1E1630';
    ctx.fillRect(rx, ry, rw, bannerH);
  }
  const scrim = ctx.createLinearGradient(0, ry, 0, ry + bannerH);
  scrim.addColorStop(0, isHolo ? 'rgba(16, 11, 24, 0.58)' : 'rgba(16, 11, 24, 0.24)');
  scrim.addColorStop(0.32, 'rgba(16, 11, 24, 0.26)');
  scrim.addColorStop(0.62, 'rgba(16, 11, 24, 0.58)');
  scrim.addColorStop(1, 'rgba(16, 11, 24, 0.92)');
  ctx.fillStyle = scrim;
  ctx.fillRect(rx, ry, rw, bannerH);
  ctx.restore();

  ctx.textAlign = 'center';
  if (isHolo) {
    ctx.fillStyle = 'rgba(252, 232, 186, 0.85)';
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.fillText(`典藏编号 ${yearStr}-001 · 全息限定`, W / 2, ry + 34);
  }
  ctx.fillStyle = '#FCE8BA';
  ctx.font = '600 44px "Noto Serif SC", "LXGW WenKai Screen", "Songti SC", serif';
  ctx.fillText(effectiveTitle, W / 2, ry + bannerH - 64);

  ctx.fillStyle = 'rgba(255, 248, 234, 0.94)';
  ctx.font = '400 21px "LXGW WenKai Screen", "Noto Sans SC", sans-serif';
  ctx.fillText(
    `${yearStr} 年度生活报告  ·  ${analysis.annualFilm.personaTag}`,
    W / 2,
    ry + bannerH - 26
  );

  const px = rx + 52;
  const innerW = rw - 104;
  let y = ry + bannerH + 34;

  // Color tokens synced with DOM finish
  const inkMain = isDark ? '#FFF8EC' : isHolo ? '#221830' : '#241D1A';
  const inkMuted = isDark ? '#BEB09B' : isHolo ? '#6B5C7B' : '#6A5B4E';
  const accentNum = isDark ? '#FCE8BA' : '#A62434';
  const ruleColor = isDark ? 'rgba(255,255,255,0.18)' : 'rgba(42,28,18,0.18)';

  // 4. Aura Color Editorial Strip
  ctx.save();
  const dotR = 12;
  const dotGrad = ctx.createRadialGradient(px + dotR - 3, y + 14 - 3, 2, px + dotR, y + 14, dotR);
  dotGrad.addColorStop(0, aura.hexGlow);
  dotGrad.addColorStop(0.6, aura.hexPrimary);
  dotGrad.addColorStop(1, aura.hexSecondary);
  ctx.fillStyle = dotGrad;
  ctx.beginPath();
  ctx.arc(px + dotR, y + 14, dotR, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.fillStyle = inkMain;
  ctx.font = '600 20px "Noto Sans SC", sans-serif';
  ctx.fillText(`年度光谱色 · ${aura.name}`, px + 34, y + 21);

  ctx.textAlign = 'right';
  ctx.fillStyle = inkMuted;
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText(`全年总支出 ¥${analysis.practical.totalSpend.toLocaleString()}`, px + innerW, y + 21);
  ctx.restore();

  y += 46;

  // 5. Refined Editorial Magazine 3-Column Fine-Line Metrics (ZERO heavy red/blue/green blocks!)
  ctx.save();
  ctx.strokeStyle = ruleColor;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(px, y);
  ctx.lineTo(px + innerW, y);
  ctx.stroke();

  const colW = innerW / 3;
  const stats = [
    { num: `${analysis.totalQuietDays} 天`, label: '零消费留白' },
    {
      num: analysis.favoritePlace
        ? `${analysis.favoritePlace.visitCount} 次`
        : `${analysis.firstTimes.length} 次`,
      label: analysis.favoritePlace ? '最偏爱老店' : '人生第一次',
    },
    {
      num: topGap > 0 ? `${topGap} 天` : `${analysis.reunions.length} 处`,
      label: '久违重逢',
    },
  ];

  stats.forEach((st, idx) => {
    const cx = px + idx * colW + colW / 2;
    if (idx > 0) {
      ctx.beginPath();
      ctx.moveTo(px + idx * colW, y + 16);
      ctx.lineTo(px + idx * colW, y + 92);
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = idx === 0 ? accentNum : inkMain;
    ctx.font = '700 32px "Noto Serif SC", "LXGW WenKai Screen", serif';
    ctx.fillText(st.num, cx, y + 50);

    ctx.fillStyle = inkMuted;
    ctx.font = '500 17px "Noto Sans SC", sans-serif';
    ctx.fillText(st.label, cx, y + 82);
  });

  y += 108;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(px, y);
  ctx.lineTo(px + innerW, y);
  ctx.stroke();
  ctx.restore();

  y += 44;

  // 6. Exact 5 Curated Life Highlights & ¥0.00 Quiet Days (100% synced with DOM preview!)
  const lines = analysis.receiptLines.slice(0, 5);
  for (const item of lines) {
    ctx.fillStyle = inkMuted;
    ctx.font = '500 19px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(item.dateShort, px, y);

    ctx.fillStyle = item.isZeroGlimmer ? (isDark ? '#F48453' : '#A62434') : inkMain;
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`¥${item.amount.toFixed(2)}`, px + innerW, y);

    y += 34;
    ctx.fillStyle = inkMain;
    ctx.font = item.isZeroGlimmer
      ? '600 24px "Noto Serif SC", "Songti SC", serif'
      : '500 23px "Noto Sans SC", sans-serif';
    ctx.textAlign = 'left';
    const wrappedTitle = wrapLines(ctx, item.label, innerW - 14);
    for (const ln of wrappedTitle.slice(0, 2)) {
      ctx.fillText(ln, px, y);
      y += 34;
    }

    if (item.sublabel) {
      ctx.fillStyle = inkMuted;
      ctx.font = '400 18px "Noto Sans SC", sans-serif';
      ctx.fillText(item.sublabel.slice(0, 32), px, y - 2);
      y += 26;
    }
    y += 22;
  }

  // 7. Closing Whisper + Double-Border Seal (clamped strictly above barcode so long copy NEVER collides!)
  const barY = ry + rh - 96;
  y = Math.min(Math.max(y + 12, ry + rh - 332), barY - 196);
  ctx.save();
  ctx.strokeStyle = ruleColor;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(px, y);
  ctx.lineTo(px + innerW, y);
  ctx.stroke();
  ctx.restore();

  y += 42;
  ctx.fillStyle = inkMain;
  ctx.font = '400 22px "LXGW WenKai Screen", "Noto Serif SC", "Songti SC", serif';
  ctx.textAlign = 'left';
  const whisperLines = wrapLines(ctx, whisper, innerW - 122);
  const maxWhisperLines = Math.max(2, Math.min(4, Math.floor((barY - 26 - y) / 34) + 1));
  for (const ln of whisperLines.slice(0, maxWhisperLines)) {
    ctx.fillText(ln, px, y);
    y += 34;
  }

  const sealColor = isDark ? '#FCE8BA' : '#A62434';
  const sealSize = 88;
  const sealX = px + innerW - sealSize;
  const sealY = ry + rh - 246;
  ctx.save();
  ctx.translate(sealX + sealSize / 2, sealY + sealSize / 2);
  ctx.rotate(-0.08);
  ctx.strokeStyle = sealColor;
  ctx.lineWidth = 3.2;
  ctx.strokeRect(-sealSize / 2, -sealSize / 2, sealSize, sealSize);
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-sealSize / 2 + 6, -sealSize / 2 + 6, sealSize - 12, sealSize - 12);
  ctx.fillStyle = sealColor;
  ctx.font = '700 25px "Noto Serif SC", "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('好好', 0, -15);
  ctx.fillText('生活', 0, 17);
  ctx.restore();

  // 8. Cinema Ticket Barcode Strip + Privacy Colophon
  const bars = [4, 2, 3, 5, 2, 3, 2, 4, 3, 2, 6, 3, 2, 4, 2, 3, 4, 2, 3, 5, 2, 3, 4, 2, 3, 2, 4, 3, 5, 2, 3];
  const totalBarW = bars.reduce((a, b) => a + b + 3, 0);
  let bx = (W - totalBarW) / 2;
  ctx.fillStyle = isDark ? 'rgba(252, 232, 186, 0.72)' : 'rgba(42, 34, 29, 0.78)';
  for (const bw of bars) {
    ctx.fillRect(bx, barY, bw, 34);
    bx += bw + 3;
  }

  ctx.fillStyle = inkMuted;
  ctx.font = '500 17px "JetBrains Mono", "Noto Sans SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    analysis.isSample
      ? `微光慢账 · ${yearStr} 年度生活报告 · 示例放映`
      : analysis.practical.dualSourceMerged
        ? `微光慢账 · ${yearStr} 微信+支付宝合并 · 正则脱敏不落库`
        : `微光慢账 · ${yearStr} 年度生活报告 · 原始文件仅存本地`,
    W / 2,
    ry + rh - 30
  );

  return canvas.toDataURL('image/png');
}
