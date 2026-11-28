import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { id as idDict } from '../i18n/id';
import { en as enDict } from '../i18n/en';
import { formatI18nTemplate } from '../i18n/errorMapper';
import { hapticSuccess } from './hapticService';
import type { AppLanguage } from './preferencesService';

export interface ScoreCardPayload {
  variant: 'arena' | 'daily' | 'duel_win' | 'duel_finish';
  score: number;
  accuracyPct: number;
  totalTimeMs: number;
  difficultyLabel: string;
  playerName: string;
  modeLabel: string;
  lang: AppLanguage;
  dailyEdition?: number;
  dailyDate?: string;
  dailyPattern?: string;
  dailyCode?: string;
  dailyStreak?: number;
  duelCode?: string;
  duelOpponentName?: string;
  stat1Override?: { label: string; value: string };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
  }
  ctx.closePath();
}

export async function renderScoreCardCanvas(
  payload: ScoreCardPayload
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => setTimeout(resolve, 250)),
    ]);
  }

  const dict = payload.lang === 'en' ? enDict : idDict;
  const W = 1080;
  const H = 1350;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D Canvas context unavailable');
  }

  const fontDisplay = '"Outfit", "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
  const fontBody = '"Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';

  // 1. Background Gradient (Dark Navy -> Indigo)
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#0F172A');
  bgGrad.addColorStop(0.55, '#1E1B4B');
  bgGrad.addColorStop(1, '#312E81');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Decorative glow circles matching brand banner
  ctx.fillStyle = 'rgba(99, 102, 241, 0.16)';
  ctx.beginPath();
  ctx.arc(930, 170, 260, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
  ctx.beginPath();
  ctx.arc(130, 1200, 240, 0, Math.PI * 2);
  ctx.fill();

  // Watermark math symbols
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.font = `800 100px ${fontDisplay}`;
  ctx.fillText('+ −', 790, 320);
  ctx.fillText('× ÷', 775, 450);
  ctx.fillText('x² √', 810, 570);

  // 2. Top Brand Row
  const logoGrad = ctx.createLinearGradient(88, 92, 184, 188);
  logoGrad.addColorStop(0, '#6366F1');
  logoGrad.addColorStop(1, '#4F46E5');
  drawRoundedRect(ctx, 88, 92, 96, 96, 26);
  ctx.fillStyle = logoGrad;
  ctx.fill();

  // White lightning bolt inside logo box
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(145, 110);
  ctx.lineTo(116, 148);
  ctx.lineTo(136, 148);
  ctx.lineTo(131, 174);
  ctx.lineTo(160, 136);
  ctx.lineTo(140, 136);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.font = `800 54px ${fontDisplay}`;
  ctx.fillText('MathRush', 206, 145);

  ctx.fillStyle = '#A5B4FC';
  ctx.font = `600 24px ${fontBody}`;
  ctx.fillText('mathrush.nekos.my.id', 206, 180);

  // 3. Variant Pill Badge
  const badgeText =
    payload.variant === 'daily'
      ? formatI18nTemplate(dict.scoreCard.badgeDaily, { edition: payload.dailyEdition ?? 1 })
      : payload.variant === 'duel_win'
      ? dict.scoreCard.badgeDuelWin
      : payload.variant === 'duel_finish'
      ? dict.scoreCard.badgeDuelFinish
      : dict.scoreCard.badgeBest;

  ctx.font = `800 24px ${fontBody}`;
  const pillW = Math.min(W - 176, Math.max(300, ctx.measureText(badgeText).width + 64));
  const pillX = (W - pillW) / 2;
  drawRoundedRect(ctx, pillX, 250, pillW, 56, 28);
  ctx.fillStyle =
    payload.variant === 'duel_win'
      ? 'rgba(16, 185, 129, 0.22)'
      : 'rgba(99, 102, 241, 0.24)';
  ctx.fill();
  ctx.strokeStyle =
    payload.variant === 'duel_win' ? 'rgba(52, 211, 153, 0.65)' : 'rgba(129, 140, 248, 0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = payload.variant === 'duel_win' ? '#6EE7B7' : '#E0E7FF';
  ctx.textAlign = 'center';
  ctx.fillText(badgeText.toUpperCase(), W / 2, 287);

  // 4. Center Hero Score Card
  drawRoundedRect(ctx, 88, 344, W - 176, payload.dailyPattern ? 590 : 410, 40);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = `800 24px ${fontBody}`;
  ctx.fillText(dict.scoreCard.labelScore, W / 2, 412);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 124px ${fontDisplay}`;
  ctx.fillText(payload.score.toLocaleString(dict.locale), W / 2, 542);

  ctx.fillStyle = '#A5B4FC';
  ctx.font = `700 26px ${fontBody}`;
  const subDetail = payload.duelOpponentName
    ? `${payload.modeLabel} · vs ${payload.duelOpponentName}`
    : payload.dailyDate
    ? `${payload.dailyDate}`
    : payload.modeLabel;
  ctx.fillText(subDetail, W / 2, 594);

  // Optional 5x3 Daily Challenge Visual Tiles
  if (payload.dailyPattern) {
    const tileSize = 58;
    const gap = 14;
    const gridW = 5 * tileSize + 4 * gap;
    const startX = (W - gridW) / 2;
    const startY = 640;

    for (let i = 0; i < 15; i += 1) {
      const ch = payload.dailyPattern[i] ?? 'R';
      const row = Math.floor(i / 5);
      const col = i % 5;
      const tx = startX + col * (tileSize + gap);
      const ty = startY + row * (tileSize + gap);
      drawRoundedRect(ctx, tx, ty, tileSize, tileSize, 14);
      ctx.fillStyle = ch === 'G' ? '#10B981' : ch === 'Y' ? '#F59E0B' : '#EF4444';
      ctx.fill();
    }
  }

  // 5. Three Stat Tiles
  const statY = payload.dailyPattern ? 972 : 806;
  const cardGap = 24;
  const statW = (W - 176 - cardGap * 2) / 3;
  const statH = 160;

  const stats = [
    payload.stat1Override
      ? {
          label: payload.stat1Override.label,
          val: payload.stat1Override.value,
          accent: '#34D399',
        }
      : {
          label: dict.scoreCard.labelAccuracy,
          val: `${payload.accuracyPct}%`,
          accent: '#34D399',
        },
    {
      label: dict.scoreCard.labelTime,
      val: `${(payload.totalTimeMs / 1000).toFixed(1)}s`,
      accent: '#60A5FA',
    },
    payload.variant === 'daily' && payload.dailyStreak
      ? {
          label: dict.scoreCard.labelStreak,
          val: `${payload.dailyStreak}d`,
          accent: '#FBBF24',
        }
      : {
          label: dict.scoreCard.labelTier,
          val: payload.difficultyLabel,
          accent: '#C084FC',
        },
  ];

  stats.forEach((st, idx) => {
    const sx = 88 + idx * (statW + cardGap);
    drawRoundedRect(ctx, sx, statY, statW, statH, 28);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = st.accent;
    ctx.font = `800 44px ${fontDisplay}`;
    ctx.fillText(st.val, sx + statW / 2, statY + 86);

    ctx.fillStyle = '#94A3B8';
    ctx.font = `700 22px ${fontBody}`;
    ctx.fillText(st.label, sx + statW / 2, statY + 128);
  });

  // 6. Player & Brand Footer
  const playerY = statY + 215;
  ctx.fillStyle = '#E2E8F0';
  ctx.font = `700 28px ${fontBody}`;
  ctx.fillText(`⚡ ${payload.playerName}`, W / 2, playerY);

  ctx.fillStyle = '#64748B';
  ctx.font = `600 22px ${fontBody}`;
  ctx.fillText('mathrush.nekos.my.id · nekos dev', W / 2, 1285);

  return canvas;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Base64 conversion failed'));
    reader.readAsDataURL(blob);
  });
}

export async function shareScoreCard(
  payload: ScoreCardPayload
): Promise<'shared' | 'downloaded'> {
  const dict = payload.lang === 'en' ? enDict : idDict;
  const canvas = await renderScoreCardCanvas(payload);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 0.95)
  );
  if (!blob) throw new Error('PNG encoding failed');

  const fileName = `MathRush-Score-${Date.now()}.png`;

  if (Capacitor.isNativePlatform()) {
    const base64 = await blobToBase64(blob);
    const written = await Filesystem.writeFile({
      path: fileName,
      data: base64,
      directory: Directory.Cache,
    });
    await Share.share({
      title: 'MathRush Score Card',
      text: `${payload.modeLabel} — ${payload.score.toLocaleString(dict.locale)}`,
      files: [written.uri],
      dialogTitle: dict.scoreCard.shareCardBtn,
    });
    hapticSuccess();
    return 'shared';
  }

  const file = new File([blob], 'MathRush-Score.png', { type: 'image/png' });
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] }) &&
    typeof navigator.share === 'function'
  ) {
    try {
      await navigator.share({
        title: 'MathRush Score Card',
        text: `${payload.modeLabel} — ${payload.score.toLocaleString(dict.locale)} · https://mathrush.nekos.my.id`,
        files: [file],
      });
      hapticSuccess();
      return 'shared';
    } catch {
      // Fallback to direct PNG download if Web Share dismissed or blocked
    }
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'MathRush-Score.png';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  hapticSuccess();
  return 'downloaded';
}
