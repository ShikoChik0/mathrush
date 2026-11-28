import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import {
  getWibDateKey,
  localDb,
  type LocalDailyAttempt,
} from '../db/localDb';
import {
  createMathQuestion,
  DIFFICULTY_CONFIG,
  type Difficulty,
  type MathQuestion,
  type QuestionLog,
} from '../engine/mathrushEngine';
import { createSeededRng } from '../engine/seededRng';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { id as idDict } from '../i18n/id';
import { en as enDict } from '../i18n/en';
import { formatI18nTemplate } from '../i18n/errorMapper';
import { hapticSuccess } from './hapticService';
import type { AppLanguage } from './preferencesService';

export const DAILY_CHALLENGE_COUNT = 15;

// Anchor 2026-07-24 = #1 so 2026-11-28 = #128
const DAILY_EPOCH_MS = Date.UTC(2026, 6, 24);
const PUBLIC_SHARE_ORIGIN = 'https://mathrush.nekos.my.id';

export function getDailyEditionNumber(dateKey: string = getWibDateKey()): number {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return 1;
  const targetMs = Date.UTC(parts[0], parts[1] - 1, parts[2]);
  const diffDays = Math.floor((targetMs - DAILY_EPOCH_MS) / 86400000);
  return Math.max(1, diffDays + 1);
}

export function buildDailySeedNumeric(dateKey: string = getWibDateKey()): number {
  const seedStr = `daily-challenge-${dateKey}`;
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) || 1;
}

export function getDailyTierForIndex(index: number): Difficulty {
  if (index < 4) return 'easy';
  if (index < 8) return 'medium';
  if (index < 12) return 'hard';
  return 'insane';
}

export function generateDailyChallengeQuestions(
  dateKey: string = getWibDateKey()
): MathQuestion[] {
  const seed = buildDailySeedNumeric(dateKey);
  const rng = createSeededRng(seed);
  const list: MathQuestion[] = [];

  for (let i = 0; i < DAILY_CHALLENGE_COUNT; i += 1) {
    const diff = getDailyTierForIndex(i);
    let q = createMathQuestion(diff, ['mixed'], rng);
    // Double guard against negative subtraction answers
    if (q.operation === 'sub' && q.numericAnswer < 0) {
      q = createMathQuestion(diff, ['add'], rng);
    }
    list.push({
      ...q,
      id: `dc_${dateKey}_${i}_${q.id}`,
    });
  }
  return list;
}

export function computeDailyPattern(
  questions: MathQuestion[],
  logs: QuestionLog[]
): { pattern: string; correctCount: number; elapsedMs: number } {
  let pattern = '';
  let correctCount = 0;
  let elapsedMs = 0;

  for (let i = 0; i < DAILY_CHALLENGE_COUNT; i += 1) {
    const log = logs[i];
    const q = questions[i];
    if (!log || !log.isCorrect) {
      pattern += 'R';
      if (log) elapsedMs += Math.max(0, log.timeTakenMs);
      continue;
    }

    correctCount += 1;
    elapsedMs += Math.max(1, log.timeTakenMs);
    const diff = q?.difficulty ?? getDailyTierForIndex(i);
    const greenCutoffMs = Math.round(DIFFICULTY_CONFIG[diff].targetTimeMs * 1.6);
    pattern += log.timeTakenMs <= greenCutoffMs ? 'G' : 'Y';
  }

  return {
    pattern,
    correctCount,
    elapsedMs: Math.max(500, elapsedMs),
  };
}

export function patternToEmojiRows(pattern: string): string[] {
  const emojis = pattern
    .slice(0, DAILY_CHALLENGE_COUNT)
    .padEnd(DAILY_CHALLENGE_COUNT, 'R')
    .split('')
    .map((ch) => (ch === 'G' ? '🟩' : ch === 'Y' ? '🟨' : '🟥'));
  return [
    emojis.slice(0, 5).join(''),
    emojis.slice(5, 10).join(''),
    emojis.slice(10, 15).join(''),
  ];
}

