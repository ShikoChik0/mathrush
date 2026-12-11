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
import { formatI18nTemplate, translateErrorMessage } from '../i18n/errorMapper';
import { id as idDict } from '../i18n/id';
import { en as enDict } from '../i18n/en';
import {
  clearPreferencesDirtyOnLogout,
  reconcilePreferencesWithCloud,
  resolveEffectiveLanguage,
  type CloudPreferencesRecord,
} from './preferencesService';
import {
  clearNotificationStateOnLogout,
  ensureWebPushSyncedIfEnabled,
  reconcileNotificationPrefsFromCloud,
  unsubscribeWebPush,
  type CloudNotificationRecord,
} from './notificationService';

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
  await unsubscribeWebPush();
  if (Capacitor.isNativePlatform()) {
    await SocialLogin.logout({ provider: 'google' }).catch(() => { });
  }
  if (supabase) {
    await supabase.auth.signOut();
  }
  clearPreferencesDirtyOnLogout();
  clearNotificationStateOnLogout();
  return clearAllLocalData();
}

export async function deleteCloudAccountAndLocal(): Promise<LocalProfile> {
  const lang = resolveEffectiveLanguage();
  if (!supabase) {
    throw new Error(translateErrorMessage('Supabase tidak aktif.', lang));
  }
  await unsubscribeWebPush();
  const { data: sessionData } = await supabase.auth.getSession();
  if (sessionData?.session?.user) {
    await supabase
      .from('push_subscriptions')
      .delete()
      .eq('user_id', sessionData.session.user.id);
  }
  const { error } = await supabase.rpc('delete_my_account');
  if (error) {
    throw new Error(translateErrorMessage(error.message, lang));
  }
  if (Capacitor.isNativePlatform()) {
    await SocialLogin.logout({ provider: 'google' }).catch(() => { });
  }
  await supabase.auth.signOut({ scope: 'local' }).catch(() => { });
  clearPreferencesDirtyOnLogout();
  clearNotificationStateOnLogout();
  return clearAllLocalData();
}

export async function updateProfileOnline(username: string, bio: string): Promise<LocalProfile> {
  const local = await getOrInitLocalProfile();
  if (supabase && local.userId && navigator.onLine) {
    const { error } = await supabase.rpc('update_my_profile', {
      p_username: username,
      p_bio: bio,
    });
    if (error) {
      throw new Error(translateErrorMessage(error.message, resolveEffectiveLanguage()));
    }
  }

  const updated: LocalProfile = { ...local, username, bio };
  await localDb.profiles.put(updated);
  return updated;
}

function isPermanentRankedSyncError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const msg = error.message ?? '';
  if (msg.includes('Harus login')) return false;
  if (error.code === 'P0001') return true;
  return /Jumlah soal tidak sesuai|Total durasi melebihi|Log sesi tidak valid|Mode tidak valid|Kesulitan tidak valid|Anomali waktu|Kecepatan menjawab|Manipulasi jawaban/i.test(
    msg
  );
}

export async function submitRankedToCloudOrQueue(
  modeKey: string,
  difficulty: Difficulty,
  logs: QuestionLog[]
): Promise<{ synced: boolean; isNewPb?: boolean; errorMsg?: string }> {
  const local = await getOrInitLocalProfile();

  if (!supabase || !local.userId || !navigator.onLine) {
    await localDb.pendingSync.add({ modeKey, difficulty, logs, createdAt: Date.now() });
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
    if (!isPermanentRankedSyncError(error)) {
      await localDb.pendingSync.add({ modeKey, difficulty, logs, createdAt: Date.now() });
    }
    return {
      synced: false,
      errorMsg: translateErrorMessage(error.message, resolveEffectiveLanguage()),
    };
  }

  return { synced: true, isNewPb: Boolean(data?.is_new_pb) };
}

let activeSyncPromise: Promise<LocalProfile> | null = null;

