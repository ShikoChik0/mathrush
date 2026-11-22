import type { LocalSessionRecord } from '../db/localDb';
import { OPERATION_LABELS, type ConcreteOperation } from './mathrushEngine';
import { MATH_TRICKS, type MathTrick } from '../data/trickLibrary';

export interface OperationTelemetry {
  op: ConcreteOperation;
  label: string;
  total: number;
  correct: number;
  accuracyPct: number;
  avgMs: number;
  skipRatePct: number;
  weaknessScore: number;
}

export interface CoachReport {
  hasEnoughData: boolean;
  totalAnalyzedGames: number;
  totalAnalyzedQuestions: number;
  overallAvgMs: number;
  overallAccuracyPct: number;
  speedTrendPct: number | null; // Positif = makin cepat, Negatif = melambat
  headline: string;
  summaryText: string;
  opStats: OperationTelemetry[];
  strengthOp: OperationTelemetry | null;
  weakestOp: OperationTelemetry | null;
  recommendedTricks: MathTrick[];
  dailyTips: string[];
}

export function generateCoachReport(sessions: LocalSessionRecord[]): CoachReport {
  const allLogs = sessions.flatMap((s) => s.logs);
  const totalQ = allLogs.length;

  if (sessions.length === 0 || totalQ < 5) {
    return {
      hasEnoughData: false,
      totalAnalyzedGames: sessions.length,
      totalAnalyzedQuestions: totalQ,
      overallAvgMs: 0,
      overallAccuracyPct: 100,
      speedTrendPct: null,
      headline: 'Mulai Main untuk Kalibrasi AI Coach',
      summaryText:
        'Selesaikan minimal 1 permainan (5 soal) di Arena agar AI Coach bisa memetakan kecepatan otakmu di tiap jenis operasi matematika.',
      opStats: [],
      strengthOp: null,
      weakestOp: null,
      recommendedTricks: MATH_TRICKS.slice(0, 3),
      dailyTips: [
        'Biasakan mengetik langsung tanpa melihat papan tombol agar refleks jari menyatu dengan otak.',
        'Mulai dari Mode Waktu 30 Detik level Mudah atau Sedang untuk membangun ritme awal.',
      ],
    };
  }

  // 1. Agregasi per operasi
  const buckets = new Map<ConcreteOperation, { total: number; correct: number; totalMs: number }>();

  let overallCorrect = 0;
  let overallMs = 0;

  for (const log of allLogs) {
    overallMs += log.timeTakenMs;
    if (log.isCorrect) overallCorrect += 1;

    const b = buckets.get(log.op) ?? { total: 0, correct: 0, totalMs: 0 };
    b.total += 1;
    if (log.isCorrect) b.correct += 1;
    b.totalMs += log.timeTakenMs;
    buckets.set(log.op, b);
  }

  const overallAvgMs = Math.round(overallMs / totalQ);
  const overallAccuracyPct = Math.round((overallCorrect / totalQ) * 1000) / 10;

  const opStats: OperationTelemetry[] = Array.from(buckets.entries())
    .map(([op, b]) => {
      const avgMs = Math.round(b.totalMs / b.total);
      const accuracyPct = Math.round((b.correct / b.total) * 1000) / 10;
      const skipRatePct = Math.round(((b.total - b.correct) / b.total) * 1000) / 10;
      // Skor kelemahan: kombinasi waktu lambat + tingginya skip rate
      const weaknessScore = avgMs * (1 + (skipRatePct / 100) * 1.6);
      return {
        op,
        label: OPERATION_LABELS[op],
        total: b.total,
        correct: b.correct,
        accuracyPct,
        avgMs,
        skipRatePct,
        weaknessScore,
      };
    })
    .sort((a, b) => b.weaknessScore - a.weaknessScore);

  // Filter operasi yang minimal pernah muncul 2 kali agar tidak bias 1 soal kebetulan
  const reliableOps = opStats.filter((o) => o.total >= 2);
  const pool = reliableOps.length > 0 ? reliableOps : opStats;

  const weakestOp = pool[0] ?? null;
  const strengthOp =
    [...pool].sort((a, b) => a.weaknessScore - b.weaknessScore)[0] ?? null;

  // 2. Tren kecepatan (bandingkan 3 game terbaru vs 3 game sebelumnya)
  let speedTrendPct: number | null = null;
  if (sessions.length >= 4) {
    const recent3 = sessions.slice(0, 3);
    const prevSlice = sessions.slice(3, 6);
    const recentAvg = recent3.reduce((s, r) => s + r.avgSpeedMs, 0) / recent3.length;
    const prevAvg = prevSlice.reduce((s, r) => s + r.avgSpeedMs, 0) / prevSlice.length;
    if (prevAvg > 0) {
      speedTrendPct = Math.round(((prevAvg - recentAvg) / prevAvg) * 100);
    }
  }

  // 3. Rekomendasi trik otomatis sesuai operasi terlemah
  const matchingTricks = weakestOp
    ? MATH_TRICKS.filter((t) => t.relatedOps.includes(weakestOp.op))
    : [];
  const recommendedTricks =
    matchingTricks.length > 0 ? matchingTricks.slice(0, 3) : MATH_TRICKS.slice(0, 3);

  // 4. Diagnosis personal
  let headline = 'Ritme Hitungmu Stabil & Terukur';
  let summaryText = `Rata-rata kecepatanmu saat ini ${(overallAvgMs / 1000).toFixed(2)} detik/soal dengan akurasi ${overallAccuracyPct}%.`;

  if (overallAccuracyPct < 80) {
    headline = 'Fokus Jaga Akurasi di Atas 85%';
    summaryText = `Tingkat Lewati/Skip masih cukup tinggi (${(100 - overallAccuracyPct).toFixed(1)}%). Menahan ritme 0,3 detik lebih tenang justru akan menghindari penalti skor < 75% dan menaikkan poin akhirmu.`;
  } else if (weakestOp && strengthOp && weakestOp.op !== strengthOp.op && weakestOp.avgMs > strengthOp.avgMs * 1.45) {
    const ratio = (weakestOp.avgMs / Math.max(1, strengthOp.avgMs)).toFixed(1);
    headline = `Kelemahan Terdeteksi: ${weakestOp.label}`;
    summaryText = `Kamu ${ratio}x lebih lambat pada ${weakestOp.label} (${(weakestOp.avgMs / 1000).toFixed(2)}d) dibanding ${strengthOp.label} (${(strengthOp.avgMs / 1000).toFixed(2)}d). Fokus latih trik di bawah untuk langsung mendongkrak skor!`;
  } else if (overallAvgMs < 1600 && overallAccuracyPct >= 92) {
    headline = 'Refleks Kilat — Siap Naik Tingkat!';
    summaryText = `Kecepatanmu ${(overallAvgMs / 1000).toFixed(2)}d/soal dengan akurasi ${overallAccuracyPct}% sudah sangat tajam. Coba tantang dirimu di tingkat kesulitan lebih tinggi atau Mode Insane (20x)!`;
  }

  const dailyTips: string[] = [];
  if (weakestOp) {
    dailyTips.push(
      `Latih khusus ${weakestOp.label} selama 2 menit di Mode Latihan Zen sebelum masuk Mode Ranked.`
    );
  }
  if (speedTrendPct !== null && speedTrendPct > 5) {
    dailyTips.push(
      `Tren positif! Kecepatanmu meningkat ${speedTrendPct}% pada 3 permainan terakhir dibanding sesi sebelumnya.`
    );
  } else if (speedTrendPct !== null && speedTrendPct < -8) {
    dailyTips.push(
      `Kecepatanmu sedikit menurun ${Math.abs(speedTrendPct)}% akhir-akhir ini. Coba istirahatkan mata sejenak atau pemanasan di Perpustakaan Trik.`
    );
  }
  dailyTips.push(
    'Gunakan tombol Spasi (PC) atau Lewati hanya jika benar-benar buntu > 4 detik agar streak combo 1,5x tetap terjaga.'
  );

  return {
    hasEnoughData: true,
    totalAnalyzedGames: sessions.length,
    totalAnalyzedQuestions: totalQ,
    overallAvgMs,
    overallAccuracyPct,
    speedTrendPct,
    headline,
    summaryText,
    opStats,
    strengthOp,
    weakestOp,
    recommendedTricks,
    dailyTips,
  };
}
