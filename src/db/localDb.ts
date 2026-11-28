import Dexie, { type EntityTable } from 'dexie';
import type { ConcreteOperation, Difficulty, GameMode, QuestionLog } from '../engine/mathrushEngine';

export interface LocalProfile {
    id: number; // Selalu 1 (singleton di perangkat)
    userId: string | null; // Null jika Guest Offline
    username: string;
    avatarUrl: string | null;
    bio: string;
    questXp: number;
    totalPureScore: number;
    gamesPlayed: number;
    totalSolved: number;
    totalSkipped: number;
    fastestAnswerMs: number | null;
    lastKnownTimestamp: number;
    clockTampered: boolean;
}

export interface LocalSessionRecord {
    id?: number;
    mode: GameMode;
    modeKey: string;
    difficulty: Difficulty;
    pureScore: number;
    xpEarned: number;
    accuracyPct: number;
    totalTimeMs: number;
    avgSpeedMs: number;
    logs: QuestionLog[];
    playedAt: number;
}

export interface PendingSyncSession {
    id?: number;
    modeKey: string;
    difficulty: Difficulty;
    logs: QuestionLog[];
    createdAt: number;
}

export interface LocalQuestState {
    id: string; // Contoh: "d_games_daily_2026-11-22"
    questId: string;
    periodKey: string;
    type: 'daily' | 'weekly';
    progress: number;
    claimedLocal: boolean;
    claimedCloud: boolean;
}

export interface LocalDailyAttempt {
    challengeDate: string; // Format YYYY-MM-DD (WIB UTC+7)
    score: number;
    correctCount: number;
    totalQuestions: number;
    elapsedMs: number;
    pattern: string; // 15 chars G/Y/R
    logs: QuestionLog[];
    bonusXp: number;
    rank?: number | null;
    totalPlayers?: number | null;
    percentile?: number | null;
    streak?: number | null;
    syncedCloud: boolean;
    createdAt: number;
}

export interface LocalMistakeRecord {
    id?: number;
    questionKey: string;
    questionText: string;
    answer: string;
    a: number;
    b: number;
    numericAnswer: number;
    isDecimal: boolean;
    userAnswer: string;
    op: ConcreteOperation;
    difficulty: Difficulty;
    trickId: string | null;
    createdAt: number;
    wrongCount: number;
}

export interface QuestDefinition {
    id: 'd_games' | 'd_accuracy' | 'd_fast' | 'w_insane' | 'w_score';
    type: 'daily' | 'weekly';
    title: string;
    target: number;
    xpReward: number;
}

export const QUEST_DEFINITIONS: QuestDefinition[] = [
    { id: 'd_games', type: 'daily', title: 'Selesaikan 3 game Mode Ranked', target: 3, xpReward: 150 },
    { id: 'd_accuracy', type: 'daily', title: 'Selesaikan 1 game Ranked dengan Akurasi 100%', target: 1, xpReward: 250 },
    { id: 'd_fast', type: 'daily', title: 'Jawab 10 soal benar di bawah 1,5 detik', target: 10, xpReward: 300 },
    { id: 'w_insane', type: 'weekly', title: 'Jawab benar 50 soal di tingkat Insane', target: 50, xpReward: 1200 },
    { id: 'w_score', type: 'weekly', title: 'Kumpulkan 25.000 Skor Murni dalam seminggu', target: 25000, xpReward: 1500 },
];

// ==========================================
// HELPER ZONA WAKTU WIB (UTC+7) — SAMA PERSIS DENGAN SQL POSTGRES
// ==========================================