export function calculateLocalDailyStreak(
  attempts: LocalDailyAttempt[],
  todayKey: string = getWibDateKey()
): number {
  if (attempts.length === 0) return 0;
  const dateSet = new Set(attempts.map((a) => a.challengeDate));
  const parseUtc = (k: string) => {
    const [y, m, d] = k.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  const fmtUtc = (ms: number) => {
    const d = new Date(ms);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
      d.getUTCDate()
    ).padStart(2, '0')}`;
  };

  let cursorMs = parseUtc(todayKey);
  if (!dateSet.has(fmtUtc(cursorMs))) {
    cursorMs -= 86400000;
    if (!dateSet.has(fmtUtc(cursorMs))) return 0;
  }

  let streak = 0;
  while (dateSet.has(fmtUtc(cursorMs)) && streak < 3650) {
    streak += 1;
    cursorMs -= 86400000;
  }
  return streak;
}

export function buildDailyShareText(
  attempt: LocalDailyAttempt,
  lang: AppLanguage
): string {
  const dict = lang === 'en' ? enDict : idDict;
  const edition = getDailyEditionNumber(attempt.challengeDate);
  const grid = patternToEmojiRows(attempt.pattern).join('\n');
  const secStr = (attempt.elapsedMs / 1000).toFixed(1);
  const scoreStr = attempt.score.toLocaleString(dict.locale);
  const streakVal = Math.max(1, attempt.streak ?? 1);

  const statLine = formatI18nTemplate(dict.dailyChallenge.shareStatsLine, {
    score: scoreStr,
    correct: attempt.correctCount,
    total: DAILY_CHALLENGE_COUNT,
    sec: secStr,
    streak: streakVal,
  });

  return `⚡ MathRush Daily #${edition} (${attempt.challengeDate})\n${grid}\n${statLine}\n${PUBLIC_SHARE_ORIGIN}`;
}

export async function shareDailyAttemptText(
  attempt: LocalDailyAttempt,
  lang: AppLanguage
): Promise<'shared' | 'copied'> {
  const dict = lang === 'en' ? enDict : idDict;
  const text = buildDailyShareText(attempt, lang);

  if (Capacitor.isNativePlatform()) {
    try {
      await Share.share({
        title: `MathRush Daily #${getDailyEditionNumber(attempt.challengeDate)}`,
        text,
        dialogTitle: dict.dailyChallenge.shareDialogTitle,
      });
      hapticSuccess();
      return 'shared';
    } catch {
      // Fall through to clipboard
    }
  }

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({
        title: `MathRush Daily #${getDailyEditionNumber(attempt.challengeDate)}`,
        text,
      });
      hapticSuccess();
      return 'shared';
    } catch {
      // User dismissed or fallback to copy
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    await navigator.clipboard.writeText(text);
  }
  hapticSuccess();
  return 'copied';
}

