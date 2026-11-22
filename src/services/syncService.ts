import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
    localDb,
    getOrInitLocalProfile,
    clearAllLocalData,
    getWibDailyKey,
    getWibWeeklyKey,
    type LocalProfile,
} from '../db/localDb';
import type { Difficulty, QuestionLog } from '../engine/mathrushEngine';

export interface LeaderboardEntry {
    mode_key: string;
    difficulty: string;
    user_id: string;
    username: string;
    avatar_url: string | null;
    user_level: number;
    best_pure_score: number;
    best_accuracy: number;
    avg_speed_ms: number;
    global_rank: number;
}

export async function loginWithGoogle(): Promise<void> {
    if (!supabase) {
        alert('Konfigurasi Supabase belum tersedia di file .env');
        return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
            redirectTo: window.location.origin,
        },
    });
    if (error) throw error;
}

/**
 * Logout bersih: hapus sesi Cloud & bersihkan data lokal agar tidak bercampur dengan akun lain
 */
export async function logoutAndClearLocal(): Promise<LocalProfile> {
    if (supabase) {
        await supabase.auth.signOut();
    }
    return clearAllLocalData();
}

export async function deleteCloudAccountAndLocal(): Promise<LocalProfile> {
    if (!supabase) throw new Error('Supabase tidak aktif.');
    const { error } = await supabase.rpc('delete_my_account');
    if (error) throw error;
    await supabase.auth.signOut();
    return clearAllLocalData();
}

export async function updateProfileOnline(username: string, bio: string): Promise<LocalProfile> {
    const local = await getOrInitLocalProfile();
    const updated: LocalProfile = { ...local, username, bio };
    await localDb.profiles.put(updated);

    if (supabase && local.userId && navigator.onLine) {
        const { error } = await supabase.rpc('update_my_profile', {
            p_username: username,
            p_bio: bio,
        });
        if (error) throw error;
    }
    return updated;
}

/**
 * Mengirim log soal ke RPC Anti-Cheat Opsi B di Supabase.
 * Jika offline atau belum login, disimpan ke antrean pendingSync di Dexie.js.
 */
export async function submitRankedToCloudOrQueue(
    modeKey: string,
    difficulty: Difficulty,
    logs: QuestionLog[]
): Promise<{ synced: boolean; isNewPb?: boolean; errorMsg?: string }> {
    const local = await getOrInitLocalProfile();

    if (!supabase || !local.userId || !navigator.onLine) {
        if (local.userId) {
            await localDb.pendingSync.add({ modeKey, difficulty, logs, createdAt: Date.now() });
        }
        return { synced: false };
    }

    const rpcPayload = logs.map((l) => ({
        op: l.op,
        a: l.a,
        b: l.b,
        ans: l.numericAnswer,
        time_ms: l.timeTakenMs,
        is_correct: l.isCorrect,
    }));

    const { data, error } = await supabase.rpc('submit_ranked_session', {
        p_mode_key: modeKey,
        p_difficulty: difficulty,
        p_logs: rpcPayload,
    });

    if (error) {
        return { synced: false, errorMsg: error.message };
    }

    return { synced: true, isNewPb: Boolean(data?.is_new_pb) };
}

/**
 * Sinkronisasi penuh saat login atau koneksi internet kembali online:
 * 1. Kirim antrean game offline yang belum masuk Cloud
 * 2. Tarik profil Cloud & gabungkan dengan progress tertinggi
 * 3. Tarik daftar klaim quest WIB agar tidak ada klaim ganda lintas device
 */