export function getWibDateKey(nowMs: number = Date.now()): string {
    const wib = new Date(nowMs + 7 * 3600 * 1000);
    const y = wib.getUTCFullYear();
    const m = String(wib.getUTCMonth() + 1).padStart(2, '0');
    const d = String(wib.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export function getWibDailyKey(nowMs: number = Date.now()): string {
    return `daily_${getWibDateKey(nowMs)}`;
}

export function getWibWeeklyKey(nowMs: number = Date.now()): string {
    // Geser +7 jam (WIB) lalu +24 jam agar Minggu 00:00 WIB menjadi awal minggu ISO
    const d = new Date(nowMs + (7 + 24) * 3600 * 1000);
    const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const dayNr = (target.getUTCDay() + 6) % 7;
    target.setUTCDate(target.getUTCDate() - dayNr + 3);
    const firstThu = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
    const firstDayNr = (firstThu.getUTCDay() + 6) % 7;
    firstThu.setUTCDate(firstThu.getUTCDate() - firstDayNr + 3);
    const weekNo = 1 + Math.round((target.getTime() - firstThu.getTime()) / (7 * 86400000));
    return `weekly_${target.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getWibCountdowns(nowMs: number = Date.now()): {
    dailyHours: number;
    dailyMinutes: number;
    weeklyDays: number;
    weeklyHours: number;
    dailyText: string;
    weeklyText: string;
} {
    const wib = new Date(nowMs + 7 * 3600 * 1000);
    const secsToday = wib.getUTCHours() * 3600 + wib.getUTCMinutes() * 60 + wib.getUTCSeconds();
    const dailyRem = Math.max(0, 86400 - secsToday);
    const dH = Math.floor(dailyRem / 3600);
    const dM = Math.floor((dailyRem % 3600) / 60);

    // Reset Minggu 00:00 WIB (Malam Minggu 24:00)
    const dayOfWeek = wib.getUTCDay(); // 0=Minggu .. 6=Sabtu
    const daysUntilSunday = 7 - dayOfWeek;
    const weeklyRem = (daysUntilSunday - 1) * 86400 + dailyRem;
    const wD = Math.floor(weeklyRem / 86400);
    const wH = Math.floor((weeklyRem % 86400) / 3600);

    return {
        dailyHours: dH,
        dailyMinutes: dM,
        weeklyDays: wD,
        weeklyHours: wH,
        dailyText: `${dH}j ${dM}m`,
        weeklyText: `${wD}h ${wH}j`,
    };
}

// ==========================================
// INISIALISASI DEXIE DATABASE
// ==========================================

class MathRushLocalDB extends Dexie {
    profiles!: EntityTable<LocalProfile, 'id'>;
    sessions!: EntityTable<LocalSessionRecord, 'id'>;
    pendingSync!: EntityTable<PendingSyncSession, 'id'>;
    quests!: EntityTable<LocalQuestState, 'id'>;
    dailyAttempts!: EntityTable<LocalDailyAttempt, 'challengeDate'>;
    mistakes!: EntityTable<LocalMistakeRecord, 'id'>;

    constructor() {
        super('MathRushDB_v1');
        this.version(1).stores({
            profiles: 'id',
            sessions: '++id, playedAt, modeKey, difficulty',
            pendingSync: '++id, createdAt',
            quests: 'id, periodKey, questId',
        });
        this.version(2).stores({
            profiles: 'id',
            sessions: '++id, playedAt, modeKey, difficulty',
            pendingSync: '++id, createdAt',
            quests: 'id, periodKey, questId',
            dailyAttempts: 'challengeDate, syncedCloud, createdAt',
            mistakes: '++id, &questionKey, op, trickId, createdAt',
        });
    }
}

export const localDb = new MathRushLocalDB();

export const DEFAULT_GUEST_PROFILE: LocalProfile = {
    id: 1,
    userId: null,
    username: 'Tamu MathRush',
    avatarUrl: null,
    bio: 'Melatih kecepatan berhitung setiap hari.',
    questXp: 0,
    totalPureScore: 0,
    gamesPlayed: 0,
    totalSolved: 0,
    totalSkipped: 0,
    fastestAnswerMs: null,
    lastKnownTimestamp: Date.now(),
    clockTampered: false,
};

export async function getOrInitLocalProfile(): Promise<LocalProfile> {
    const existing = await localDb.profiles.get(1);
    const now = Date.now();

    if (!existing) {
        const fresh = { ...DEFAULT_GUEST_PROFILE, lastKnownTimestamp: now };
        await localDb.profiles.put(fresh);
        return fresh;
    }

    // Deteksi anti-cheat: jika jam perangkat dimundurkan lebih dari 5 menit dari terakhir kali dipakai
    let clockTampered = existing.clockTampered;
    if (now + 5 * 60 * 1000 < existing.lastKnownTimestamp) {
        clockTampered = true;
    } else if (now >= existing.lastKnownTimestamp) {
        clockTampered = false;
    }

    const updated: LocalProfile = {
        ...existing,
        lastKnownTimestamp: Math.max(existing.lastKnownTimestamp, now),
        clockTampered,
    };
    await localDb.profiles.put(updated);
    return updated;
}

/**
 * Simpan riwayat permainan lokal dan jaga maksimal hanya 30 sesi terbaru (Rolling Log)
 */
export async function saveLocalSessionRolling30(record: LocalSessionRecord): Promise<void> {
    await localDb.sessions.add(record);
    const total = await localDb.sessions.count();
    if (total > 30) {
        const oldest = await localDb.sessions.orderBy('playedAt').limit(total - 30).toArray();
        const idsToDelete = oldest.map((s) => s.id).filter((id): id is number => id !== undefined);
        await localDb.sessions.bulkDelete(idsToDelete);
    }
}

export async function clearAllLocalData(): Promise<LocalProfile> {
    await Promise.all([
        localDb.profiles.clear(),
        localDb.sessions.clear(),
        localDb.pendingSync.clear(),
        localDb.quests.clear(),
        localDb.dailyAttempts.clear(),
        localDb.mistakes.clear(),
    ]);
    const fresh = { ...DEFAULT_GUEST_PROFILE, lastKnownTimestamp: Date.now() };
    await localDb.profiles.put(fresh);
    return fresh;
}