export async function saveAndSyncDailyAttempt(params: {
  challengeDate: string;
  score: number;
  correctCount: number;
  elapsedMs: number;
  pattern: string;
  logs: QuestionLog[];
}): Promise<LocalDailyAttempt> {
  const existing = await localDb.dailyAttempts.get(params.challengeDate);
  if (existing) {
    return existing;
  }

  const localBonusXp = 50 + params.correctCount * 15;
  const allBefore = await localDb.dailyAttempts.toArray();
  const baseAttempt: LocalDailyAttempt = {
    challengeDate: params.challengeDate,
    score: params.score,
    correctCount: params.correctCount,
    totalQuestions: DAILY_CHALLENGE_COUNT,
    elapsedMs: params.elapsedMs,
    pattern: params.pattern,
    logs: params.logs,
    bonusXp: localBonusXp,
    rank: null,
    totalPlayers: null,
    percentile: null,
    streak: calculateLocalDailyStreak(
      [...allBefore, {
        challengeDate: params.challengeDate,
        score: params.score,
        correctCount: params.correctCount,
        totalQuestions: DAILY_CHALLENGE_COUNT,
        elapsedMs: params.elapsedMs,
        pattern: params.pattern,
        logs: [],
        bonusXp: localBonusXp,
        syncedCloud: false,
        createdAt: Date.now(),
      }],
      params.challengeDate
    ),
    syncedCloud: false,
    createdAt: Date.now(),
  };

  await localDb.dailyAttempts.put(baseAttempt);

  const prof = await localDb.profiles.get(1);
  if (prof) {
    await localDb.profiles.put({
      ...prof,
      questXp: prof.questXp + localBonusXp,
      gamesPlayed: prof.gamesPlayed + 1,
      totalSolved: prof.totalSolved + params.correctCount,
      totalSkipped: prof.totalSkipped + (DAILY_CHALLENGE_COUNT - params.correctCount),
    });
  }

  if (!isSupabaseConfigured || !supabase || !navigator.onLine) {
    return baseAttempt;
  }

  try {
    const { data: sessData } = await supabase.auth.getSession();
    if (!sessData?.session?.user) return baseAttempt;

    const { data, error } = await supabase.rpc('submit_daily_challenge', {
      p_challenge_date: params.challengeDate,
      p_score: params.score,
      p_correct_count: params.correctCount,
      p_elapsed_ms: params.elapsedMs,
      p_pattern: params.pattern,
    });

    if (error || !data) return baseAttempt;

    const synced: LocalDailyAttempt = {
      ...baseAttempt,
      score: typeof data.score === 'number' ? data.score : baseAttempt.score,
      correctCount:
        typeof data.correct_count === 'number' ? data.correct_count : baseAttempt.correctCount,
      elapsedMs:
        typeof data.elapsed_ms === 'number' ? data.elapsed_ms : baseAttempt.elapsedMs,
      pattern: typeof data.pattern === 'string' ? data.pattern : baseAttempt.pattern,
      rank: typeof data.rank === 'number' ? data.rank : null,
      totalPlayers: typeof data.total_players === 'number' ? data.total_players : null,
      percentile: typeof data.percentile === 'number' ? data.percentile : null,
      streak: typeof data.streak === 'number' ? data.streak : baseAttempt.streak,
      syncedCloud: true,
    };
    await localDb.dailyAttempts.put(synced);
    return synced;
  } catch {
    return baseAttempt;
  }
}

export async function loadTodayDailyChallengeState(
  todayKey: string = getWibDateKey()
): Promise<{
  attempt: LocalDailyAttempt | null;
  streak: number;
  totalPlayers: number | null;
}> {
  const all = await localDb.dailyAttempts.toArray();
  const localAttempt = all.find((a) => a.challengeDate === todayKey) ?? null;
  const localStreak = calculateLocalDailyStreak(all, todayKey);
  let totalPlayers: number | null = localAttempt?.totalPlayers ?? null;

  if (isSupabaseConfigured && supabase && navigator.onLine) {
    try {
      const { data: sessData } = await supabase.auth.getSession();
      if (sessData?.session?.user) {
        const { data, error } = await supabase.rpc('get_daily_challenge_summary', {
          p_challenge_date: todayKey,
        });
        if (!error && data) {
          if (typeof data.total_players === 'number') {
            totalPlayers = data.total_players;
          }
          if (data.played) {
            const merged: LocalDailyAttempt = {
              challengeDate: String(data.challenge_date || todayKey),
              score: Number(data.score ?? localAttempt?.score ?? 0),
              correctCount: Number(data.correct_count ?? localAttempt?.correctCount ?? 0),
              totalQuestions: DAILY_CHALLENGE_COUNT,
              elapsedMs: Number(data.elapsed_ms ?? localAttempt?.elapsedMs ?? 1000),
              pattern: String(data.pattern ?? localAttempt?.pattern ?? 'R'.repeat(15)),
              logs: localAttempt?.logs ?? [],
              bonusXp: localAttempt?.bonusXp ?? 0,
              rank: typeof data.rank === 'number' ? data.rank : null,
              totalPlayers: typeof data.total_players === 'number' ? data.total_players : null,
              percentile: typeof data.percentile === 'number' ? data.percentile : null,
              streak: typeof data.streak === 'number' ? data.streak : localStreak,
              syncedCloud: true,
              createdAt: localAttempt?.createdAt ?? Date.now(),
            };
            await localDb.dailyAttempts.put(merged);
            return {
              attempt: merged,
              streak: merged.streak ?? localStreak,
              totalPlayers,
            };
          }
        }
      }
    } catch {
      // Non-blocking cloud fetch fallback
    }
  }

  return {
    attempt: localAttempt,
    streak: localAttempt?.streak ?? localStreak,
    totalPlayers,
  };
}