export async function syncWithSupabase(): Promise<LocalProfile> {
    const local = await getOrInitLocalProfile();
    if (!isSupabaseConfigured || !supabase || !navigator.onLine) return local;

    const {
        data: { session },
    } = await supabase.auth.getSession();

    if (!session?.user) {
        if (local.userId) {
            return clearAllLocalData();
        }
        return local;
    }

    const uid = session.user.id;

    // 1. Jika sebelumnya main sebagai Guest lalu baru saja login, simpan uid dulu
    if (!local.userId) {
        await localDb.profiles.put({ ...local, userId: uid });
    }

    // 2. Kirim semua antrean pendingSync offline ke RPC Anti-Cheat
    const pending = await localDb.pendingSync.toArray();
    for (const item of pending) {
        const rpcPayload = item.logs.map((l) => ({
            op: l.op,
            a: l.a,
            b: l.b,
            ans: l.numericAnswer,
            time_ms: l.timeTakenMs,
            is_correct: l.isCorrect,
        }));
        const { error } = await supabase.rpc('submit_ranked_session', {
            p_mode_key: item.modeKey,
            p_difficulty: item.difficulty,
            p_logs: rpcPayload,
        });
        if (!error && item.id !== undefined) {
            await localDb.pendingSync.delete(item.id);
        }
    }

    // 3. Ambil data profil terbaru dari Cloud
    const { data: cloudProfile } = await supabase
        .from('user_profiles')
        .select('*')
        .eq('user_id', uid)
        .single();

    if (cloudProfile) {
        const merged: LocalProfile = {
            id: 1,
            userId: uid,
            username: cloudProfile.username || session.user.user_metadata?.full_name || local.username,
            avatarUrl: cloudProfile.avatar_url || session.user.user_metadata?.avatar_url || null,
            bio: cloudProfile.bio || local.bio,
            // Ambil progress tertinggi agar tidak pernah mundur
            questXp: Math.max(local.questXp, Number(cloudProfile.quest_xp || 0)),
            totalPureScore: Math.max(local.totalPureScore, Number(cloudProfile.total_pure_score || 0)),
            gamesPlayed: Math.max(local.gamesPlayed, Number(cloudProfile.games_played || 0)),
            totalSolved: Math.max(local.totalSolved, Number(cloudProfile.total_questions_solved || 0)),
            totalSkipped: Math.max(local.totalSkipped, Number(cloudProfile.total_questions_skipped || 0)),
            fastestAnswerMs:
                cloudProfile.fastest_answer_ms && local.fastestAnswerMs
                    ? Math.min(cloudProfile.fastest_answer_ms, local.fastestAnswerMs)
                    : cloudProfile.fastest_answer_ms ?? local.fastestAnswerMs,
            lastKnownTimestamp: Math.max(local.lastKnownTimestamp, Date.now()),
            clockTampered: false,
        };
        await localDb.profiles.put(merged);

        // 4. Sinkronisasi status klaim Quest periode WIB saat ini
        const dailyKey = getWibDailyKey();
        const weeklyKey = getWibWeeklyKey();
        const { data: claims } = await supabase
            .from('quest_claims')
            .select('quest_id, period_key')
            .in('period_key', [dailyKey, weeklyKey]);

        if (claims) {
            for (const c of claims) {
                const key = `${c.quest_id}_${c.period_key}`;
                const existingQ = await localDb.quests.get(key);
                await localDb.quests.put({
                    id: key,
                    questId: c.quest_id,
                    periodKey: c.period_key,
                    type: c.period_key.startsWith('daily_') ? 'daily' : 'weekly',
                    progress: existingQ?.progress ?? 999999,
                    claimedLocal: true,
                    claimedCloud: true,
                });
            }
        }

        return merged;
    }

    return getOrInitLocalProfile();
}

export async function claimQuestRewardService(
    questId: string,
    questType: 'daily' | 'weekly',
    xpReward: number
): Promise<{ success: boolean; message: string }> {
    const local = await getOrInitLocalProfile();
    if (local.clockTampered) {
        return { success: false, message: 'Jam perangkat terdeteksi tidak sinkron. Perbaiki jam HP/PC dahulu.' };
    }

    const periodKey = questType === 'daily' ? getWibDailyKey() : getWibWeeklyKey();
    const id = `${questId}_${periodKey}`;
    const state = await localDb.quests.get(id);

    if (state?.claimedLocal) {
        return { success: false, message: 'Hadiah misi ini sudah diklaim untuk periode ini.' };
    }

    let cloudClaimed = false;
    if (supabase && local.userId && navigator.onLine) {
        const { error } = await supabase.rpc('claim_quest_reward', {
            p_quest_id: questId,
            p_quest_type: questType,
        });
        if (error) {
            return { success: false, message: 'Misi sudah pernah diklaim di perangkat lain atau belum valid.' };
        }
        cloudClaimed = true;
    }

    await localDb.quests.put({
        id,
        questId,
        periodKey,
        type: questType,
        progress: state?.progress ?? 0,
        claimedLocal: true,
        claimedCloud: cloudClaimed,
    });

    await localDb.profiles.put({
        ...local,
        questXp: local.questXp + xpReward,
    });

    return { success: true, message: `+${xpReward} Quest XP berhasil diklaim!` };
}

export async function fetchTop10Leaderboard(
    modeKey: string,
    difficulty: Difficulty
): Promise<LeaderboardEntry[]> {
    if (!supabase || !navigator.onLine) return [];
    const { data, error } = await supabase
        .from('top_10_leaderboard')
        .select('*')
        .eq('mode_key', modeKey)
        .eq('difficulty', difficulty)
        .lte('global_rank', 10)
        .order('global_rank', { ascending: true });

    if (error || !data) return [];
    return data as LeaderboardEntry[];
}