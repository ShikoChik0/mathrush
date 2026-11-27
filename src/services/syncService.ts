import { Capacitor } from '@capacitor/core';
import { SocialLogin } from '@capgo/capacitor-social-login';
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

let socialLoginReady = false;

export async function loginWithGoogle(): Promise<void> {
  if (!supabase) {
    alert('Konfigurasi Supabase belum tersedia di file .env');
    return;
  }

  // Jalur Native Android APK (Popup Account Picker khas aplikasi Play Store)
  if (Capacitor.isNativePlatform()) {
    const webClientId = import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID as string | undefined;
    if (!webClientId) {
      throw new Error('VITE_GOOGLE_WEB_CLIENT_ID belum diisi di file .env sebelum build APK.');
    }

    if (!socialLoginReady) {
      await SocialLogin.initialize({
        google: { webClientId },
      });
      socialLoginReady = true;
    }

    const res = await SocialLogin.login({
      provider: 'google',
      options: {},
    });

    const idToken = (res.result as { idToken?: string | null })?.idToken;
    if (!idToken) {
      throw new Error('Gagal mendapatkan token autentikasi dari Google.');
    }

    const { error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
    });
    if (error) throw error;
    return;
  }

  // Jalur Web Browser (tetap sama seperti sebelumnya)
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
    },
  });
  if (error) throw error;
}

export async function logoutAndClearLocal(): Promise<LocalProfile> {
  if (Capacitor.isNativePlatform()) {
    await SocialLogin.logout({ provider: 'google' }).catch(() => {});
  }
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

export async function syncWithSupabase(): Promise<LocalProfile> {
  const local = await getOrInitLocalProfile();
  if (!isSupabaseConfigured || !supabase || !navigator.onLine) return local;

  const {
    data: { session },
  } = await supabase.auth.getSession();

  // PENTING: Jangan pernah hapus data lokal jika session belum siap/kosong
  // Penghapusan lokal hanya boleh terjadi lewat tombol Logout / Reset manual
  if (!session?.user) {
    return local;
  }

  const uid = session.user.id;
  const meta = session.user.user_metadata as Record<string, unknown> | undefined;

  const googleName =
    (typeof meta?.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta?.name === 'string' && meta.name.trim()) ||
    null;

  const googleAvatar =
    (typeof meta?.avatar_url === 'string' && meta.avatar_url.trim()) ||
    (typeof meta?.picture === 'string' && meta.picture.trim()) ||
    null;

  const isDefaultLocalName =
    local.username === 'Tamu MathRush' || local.username === 'Pemain MathRush';

  const baseProfile: LocalProfile = {
    ...local,
    userId: uid,
    username: !isDefaultLocalName ? local.username : (googleName ?? local.username),
    avatarUrl: local.avatarUrl || googleAvatar,
  };
  await localDb.profiles.put(baseProfile);

  // 1. Kirim semua antrean pendingSync offline ke RPC Anti-Cheat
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

  // 2. Tarik profil & klaim Misi WIB via RPC aman get_my_profile
  const { data: rpcData, error: rpcErr } = await supabase.rpc('get_my_profile');

  if (rpcErr) {
    console.warn('[MathRush Sync] Gagal memanggil get_my_profile:', rpcErr.message);
    return baseProfile;
  }

  const cloudProfile = rpcData?.profile as Record<string, unknown> | undefined;
  const claims = (rpcData?.claims as { quest_id: string; period_key: string }[] | undefined) ?? [];

  if (cloudProfile) {
    const rawCloudName = typeof cloudProfile.username === 'string' ? cloudProfile.username : null;
    const cloudNameValid =
      rawCloudName && rawCloudName !== 'Pemain MathRush' ? rawCloudName : null;

    const cloudFastest =
      typeof cloudProfile.fastest_answer_ms === 'number' ? cloudProfile.fastest_answer_ms : null;

    const merged: LocalProfile = {
      id: 1,
      userId: uid,
      username: cloudNameValid || googleName || baseProfile.username,
      avatarUrl:
        (typeof cloudProfile.avatar_url === 'string' && cloudProfile.avatar_url) ||
        googleAvatar ||
        baseProfile.avatarUrl,
      bio: (typeof cloudProfile.bio === 'string' && cloudProfile.bio) || baseProfile.bio,
      questXp: Math.max(baseProfile.questXp, Number(cloudProfile.quest_xp || 0)),
      totalPureScore: Math.max(baseProfile.totalPureScore, Number(cloudProfile.total_pure_score || 0)),
      gamesPlayed: Math.max(baseProfile.gamesPlayed, Number(cloudProfile.games_played || 0)),
      totalSolved: Math.max(baseProfile.totalSolved, Number(cloudProfile.total_questions_solved || 0)),
      totalSkipped: Math.max(baseProfile.totalSkipped, Number(cloudProfile.total_questions_skipped || 0)),
      fastestAnswerMs:
        cloudFastest && baseProfile.fastestAnswerMs
          ? Math.min(cloudFastest, baseProfile.fastestAnswerMs)
          : cloudFastest ?? baseProfile.fastestAnswerMs,
      lastKnownTimestamp: Math.max(baseProfile.lastKnownTimestamp, Date.now()),
      clockTampered: false,
    };
    await localDb.profiles.put(merged);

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

    return merged;
  }

  return baseProfile;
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