export async function syncWithSupabase(): Promise<LocalProfile> {
  if (activeSyncPromise) return activeSyncPromise;

  activeSyncPromise = (async () => {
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
      local.username === 'Tamu MathRush' ||
      local.username === 'MathRush Guest' ||
      local.username === 'Pemain MathRush';

    const baseProfile: LocalProfile = {
      ...local,
      userId: uid,
      username: !isDefaultLocalName ? local.username : (googleName ?? local.username),
      avatarUrl: local.avatarUrl || googleAvatar,
    };
    await localDb.profiles.put(baseProfile);

    // 1. Kirim semua antrean pendingSync offline/tamu ke RPC Anti-Cheat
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
      if ((!error || isPermanentRankedSyncError(error)) && item.id !== undefined) {
        await localDb.pendingSync.delete(item.id);
      }
    }

    // 1b. Sinkronkan klaim misi offline yang masih dalam periode WIB aktif saat ini
    const currentDailyKey = getWibDailyKey();
    const currentWeeklyKey = getWibWeeklyKey();
    const localQuests = await localDb.quests.toArray();
    for (const q of localQuests) {
      if (!q.claimedLocal || q.claimedCloud) continue;
      const activePeriodKey = q.type === 'daily' ? currentDailyKey : currentWeeklyKey;
      if (q.periodKey !== activePeriodKey) continue;

      const { error: claimErr } = await supabase.rpc('claim_quest_reward', {
        p_quest_id: q.questId,
        p_quest_type: q.type,
      });
      if (!claimErr || claimErr.code === '23505' || /duplicate|unique/i.test(claimErr.message ?? '')) {
        await localDb.quests.put({ ...q, claimedCloud: true });
      }
    }

    // 1c. Sinkronkan Tantangan Harian offline yang belum masuk Cloud
    const unsyncedDaily = (await localDb.dailyAttempts.toArray()).filter((d) => !d.syncedCloud);
    for (const d of unsyncedDaily) {
      const { data: dData, error: dErr } = await supabase.rpc('submit_daily_challenge', {
        p_challenge_date: d.challengeDate,
        p_score: d.score,
        p_correct_count: d.correctCount,
        p_elapsed_ms: d.elapsedMs,
        p_pattern: d.pattern,
      });
      if (!dErr && dData) {
        await localDb.dailyAttempts.put({
          ...d,
          rank: typeof dData.rank === 'number' ? dData.rank : d.rank ?? null,
          totalPlayers:
            typeof dData.total_players === 'number' ? dData.total_players : d.totalPlayers ?? null,
          percentile:
            typeof dData.percentile === 'number' ? dData.percentile : d.percentile ?? null,
          streak: typeof dData.streak === 'number' ? dData.streak : d.streak ?? null,
          syncedCloud: true,
        });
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

      await reconcilePreferencesWithCloud(cloudProfile as CloudPreferencesRecord);
      reconcileNotificationPrefsFromCloud(cloudProfile as CloudNotificationRecord);
      void ensureWebPushSyncedIfEnabled(uid);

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
  })().finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}

export async function claimQuestRewardService(
  questId: string,
  questType: 'daily' | 'weekly',
  xpReward: number
): Promise<{ success: boolean; message: string }> {
  const lang = resolveEffectiveLanguage();
  const dict = lang === 'en' ? enDict : idDict;
  const local = await getOrInitLocalProfile();
  if (local.clockTampered) {
    return { success: false, message: dict.toasts.clockTamperedQuest };
  }

  const periodKey = questType === 'daily' ? getWibDailyKey() : getWibWeeklyKey();
  const id = `${questId}_${periodKey}`;
  const state = await localDb.quests.get(id);

  if (state?.claimedLocal) {
    return { success: false, message: dict.toasts.questAlreadyClaimed };
  }

  let cloudClaimed = false;
  if (supabase && local.userId && navigator.onLine) {
    const { error } = await supabase.rpc('claim_quest_reward', {
      p_quest_id: questId,
      p_quest_type: questType,
    });
    if (error) {
      return { success: false, message: dict.toasts.questClaimInvalidOrClaimed };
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

  return {
    success: true,
    message: formatI18nTemplate(dict.toasts.questClaimSuccess, { xp: xpReward }),
  };
}

export async function fetchTop10Leaderboard(
  modeKey: string,
  difficulty: Difficulty
): Promise<LeaderboardEntry[]> {
  if (!supabase || !navigator.onLine) return [];
  const { data, error } = await supabase.rpc('get_top_10_leaderboard', {
    p_mode_key: modeKey,
    p_difficulty: difficulty,
  });

  if (error || !data) return [];
  return data as LeaderboardEntry[];
}