import { useState, useEffect, useRef, useCallback, type PointerEvent, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Zap,
  Trophy,
  User,
  Volume2,
  VolumeX,
  Sun,
  Moon,
  Flame,
  Clock,
  Target,
  SkipForward,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Cloud,
  CloudOff,
  LogOut,
  Trash2,
  Award,
  AlertTriangle,
  History,
  Settings,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import {
  createMathQuestion,
  checkAutoSubmit,
  handleSkipAsWrong,
  summarizeGameSession,
  calculateUserLevel,
  normalizeUserInput,
  SKIP_COOLDOWN_MS,
  type Difficulty,
  type Operation,
  type GameMode,
  type MathQuestion,
  type QuestionLog,
  type SessionSummary,
} from './engine/mathrushEngine';
import { soundFX } from './engine/mathrushAudio';
import { validateProfileInput } from './engine/profanityFilter';
import {
  localDb,
  getOrInitLocalProfile,
  saveLocalSessionRolling30,
  clearAllLocalData,
  QUEST_DEFINITIONS,
  getWibDailyKey,
  getWibWeeklyKey,
  getWibCountdowns,
  type LocalProfile,
  type LocalSessionRecord,
  type LocalQuestState,
} from './db/localDb';
import {
  loginWithGoogle,
  logoutAndClearLocal,
  deleteCloudAccountAndLocal,
  updateProfileOnline,
  submitRankedToCloudOrQueue,
  syncWithSupabase,
  claimQuestRewardService,
  fetchTop10Leaderboard,
  type LeaderboardEntry,
} from './services/syncService';
import { supabase } from './lib/supabase';

type ScreenView = 'home' | 'countdown' | 'playing' | 'result' | 'leaderboard' | 'profile';

const DIFFICULTY_META: Record<
  Difficulty,
  { name: string; mult: string; desc: string; badge: string; border: string; activeBg: string }
> = {
  easy: {
    name: 'Mudah',
    mult: '1x',
    desc: 'Angka dasar (+ − × ÷)',
    badge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    border: 'border-emerald-500',
    activeBg: 'bg-emerald-500/10',
  },
  medium: {
    name: 'Sedang',
    mult: '3x',
    desc: 'Puluhan & perkalian cepat',
    badge: 'bg-blue-500/15 text-blue-600 dark:text-blue-400',
    border: 'border-blue-500',
    activeBg: 'bg-blue-500/10',
  },
  hard: {
    name: 'Sulit',
    mult: '8x',
    desc: 'Ratusan & dua digit',
    badge: 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
    border: 'border-violet-500',
    activeBg: 'bg-violet-500/10',
  },
  insane: {
    name: 'Insane',
    mult: '20x',
    desc: 'x², √, %, mod & 2 Desimal',
    badge: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
    border: 'border-rose-500',
    activeBg: 'bg-rose-500/10',
  },
};

const BASIC_OPS: { id: Operation; label: string }[] = [
  { id: 'mixed', label: 'Campur' },
  { id: 'add', label: 'Tambah (+)' },
  { id: 'sub', label: 'Kurang (−)' },
  { id: 'mul', label: 'Kali (×)' },
  { id: 'div', label: 'Bagi (÷)' },
];

const INSANE_OPS: { id: Operation; label: string }[] = [
  { id: 'pow', label: 'Pangkat (xʸ)' },
  { id: 'sqrt', label: 'Akar (√)' },
  { id: 'pct', label: 'Persen (%)' },
  { id: 'mod', label: 'Modulo' },
  { id: 'div_dec', label: 'Bagi 2 Desimal' },
];

const LEADERBOARD_MODES = [
  { key: 'timed_15s', label: '15 dtk' },
  { key: 'timed_30s', label: '30 dtk' },
  { key: 'timed_60s', label: '60 dtk' },
  { key: 'timed_120s', label: '120 dtk' },
  { key: 'sprint_10q', label: 'Sprint 10' },
  { key: 'sprint_25q', label: 'Sprint 25' },
  { key: 'sprint_50q', label: 'Sprint 50' },
];

export default function App() {
  // === UI & SYSTEM STATE ===
  const [screen, setScreen] = useState<ScreenView>('home');
  const [darkMode, setDarkMode] = useState<boolean>(() => localStorage.getItem('mr_dark') === '1');
  const [muted, setMuted] = useState<boolean>(() => localStorage.getItem('mr_muted') === '1');
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  // === USER, QUESTS & HISTORY STATE ===
  const [profile, setProfile] = useState<LocalProfile | null>(null);
  const [questStates, setQuestStates] = useState<Record<string, LocalQuestState>>({});
  const [recentSessions, setRecentSessions] = useState<LocalSessionRecord[]>([]);
  const [wibCountdowns, setWibCountdowns] = useState(() => getWibCountdowns());

  // === LOBBY CONFIGURATION ===
  const [gameMode, setGameMode] = useState<GameMode>('ranked_timed');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [selectedOps, setSelectedOps] = useState<Operation[]>(['mixed']);
  const [timedPresetSec, setTimedPresetSec] = useState<number>(30);
  const [sprintTargetQ, setSprintTargetQ] = useState<number>(25);
  const [zenCustomSec, setZenCustomSec] = useState<number>(60);
  const [zenUnlimited, setZenUnlimited] = useState<boolean>(false);

  // === ACTIVE GAMEPLAY STATE ===
  const [countdownStep, setCountdownStep] = useState<3 | 2 | 1 | 'GO'>(3);
  const [currentQ, setCurrentQ] = useState<MathQuestion | null>(null);
  const [prevLog, setPrevLog] = useState<QuestionLog | null>(null);
  const [userInput, setUserInput] = useState<string>('');
  const [liveScore, setLiveScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [answeredCount, setAnsweredCount] = useState<number>(0);
  const [timeLeftMs, setTimeLeftMs] = useState<number>(30000);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [isSkipCooldown, setIsSkipCooldown] = useState<boolean>(false);
  const [flashState, setFlashState] = useState<'none' | 'correct' | 'wrong'>('none');

  // === RESULT STATE ===
  const [lastSummary, setLastSummary] = useState<SessionSummary | null>(null);
  const [lastLogs, setLastLogs] = useState<QuestionLog[]>([]);
  const [lastSyncNote, setLastSyncNote] = useState<string>('');

  // === LEADERBOARD STATE ===
  const [lbModeKey, setLbModeKey] = useState<string>('timed_30s');
  const [lbDifficulty, setLbDifficulty] = useState<Difficulty>('medium');
  const [lbEntries, setLbEntries] = useState<LeaderboardEntry[]>([]);
  const [lbLoading, setLbLoading] = useState<boolean>(false);

  // === PROFILE EDIT STATE ===
  const [editUsername, setEditUsername] = useState<string>('');
  const [editBio, setEditBio] = useState<string>('');
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileTab, setProfileTab] = useState<'quests' | 'history' | 'settings'>('quests');

  // === REFS ANTI STALE-CLOSURE ===
  const inputRef = useRef<HTMLInputElement>(null);
  const logsRef = useRef<QuestionLog[]>([]);
  const streakRef = useRef<number>(0);
  const isFinishingRef = useRef<boolean>(false);
  const lastTickSecRef = useRef<number>(-1);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3200);
  }, []);

  // === LOAD LOCAL DATA & QUESTS ===
  const refreshLocalData = useCallback(async () => {
    const p = await getOrInitLocalProfile();
    setProfile(p);
    setEditUsername(p.username);
    setEditBio(p.bio);

    const dailyKey = getWibDailyKey();
    const weeklyKey = getWibWeeklyKey();
    const allQuests = await localDb.quests.where('periodKey').anyOf([dailyKey, weeklyKey]).toArray();
    const qMap: Record<string, LocalQuestState> = {};
    for (const q of allQuests) qMap[q.questId] = q;
    setQuestStates(qMap);

    const history = await localDb.sessions.orderBy('playedAt').reverse().toArray();
    setRecentSessions(history);
  }, []);

  // === INITIALIZE & SYNC LISTENERS ===
  useEffect(() => {
    soundFX.isMuted = muted;
    localStorage.setItem('mr_muted', muted ? '1' : '0');
  }, [muted]);

  useEffect(() => {
    localStorage.setItem('mr_dark', darkMode ? '1' : '0');
  }, [darkMode]);

  useEffect(() => {
    const runInit = async () => {
      await refreshLocalData();
      if (navigator.onLine) {
        setIsSyncing(true);
        try {
          await syncWithSupabase();
          await refreshLocalData();
        } finally {
          setIsSyncing(false);
        }
      }
    };
    void runInit();

    const handleOnline = async () => {
      setIsOnline(true);
      setIsSyncing(true);
      try {
        await syncWithSupabase();
        await refreshLocalData();
        showToast('Kembali online — data berhasil disinkronkan.');
      } finally {
        setIsSyncing(false);
      }
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const authSub = supabase?.auth.onAuthStateChange(async (event) => {
      if (event === 'SIGNED_IN') {
        setIsSyncing(true);
        try {
          await syncWithSupabase();
          await refreshLocalData();
          showToast('Berhasil masuk dengan akun Google!');
        } finally {
          setIsSyncing(false);
        }
      }
    });

    const countdownClock = setInterval(() => setWibCountdowns(getWibCountdowns()), 30000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      authSub?.data.subscription.unsubscribe();
      clearInterval(countdownClock);
    };
  }, [refreshLocalData, showToast]);

  // === LOAD TOP 10 LEADERBOARD ===
  useEffect(() => {
    if (screen !== 'leaderboard') return;
    const loadLb = async () => {
      setLbLoading(true);
      try {
        const rows = await fetchTop10Leaderboard(lbModeKey, lbDifficulty);
        setLbEntries(rows);
      } finally {
        setLbLoading(false);
      }
    };
    void loadLb();
  }, [screen, lbModeKey, lbDifficulty, isOnline]);

  // === HELPER MODE KEY ===
  const getCurrentModeKey = useCallback((): string => {
    if (gameMode === 'ranked_timed') return `timed_${timedPresetSec}s`;
    if (gameMode === 'ranked_sprint') return `sprint_${sprintTargetQ}q`;
    return zenUnlimited ? 'zen_unlimited' : `zen_${zenCustomSec}s`;
  }, [gameMode, timedPresetSec, sprintTargetQ, zenCustomSec, zenUnlimited]);

  // === UPDATE QUEST PROGRESS LOKAL ===
  const updateLocalQuestProgress = useCallback(
    async (summary: SessionSummary, logs: QuestionLog[], diff: Difficulty) => {
      const dailyKey = getWibDailyKey();
      const weeklyKey = getWibWeeklyKey();

      const fastCount = logs.filter((l) => l.isCorrect && l.timeTakenMs < 1500).length;
      const perfectGame = logs.length >= 3 && summary.accuracyPct === 100 ? 1 : 0;

      const increments: { questId: string; type: 'daily' | 'weekly'; add: number }[] = [
        { questId: 'd_games', type: 'daily', add: 1 },
        { questId: 'd_accuracy', type: 'daily', add: perfectGame },
        { questId: 'd_fast', type: 'daily', add: fastCount },
        { questId: 'w_insane', type: 'weekly', add: diff === 'insane' ? summary.correctCount : 0 },
        { questId: 'w_score', type: 'weekly', add: summary.finalPureScore },
      ];

      for (const inc of increments) {
        if (inc.add <= 0) continue;
        const pKey = inc.type === 'daily' ? dailyKey : weeklyKey;
        const id = `${inc.questId}_${pKey}`;
        const existing = await localDb.quests.get(id);
        await localDb.quests.put({
          id,
          questId: inc.questId,
          periodKey: pKey,
          type: inc.type,
          progress: (existing?.progress ?? 0) + inc.add,
          claimedLocal: existing?.claimedLocal ?? false,
          claimedCloud: existing?.claimedCloud ?? false,
        });
      }
    },
    []
  );

  // === FINISH GAME ===
  const finishGame = useCallback(async () => {
    if (isFinishingRef.current) return;
    isFinishingRef.current = true;

    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    if (cooldownTimerRef.current) clearTimeout(cooldownTimerRef.current);

    const finalLogs = [...logsRef.current];
    const summary = summarizeGameSession(finalLogs, difficulty, gameMode);
    const modeKey = getCurrentModeKey();

    setLastLogs(finalLogs);
    setLastSummary(summary);
    setScreen('result');

    // Simpan ke Rolling 30 Riwayat Lokal
    if (finalLogs.length > 0) {
      await saveLocalSessionRolling30({
        mode: gameMode,
        modeKey,
        difficulty,
        pureScore: summary.finalPureScore,
        xpEarned: summary.questXpEarned,
        accuracyPct: summary.accuracyPct,
        totalTimeMs: summary.totalTimeMs,
        avgSpeedMs: summary.avgTimePerQuestionMs,
        logs: finalLogs,
        playedAt: Date.now(),
      });
    }

    // Jika Mode Ranked, update profil lokal, misi, & kirim ke RPC Anti-Cheat Supabase
    if (gameMode !== 'zen_practice' && finalLogs.length > 0) {
      const currentProf = await getOrInitLocalProfile();
      const fastestInSession = finalLogs
        .filter((l) => l.isCorrect)
        .reduce<number | null>((min, l) => (min === null || l.timeTakenMs < min ? l.timeTakenMs : min), null);

      await localDb.profiles.put({
        ...currentProf,
        questXp: currentProf.questXp + summary.questXpEarned,
        totalPureScore: currentProf.totalPureScore + summary.finalPureScore,
        gamesPlayed: currentProf.gamesPlayed + 1,
        totalSolved: currentProf.totalSolved + summary.correctCount,
        totalSkipped: currentProf.totalSkipped + summary.wrongOrSkippedCount,
        fastestAnswerMs:
          fastestInSession && currentProf.fastestAnswerMs
            ? Math.min(fastestInSession, currentProf.fastestAnswerMs)
            : fastestInSession ?? currentProf.fastestAnswerMs,
      });

      await updateLocalQuestProgress(summary, finalLogs, difficulty);

      // Kirim ke Cloud / Antrean Offline
      setLastSyncNote('Memverifikasi skor di server...');
      const syncRes = await submitRankedToCloudOrQueue(modeKey, difficulty, finalLogs);
      if (syncRes.synced) {
        setLastSyncNote(syncRes.isNewPb ? 'Rekor Pribadi Baru tersimpan ke Top 10 Global!' : 'Skor terverifikasi di Cloud.');
      } else if (syncRes.errorMsg) {
        setLastSyncNote(`Catatan verifikasi: ${syncRes.errorMsg}`);
      } else {
        setLastSyncNote(
          currentProf.userId
            ? 'Tersimpan offline — akan masuk Top 10 saat internet aktif.'
            : 'Tersimpan lokal (Masuk Google agar masuk Top 10 Global).'
        );
      }
      await refreshLocalData();
    } else if (gameMode === 'zen_practice') {
      setLastSyncNote('Mode Latihan Zen — Telemetri dicatat tanpa poin Ranked.');
      await refreshLocalData();
    }
  }, [difficulty, gameMode, getCurrentModeKey, refreshLocalData, updateLocalQuestProgress]);

  // === START LIVE GAME AFTER COUNTDOWN ===
  const beginLiveSession = useCallback(() => {
    isFinishingRef.current = false;
    logsRef.current = [];
    streakRef.current = 0;
    lastTickSecRef.current = -1;

    setPrevLog(null);
    setUserInput('');
    setLiveScore(0);
    setStreak(0);
    setAnsweredCount(0);
    setIsSkipCooldown(false);
    setFlashState('none');

    const firstQ = createMathQuestion(difficulty, selectedOps);
    setCurrentQ(firstQ);
    setScreen('playing');

    const startTime = performance.now();
    const totalDurationMs =
      gameMode === 'ranked_timed'
        ? timedPresetSec * 1000
        : gameMode === 'zen_practice' && !zenUnlimited
          ? Math.max(5, zenCustomSec) * 1000
          : 0;

    setTimeLeftMs(totalDurationMs);
    setElapsedMs(0);

    timerIntervalRef.current = setInterval(() => {
      const elapsed = performance.now() - startTime;
      setElapsedMs(elapsed);

      if (totalDurationMs > 0) {
        const rem = Math.max(0, totalDurationMs - elapsed);
        setTimeLeftMs(rem);

        const secCeil = Math.ceil(rem / 1000);
        if (secCeil <= 5 && secCeil > 0 && secCeil !== lastTickSecRef.current) {
          lastTickSecRef.current = secCeil;
          soundFX.playTimerTick(secCeil <= 2);
        }

        if (rem <= 0) {
          void finishGame();
        }
      }
    }, 50);

    setTimeout(() => inputRef.current?.focus(), 60);
  }, [difficulty, selectedOps, gameMode, timedPresetSec, zenCustomSec, zenUnlimited, finishGame]);

  // === START BUTTON -> COUNTDOWN 3-2-1-MULAI ===
  const handleStartRush = () => {
    setScreen('countdown');
    setCountdownStep(3);
    soundFX.playCountdownBeep(3);

    setTimeout(() => {
      setCountdownStep(2);
      soundFX.playCountdownBeep(2);
    }, 700);

    setTimeout(() => {
      setCountdownStep(1);
      soundFX.playCountdownBeep(1);
    }, 1400);

    setTimeout(() => {
      setCountdownStep('GO');
      soundFX.playCountdownBeep('GO');
    }, 2100);

    setTimeout(() => {
      beginLiveSession();
    }, 2550);
  };

  // === NEXT QUESTION HELPER ===
  const spawnNextOrFinish = useCallback(() => {
    if (gameMode === 'ranked_sprint' && logsRef.current.length >= sprintTargetQ) {
      void finishGame();
      return;
    }
    const nextQ = createMathQuestion(difficulty, selectedOps);
    setCurrentQ(nextQ);
    setUserInput('');
    setTimeout(() => inputRef.current?.focus(), 10);
  }, [gameMode, sprintTargetQ, difficulty, selectedOps, finishGame]);

  // === INPUT CHANGE HANDLER (AUTO-SUBMIT BENAR, BEBAS BACKSPACE) ===
  const handleAnswerChange = (rawVal: string) => {
    if (!currentQ || isSkipCooldown || isFinishingRef.current) return;

    const cleaned = normalizeUserInput(rawVal);
    setUserInput(cleaned);

    const check = checkAutoSubmit(currentQ, cleaned, streakRef.current, gameMode);
    if (check.isCorrect && check.log) {
      soundFX.playCorrect();
      logsRef.current.push(check.log);
      streakRef.current += 1;

      setPrevLog(check.log);
      setLiveScore((s) => s + check.log!.pointsEarned);
      setStreak(streakRef.current);
      setAnsweredCount(logsRef.current.length);
      setFlashState('correct');
      setTimeout(() => setFlashState('none'), 180);

      spawnNextOrFinish();
    }
  };

  // === SKIP BUTTON HANDLER (SELALU AKTIF = 0 POIN + COOLDOWN 0.8s) ===
  const triggerSkipQuestion = useCallback(() => {
    if (!currentQ || isSkipCooldown || isFinishingRef.current) return;

    soundFX.playSkipOrWrong();
    const skipLog = handleSkipAsWrong(currentQ, userInput);
    logsRef.current.push(skipLog);
    streakRef.current = 0;

    setPrevLog(skipLog);
    setStreak(0);
    setAnsweredCount(logsRef.current.length);
    setIsSkipCooldown(true);
    setFlashState('wrong');
    setUserInput('');

    cooldownTimerRef.current = setTimeout(() => {
      setIsSkipCooldown(false);
      setFlashState('none');
      spawnNextOrFinish();
    }, SKIP_COOLDOWN_MS);
  }, [currentQ, isSkipCooldown, userInput, spawnNextOrFinish]);

  // Cegah keyboard HP menutup saat klik tombol Lewati
  const handleSkipPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    triggerSkipQuestion();
  };

  // Shortcut Spasi di PC untuk tombol Lewati
  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === ' ') {
      e.preventDefault();
      triggerSkipQuestion();
    }
  };

  // === OPERATION TOGGLE ===
  const toggleOperation = (op: Operation) => {
    if (op === 'mixed') {
      setSelectedOps(['mixed']);
      return;
    }
    setSelectedOps((prev) => {
      const withoutMixed = prev.filter((item) => item !== 'mixed');
      if (withoutMixed.includes(op)) {
        const next = withoutMixed.filter((item) => item !== op);
        return next.length === 0 ? ['mixed'] : next;
      }
      return [...withoutMixed, op];
    });
  };

  // === PROFILE ACTIONS ===
  const handleSaveProfile = async () => {
    const check = validateProfileInput(editUsername, editBio);
    if (!check.valid) {
      setProfileError(check.errorMessage ?? 'Input tidak valid.');
      return;
    }
    setProfileError(null);
    try {
      const updated = await updateProfileOnline(check.cleanUsername, check.cleanBio);
      setProfile(updated);
      showToast('Profil berhasil diperbarui!');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Gagal menyimpan ke server.');
    }
  };

  const handleClaimQuest = async (questId: string, type: 'daily' | 'weekly', xpReward: number) => {
    const res = await claimQuestRewardService(questId, type, xpReward);
    showToast(res.message);
    if (res.success) {
      soundFX.playCorrect();
      await refreshLocalData();
    }
  };

  const handleLogout = async () => {
    const fresh = await logoutAndClearLocal();
    setProfile(fresh);
    await refreshLocalData();
    showToast('Berhasil keluar. Data lokal dibersihkan ke mode Tamu.');
  };

  const handleResetLocal = async () => {
    if (!window.confirm('Reset seluruh data dan riwayat lokal di perangkat ini?')) return;
    const fresh = await clearAllLocalData();
    setProfile(fresh);
    await refreshLocalData();
    showToast('Data lokal berhasil direset.');
  };

  const handleDeleteAccount = async () => {
    if (
      !window.confirm(
        'PERINGATAN: Akun MathRush, level, misi, dan seluruh rekor Top 10 Global kamu akan dihapus permanen. Lanjutkan?'
      )
    ) {
      return;
    }
    try {
      const fresh = await deleteCloudAccountAndLocal();
      setProfile(fresh);
      await refreshLocalData();
      showToast('Akun dan seluruh data Cloud telah dihapus permanen.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus akun.');
    }
  };

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      if (cooldownTimerRef.current) clearTimeout(cooldownTimerRef.current);
    };
  }, []);

  const levelInfo = calculateUserLevel(profile?.questXp ?? 0);
  const lifetimeTotalQ = (profile?.totalSolved ?? 0) + (profile?.totalSkipped ?? 0);
  const lifetimeAcc =
    lifetimeTotalQ > 0 ? Math.round(((profile?.totalSolved ?? 0) / lifetimeTotalQ) * 1000) / 10 : 100;

  // Theme classes
  const bgMain = darkMode ? 'bg-slate-950 text-slate-100' : 'bg-[#F8FAFC] text-slate-900';
  const cardCls = darkMode
    ? 'bg-slate-900 border-slate-800'
    : 'bg-white border-slate-200/90 shadow-xs';
  const mutedCls = darkMode ? 'text-slate-400' : 'text-slate-500';
  const pillInactive = darkMode
    ? 'bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-800'
    : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200/70';

  return (
    <div className={`min-h-screen transition-colors duration-200 ${bgMain}`}>
      {/* TOAST NOTIFICATION */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-slate-900 text-white text-sm font-semibold shadow-lg border border-slate-700">
          {toast}
        </div>
      )}

      {/* TOP NAVIGATION BAR (Sembunyi saat bermain aktif biar lega untuk keyboard HP) */}
      {screen !== 'playing' && screen !== 'countdown' && (
        <header
          className={`sticky top-0 z-30 backdrop-blur-md border-b ${darkMode ? 'bg-slate-950/85 border-slate-800' : 'bg-[#F8FAFC]/85 border-slate-200/80'
            }`}
        >
          <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
            <button
              onClick={() => setScreen('home')}
              className="flex items-center gap-2.5 text-left group cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition-transform">
                <Zap className="w-5 h-5 fill-white" />
              </div>
              <div>
                <div className="font-extrabold text-lg leading-none tracking-tight">MathRush</div>
                <div className={`text-[11px] font-medium flex items-center gap-1 mt-0.5 ${mutedCls}`}>
                  {isOnline ? (
                    <>
                      <Cloud className="w-3 h-3 text-emerald-500" />
                      {isSyncing ? 'Menyinkronkan...' : profile?.userId ? 'Cloud Aktif' : 'Online · Tamu'}
                    </>
                  ) : (
                    <>
                      <CloudOff className="w-3 h-3 text-amber-500" /> Mode Offline
                    </>
                  )}
                </div>
              </div>
            </button>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                onClick={() => setScreen('leaderboard')}
                className={`p-2 sm:px-3 sm:py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer ${screen === 'leaderboard'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : pillInactive
                  }`}
                title="Top 10 Global"
              >
                <Trophy className="w-4 h-4" />
                <span className="hidden sm:inline">Top 10</span>
              </button>

              <button
                onClick={() => setMuted((m) => !m)}
                className={`p-2 rounded-xl border transition cursor-pointer ${pillInactive}`}
                title={muted ? 'Nyalakan Suara' : 'Matikan Suara'}
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                onClick={() => setDarkMode((d) => !d)}
                className={`p-2 rounded-xl border transition cursor-pointer ${pillInactive}`}
                title="Ubah Tema"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <button
                onClick={() => setScreen('profile')}
                className={`flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-xl border transition cursor-pointer ${screen === 'profile'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : cardCls
                  }`}
              >
                {profile?.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt="Avatar"
                    className="w-6 h-6 rounded-lg object-cover"
                  />
                ) : (
                  <div className="w-6 h-6 rounded-lg bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <User className="w-3.5 h-3.5" />
                  </div>
                )}
                <span className="text-xs font-bold tabular-nums">Lv.{levelInfo.level}</span>
              </button>
            </div>
          </div>
        </header>
      )}

      {/* MAIN CONTAINER */}
      <main className="max-w-3xl mx-auto px-4 py-6">
        {/* ================= SCREEN 1: HOME LOBBY ================= */}
        {screen === 'home' && (
          <div className="space-y-5">
            {/* Banner Login Google untuk Guest */}
            {!profile?.userId && isOnline && (
              <div
                className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${cardCls}`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-bold text-sm">Simpan Progres & Masuk Top 10 Global</div>
                    <div className={`text-xs ${mutedCls}`}>
                      Tetap bisa main offline kapan saja, lanjutkan di HP atau Laptop.
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => void loginWithGoogle()}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 transition cursor-pointer"
                >
                  Masuk dengan Google
                </button>
              </div>
            )}

            {/* Mode Selector (3 Tab) */}
            <section className={`rounded-3xl border p-4 sm:p-5 ${cardCls}`}>
              <div className="text-xs font-bold uppercase tracking-wider mb-3 text-indigo-500">
                1. Pilih Mode Permainan
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'ranked_timed', label: 'Mode Waktu', sub: 'Ranked · Top 10' },
                    { id: 'ranked_sprint', label: 'Mode Sprint', sub: 'Tanpa Timer Mundur' },
                    { id: 'zen_practice', label: 'Latihan Zen', sub: 'Bebas · 0 Poin' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setGameMode(m.id)}
                    className={`p-3 rounded-2xl border text-left transition cursor-pointer ${gameMode === m.id
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                      : pillInactive
                      }`}
                  >
                    <div className="font-bold text-xs sm:text-sm">{m.label}</div>
                    <div
                      className={`text-[10px] sm:text-xs mt-0.5 ${gameMode === m.id ? 'text-indigo-100' : mutedCls
                        }`}
                    >
                      {m.sub}
                    </div>
                  </button>
                ))}
              </div>

              {/* Pengaturan Durasi / Jumlah Soal */}
              <div className="mt-4 pt-4 border-t border-slate-200/60 dark:border-slate-800">
                {gameMode === 'ranked_timed' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`text-xs font-semibold mr-1 ${mutedCls}`}>Durasi:</span>
                    {[15, 30, 60, 120].map((sec) => (
                      <button
                        key={sec}
                        onClick={() => setTimedPresetSec(sec)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold border tabular-nums transition cursor-pointer ${timedPresetSec === sec
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : pillInactive
                          }`}
                      >
                        {sec} Detik
                      </button>
                    ))}
                  </div>
                )}

                {gameMode === 'ranked_sprint' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`text-xs font-semibold mr-1 ${mutedCls}`}>Target Soal:</span>
                    {[10, 25, 50].map((q) => (
                      <button
                        key={q}
                        onClick={() => setSprintTargetQ(q)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold border tabular-nums transition cursor-pointer ${sprintTargetQ === q
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : pillInactive
                          }`}
                      >
                        {q} Soal
                      </button>
                    ))}
                  </div>
                )}

                {gameMode === 'zen_practice' && (
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={zenUnlimited}
                        onChange={(e) => setZenUnlimited(e.target.checked)}
                        className="rounded accent-indigo-600 w-4 h-4"
                      />
                      Tanpa Batas Waktu
                    </label>
                    {!zenUnlimited && (
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-semibold ${mutedCls}`}>Timer Bebas (detik):</span>
                        <input
                          type="number"
                          min={5}
                          max={3600}
                          value={zenCustomSec}
                          onChange={(e) => setZenCustomSec(Math.max(5, Number(e.target.value) || 60))}
                          className={`w-24 px-3 py-1.5 rounded-xl border text-xs font-bold tabular-nums ${cardCls}`}
                        />
                      </div>
                    )}
                    <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400">
                      Hanya latihan & telemetri (tidak masuk skor Ranked)
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* Difficulty Bento Grid */}
            <section className={`rounded-3xl border p-4 sm:p-5 ${cardCls}`}>
              <div className="text-xs font-bold uppercase tracking-wider mb-3 text-indigo-500">
                2. Tingkat Kesulitan
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {(['easy', 'medium', 'hard', 'insane'] as Difficulty[]).map((diff) => {
                  const meta = DIFFICULTY_META[diff];
                  const active = difficulty === diff;
                  return (
                    <button
                      key={diff}
                      onClick={() => {
                        setDifficulty(diff);
                        if (diff !== 'insane') {
                          setSelectedOps((curr) => {
                            const basicOnly = curr.filter((op) =>
                              ['mixed', 'add', 'sub', 'mul', 'div'].includes(op)
                            );
                            return basicOnly.length > 0 ? basicOnly : ['mixed'];
                          });
                        }
                      }}
                      className={`p-3.5 rounded-2xl border-2 text-left transition cursor-pointer ${active
                        ? `${meta.border} ${meta.activeBg}`
                        : darkMode
                          ? 'border-slate-800 hover:border-slate-700 bg-slate-900'
                          : 'border-slate-200/80 hover:border-slate-300 bg-white'
                        }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-sm sm:text-base">{meta.name}</span>
                        <span className={`text-[11px] font-extrabold px-2 py-0.5 rounded-lg ${meta.badge}`}>
                          {meta.mult}
                        </span>
                      </div>
                      <div className={`text-xs mt-1 ${mutedCls}`}>{meta.desc}</div>
                    </button>
                  );
                })}
              </div>

              {/* Pilihan Operasi */}
              <div className="mt-4 pt-4 border-t border-slate-200/60 dark:border-slate-800">
                <div className={`text-xs font-semibold mb-2 ${mutedCls}`}>Pilihan Operasi Soal:</div>
                <div className="flex flex-wrap gap-2">
                  {BASIC_OPS.map((op) => (
                    <button
                      key={op.id}
                      onClick={() => toggleOperation(op.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${selectedOps.includes(op.id)
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : pillInactive
                        }`}
                    >
                      {op.label}
                    </button>
                  ))}
                  {difficulty === 'insane' &&
                    INSANE_OPS.map((op) => (
                      <button
                        key={op.id}
                        onClick={() => toggleOperation(op.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${selectedOps.includes(op.id)
                          ? 'bg-rose-600 text-white border-rose-600'
                          : pillInactive
                          }`}
                      >
                        {op.label}
                      </button>
                    ))}
                </div>
              </div>
            </section>

            {/* Tombol Start Utama */}
            <button
              onClick={handleStartRush}
              className="w-full py-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 active:translate-y-0.5 text-white font-extrabold text-lg shadow-lg shadow-indigo-600/25 border-b-4 border-indigo-800 flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Zap className="w-5 h-5 fill-white" />
              Mulai Rush!
            </button>

            {/* Footer Legal Links (Wajib untuk Verifikasi Google OAuth & Play Store) */}
            <footer className={`pt-4 pb-6 text-center text-xs space-x-4 ${mutedCls}`}>
              <Link to="/privacy" className="hover:underline">
                Kebijakan Privasi
              </Link>
              <span>·</span>
              <Link to="/terms" className="hover:underline">
                Syarat & Ketentuan
              </Link>
            </footer>
          </div>
        )}

        {/* ================= SCREEN 2: COUNTDOWN 3-2-1-MULAI ================= */}
        {screen === 'countdown' && (
          <div className="min-h-[70vh] flex flex-col items-center justify-center text-center">
            <div className={`text-sm font-bold uppercase tracking-widest mb-4 ${mutedCls}`}>
              Siapkan Jarimu di Keyboard!
            </div>
            <div
              key={String(countdownStep)}
              className="text-7xl sm:text-8xl font-extrabold text-indigo-600 dark:text-indigo-400 animate-bounce tabular-nums"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {countdownStep === 'GO' ? 'MULAI!' : countdownStep}
            </div>
            <div className={`mt-6 text-xs font-medium ${mutedCls}`}>
              {DIFFICULTY_META[difficulty].name} · {getCurrentModeKey().replace('_', ' ').toUpperCase()}
            </div>
          </div>
        )}

        {/* ================= SCREEN 3: LIVE GAMEPLAY (TOP-HALF ERGONOMICS) ================= */}
        {screen === 'playing' && currentQ && (
          <div className="max-w-xl mx-auto pt-1 space-y-4">
            {/* Compact Top Telemetry Bar */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-1 rounded-xl text-xs font-extrabold ${DIFFICULTY_META[difficulty].badge}`}>
                  {DIFFICULTY_META[difficulty].name}
                </span>
                <span className="px-2.5 py-1 rounded-xl text-xs font-extrabold bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center gap-1 tabular-nums">
                  <Flame className="w-3.5 h-3.5 fill-amber-500" /> {streak}x
                </span>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className={`text-[10px] font-bold uppercase ${mutedCls}`}>
                    {gameMode === 'ranked_sprint'
                      ? `Soal ${answeredCount}/${sprintTargetQ}`
                      : gameMode === 'zen_practice' && zenUnlimited
                        ? 'Waktu Berjalan'
                        : 'Sisa Waktu'}
                  </div>
                  <div
                    className={`text-lg font-extrabold tabular-nums leading-none ${gameMode !== 'ranked_sprint' && !(gameMode === 'zen_practice' && zenUnlimited) && timeLeftMs <= 5000
                      ? 'text-rose-500'
                      : ''
                      }`}
                  >
                    {gameMode === 'ranked_sprint' || (gameMode === 'zen_practice' && zenUnlimited)
                      ? `${(elapsedMs / 1000).toFixed(1)}d`
                      : `${(timeLeftMs / 1000).toFixed(1)}d`}
                  </div>
                </div>

                <button
                  onClick={() => void finishGame()}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${pillInactive}`}
                >
                  Selesai
                </button>
              </div>
            </div>

            {/* Smooth Progress Bar */}
            <div className={`h-2 w-full rounded-full overflow-hidden ${darkMode ? 'bg-slate-800' : 'bg-slate-200'}`}>
              <div
                className={`h-full transition-all duration-100 rounded-full ${gameMode === 'ranked_timed' && timeLeftMs <= 5000 ? 'bg-rose-500' : 'bg-indigo-600'
                  }`}
                style={{
                  width:
                    gameMode === 'ranked_sprint'
                      ? `${Math.min(100, (answeredCount / sprintTargetQ) * 100)}%`
                      : gameMode === 'ranked_timed'
                        ? `${Math.max(0, (timeLeftMs / (timedPresetSec * 1000)) * 100)}%`
                        : zenUnlimited
                          ? '100%'
                          : `${Math.max(0, (timeLeftMs / (zenCustomSec * 1000)) * 100)}%`,
                }}
              />
            </div>

            {/* Main Question Card (Tinggi ringkas agar tidak tertutup keyboard angka HP) */}
            <div
              className={`rounded-3xl border-2 p-5 sm:p-7 transition-colors duration-150 ${cardCls} ${flashState === 'correct'
                ? 'border-emerald-500 bg-emerald-500/5'
                : flashState === 'wrong'
                  ? 'border-rose-500 bg-rose-500/10'
                  : darkMode
                    ? 'border-slate-800'
                    : 'border-slate-200'
                }`}
            >
              {/* Skor Live & Log Soal Sebelumnya */}
              <div className="flex items-center justify-between text-xs mb-3">
                <span className={`font-bold tabular-nums ${mutedCls}`}>
                  {prevLog ? (
                    prevLog.isCorrect ? (
                      <span className="text-emerald-600 dark:text-emerald-400">
                        ✓ {prevLog.equation} = {prevLog.correctAnswer} ({(prevLog.timeTakenMs / 1000).toFixed(2)}d)
                      </span>
                    ) : (
                      <span className="text-rose-500">
                        ✕ {prevLog.equation} = {prevLog.correctAnswer} (0 Poin)
                      </span>
                    )
                  ) : (
                    'Ketik angka — otomatis lanjut saat benar'
                  )}
                </span>
                {gameMode !== 'zen_practice' && (
                  <span className="font-extrabold text-indigo-600 dark:text-indigo-400 tabular-nums">
                    {liveScore.toLocaleString('id-ID')} pts
                  </span>
                )}
              </div>

              {/* Persamaan Besar */}
              <div
                className="text-center text-4xl sm:text-5xl font-extrabold tracking-tight my-4 tabular-nums select-none"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {currentQ.display}
              </div>

              {/* Catatan khusus pembagian desimal Insane */}
              {currentQ.isDecimal && (
                <div className="text-center mb-3">
                  <span className="inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">
                    Bulatkan tepat 2 angka di belakang koma (contoh: 8,33)
                  </span>
                </div>
              )}

              {/* Input Native Keyboard + Tombol Skip Selalu Aktif */}
              <div className="flex items-stretch gap-2 mt-4">
                <input
                  ref={inputRef}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  value={userInput}
                  disabled={isSkipCooldown}
                  onChange={(e) => handleAnswerChange(e.target.value)}
                  onKeyDown={handleInputKeyDown}
                  placeholder={isSkipCooldown ? 'Cooldown 0,8d...' : 'Ketik jawaban...'}
                  className={`flex-1 min-w-0 px-4 py-3.5 rounded-2xl border-2 text-center text-2xl font-extrabold tabular-nums outline-none transition ${darkMode
                    ? 'bg-slate-950 border-slate-700 focus:border-indigo-500 text-white'
                    : 'bg-slate-50 border-slate-300 focus:border-indigo-600 text-slate-900'
                    }`}
                />

                <button
                  type="button"
                  onPointerDown={handleSkipPointerDown}
                  disabled={isSkipCooldown}
                  className={`px-4 rounded-2xl font-bold text-xs sm:text-sm border-2 flex flex-col items-center justify-center shrink-0 transition cursor-pointer ${isSkipCooldown
                    ? 'bg-rose-500/20 border-rose-500/40 text-rose-500 opacity-70'
                    : darkMode
                      ? 'bg-slate-800 border-slate-700 text-slate-200 hover:border-rose-500 hover:text-rose-400'
                      : 'bg-slate-100 border-slate-200 text-slate-700 hover:border-rose-400 hover:text-rose-600'
                    }`}
                >
                  <SkipForward className="w-4 h-4 mb-0.5" />
                  <span>Lewati</span>
                  <span className="text-[10px] opacity-75">0 Poin</span>
                </button>
              </div>

              <div className={`text-center text-[11px] mt-3 ${mutedCls}`}>
                Bebas tekan <strong>Backspace</strong> jika salah ketik · Tekan <strong>Spasi</strong> di PC untuk Lewati
              </div>
            </div>
          </div>
        )}

        {/* ================= SCREEN 4: RESULT & PER-QUESTION TELEMETRY ================= */}
        {screen === 'result' && lastSummary && (
          <div className="space-y-4">
            {/* Hero Result Card */}
            <div className={`rounded-3xl border p-6 text-center ${cardCls}`}>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 mb-3">
                {DIFFICULTY_META[difficulty].name} · {getCurrentModeKey().replace('_', ' ').toUpperCase()}
              </div>
              <div className={`text-xs font-bold uppercase tracking-wider ${mutedCls}`}>Skor Murni</div>
              <div
                className="text-5xl sm:text-6xl font-extrabold text-indigo-600 dark:text-indigo-400 my-1 tabular-nums"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {lastSummary.finalPureScore.toLocaleString('id-ID')}
              </div>

              {lastSummary.accuracyPct < 75 && gameMode !== 'zen_practice' && (
                <div className="text-xs font-semibold text-rose-500 mt-1">
                  Penalti anti-spam aktif (Akurasi di bawah 75%)
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                {lastSummary.questXpEarned > 0 && (
                  <span className="px-3 py-1 rounded-xl text-xs font-extrabold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                    +{lastSummary.questXpEarned} Quest XP
                  </span>
                )}
                <span className={`text-xs font-medium ${mutedCls}`}>{lastSyncNote}</span>
              </div>

              {/* 3-Column Metrics */}
              <div className="grid grid-cols-3 gap-2.5 mt-6">
                <div className={`p-3 rounded-2xl border ${darkMode ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200/70'}`}>
                  <Target className="w-4 h-4 mx-auto text-emerald-500 mb-1" />
                  <div className="text-lg font-extrabold tabular-nums">{lastSummary.accuracyPct}%</div>
                  <div className={`text-[11px] ${mutedCls}`}>
                    {lastSummary.correctCount} Benar · {lastSummary.wrongOrSkippedCount} Lewat
                  </div>
                </div>
                <div className={`p-3 rounded-2xl border ${darkMode ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200/70'}`}>
                  <Clock className="w-4 h-4 mx-auto text-blue-500 mb-1" />
                  <div className="text-lg font-extrabold tabular-nums">
                    {(lastSummary.avgTimePerQuestionMs / 1000).toFixed(2)}d
                  </div>
                  <div className={`text-[11px] ${mutedCls}`}>Rata-rata / soal</div>
                </div>
                <div className={`p-3 rounded-2xl border ${darkMode ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200/70'}`}>
                  <Zap className="w-4 h-4 mx-auto text-violet-500 mb-1" />
                  <div className="text-lg font-extrabold tabular-nums">
                    {(lastSummary.totalTimeMs / 1000).toFixed(1)}d
                  </div>
                  <div className={`text-[11px] ${mutedCls}`}>Total Waktu</div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-2.5 mt-6">
                <button
                  onClick={handleStartRush}
                  className="py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" /> Main Lagi
                </button>
                <button
                  onClick={() => setScreen('home')}
                  className={`py-3.5 rounded-2xl font-bold text-sm border cursor-pointer ${pillInactive}`}
                >
                  Ubah Pengaturan
                </button>
              </div>
            </div>

            {/* Rincian Waktu Setiap Soal */}
            <div className={`rounded-3xl border p-5 ${cardCls}`}>
              <div className="font-bold text-sm mb-3 flex items-center justify-between">
                <span>Rincian Waktu Setiap Soal ({lastLogs.length})</span>
                <span className={`text-xs font-normal ${mutedCls}`}>Tersimpan di memori lokal</span>
              </div>
              {lastLogs.length === 0 ? (
                <div className={`text-sm py-6 text-center ${mutedCls}`}>Belum ada soal yang diselesaikan.</div>
              ) : (
                <div className="divide-y divide-slate-200/60 dark:divide-slate-800 max-h-80 overflow-y-auto pr-1">
                  {lastLogs.map((log, idx) => (
                    <div key={`${log.questionId}_${idx}`} className="py-2.5 flex items-center justify-between text-sm gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {log.isCorrect ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                        )}
                        <div className="truncate">
                          <span className={`text-xs font-bold mr-1.5 ${mutedCls}`}>#{idx + 1}</span>
                          <span className="font-bold tabular-nums">
                            {log.equation} = {log.correctAnswer}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                        <span className={`text-xs font-semibold ${mutedCls}`}>
                          {(log.timeTakenMs / 1000).toFixed(2)}d
                        </span>
                        <span
                          className={`text-xs font-extrabold px-2 py-0.5 rounded-lg ${log.isCorrect
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                            }`}
                        >
                          {log.isCorrect ? `+${log.pointsEarned}` : '0 pts'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= SCREEN 5: TOP 10 GLOBAL LEADERBOARD ================= */}
        {screen === 'leaderboard' && (
          <div className="space-y-4">
            <div className={`rounded-3xl border p-5 ${cardCls}`}>
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-xl font-extrabold flex items-center gap-2">
                    <Trophy className="w-5 h-5 text-amber-500" /> Top 10 Global
                  </h2>
                  <p className={`text-xs mt-0.5 ${mutedCls}`}>
                    Peringkat berdasarkan Rekor Skor Murni terverifikasi server.
                  </p>
                </div>
              </div>

              {/* Filter Mode & Kesulitan */}
              <div className="space-y-2.5 mb-5">
                <div className="flex flex-wrap gap-1.5">
                  {LEADERBOARD_MODES.map((m) => (
                    <button
                      key={m.key}
                      onClick={() => setLbModeKey(m.key)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${lbModeKey === m.key ? 'bg-indigo-600 text-white border-indigo-600' : pillInactive
                        }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(['easy', 'medium', 'hard', 'insane'] as Difficulty[]).map((d) => (
                    <button
                      key={d}
                      onClick={() => setLbDifficulty(d)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${lbDifficulty === d ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : pillInactive
                        }`}
                    >
                      {DIFFICULTY_META[d].name}
                    </button>
                  ))}
                </div>
              </div>

              {!isOnline ? (
                <div className={`py-10 text-center text-sm ${mutedCls}`}>
                  <CloudOff className="w-8 h-8 mx-auto mb-2 text-amber-500" />
                  Mode Offline aktif. Hubungkan internet untuk melihat Top 10 Global.
                </div>
              ) : lbLoading ? (
                <div className={`py-10 text-center text-sm ${mutedCls}`}>Memuat papan peringkat...</div>
              ) : lbEntries.length === 0 ? (
                <div className={`py-10 text-center text-sm ${mutedCls}`}>
                  Belum ada rekor di kategori ini. Jadilah peringkat #1 sekarang!
                </div>
              ) : (
                <div className="divide-y divide-slate-200/60 dark:divide-slate-800">
                  {lbEntries.map((row) => {
                    const isMe = profile?.userId && row.user_id === profile.userId;
                    return (
                      <div
                        key={`${row.user_id}_${row.global_rank}`}
                        className={`py-3 px-2 flex items-center justify-between gap-3 rounded-xl ${isMe ? 'bg-indigo-500/10' : ''
                          }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-7 h-7 rounded-xl font-extrabold text-xs flex items-center justify-center shrink-0 tabular-nums ${row.global_rank === 1
                              ? 'bg-amber-400 text-slate-950'
                              : row.global_rank === 2
                                ? 'bg-slate-300 text-slate-900'
                                : row.global_rank === 3
                                  ? 'bg-amber-700 text-white'
                                  : pillInactive
                              }`}
                          >
                            #{row.global_rank}
                          </div>
                          {row.avatar_url ? (
                            <img src={row.avatar_url} alt="" className="w-8 h-8 rounded-xl object-cover shrink-0" />
                          ) : (
                            <div className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-600 flex items-center justify-center shrink-0">
                              <User className="w-4 h-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-bold text-sm truncate flex items-center gap-1.5">
                              {row.username}
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                                Lv.{row.user_level}
                              </span>
                            </div>
                            <div className={`text-[11px] tabular-nums ${mutedCls}`}>
                              Akurasi {row.best_accuracy}% · {(row.avg_speed_ms / 1000).toFixed(2)}d/soal
                            </div>
                          </div>
                        </div>
                        <div className="font-extrabold text-base text-indigo-600 dark:text-indigo-400 tabular-nums shrink-0">
                          {row.best_pure_score.toLocaleString('id-ID')}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= SCREEN 6: USER PROFILE, QUESTS & SETTINGS ================= */}
        {screen === 'profile' && profile && (
          <div className="space-y-4">
            {/* Profile Header Card */}
            <div className={`rounded-3xl border p-5 ${cardCls}`}>
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  {profile.avatarUrl ? (
                    <img src={profile.avatarUrl} alt="Avatar" className="w-14 h-14 rounded-2xl object-cover shrink-0" />
                  ) : (
                    <div className="w-14 h-14 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                      <User className="w-7 h-7" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="font-extrabold text-lg truncate">{profile.username}</div>
                    <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                      Lv.{levelInfo.level} · {levelInfo.rankTitle}
                    </div>
                    <p className={`text-xs mt-1 line-clamp-2 ${mutedCls}`}>{profile.bio}</p>
                  </div>
                </div>
                {!profile.userId && isOnline && (
                  <button
                    onClick={() => void loginWithGoogle()}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    Login Google
                  </button>
                )}
              </div>

              {/* Quest XP Bar */}
              <div className="mt-4">
                <div className="flex justify-between text-xs font-bold mb-1 tabular-nums">
                  <span>Quest XP: {profile.questXp.toLocaleString('id-ID')}</span>
                  <span className={mutedCls}>
                    {levelInfo.currentLevelXp} / {levelInfo.nextLevelXp} XP ke Lv.{levelInfo.level + 1}
                  </span>
                </div>
                <div className={`h-2.5 w-full rounded-full overflow-hidden ${darkMode ? 'bg-slate-800' : 'bg-slate-200'}`}>
                  <div
                    className="h-full bg-amber-500 rounded-full transition-all"
                    style={{ width: `${Math.min(100, (levelInfo.currentLevelXp / levelInfo.nextLevelXp) * 100)}%` }}
                  />
                </div>
              </div>

              {/* Lifetime Stats Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-5">
                {[
                  { label: 'Total Skor', val: profile.totalPureScore.toLocaleString('id-ID') },
                  { label: 'Total Game', val: String(profile.gamesPlayed) },
                  { label: 'Akurasi', val: `${lifetimeAcc}%` },
                  {
                    label: 'Tercepat',
                    val: profile.fastestAnswerMs ? `${(profile.fastestAnswerMs / 1000).toFixed(2)}d` : '—',
                  },
                ].map((st) => (
                  <div
                    key={st.label}
                    className={`p-3 rounded-2xl border text-center ${darkMode ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200/70'
                      }`}
                  >
                    <div className="text-base font-extrabold tabular-nums">{st.val}</div>
                    <div className={`text-[11px] ${mutedCls}`}>{st.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Sub-Tabs: Misi | Riwayat 30 Game | Pengaturan */}
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'quests', label: 'Misi (XP)', icon: Award },
                  { id: 'history', label: 'Riwayat (30)', icon: History },
                  { id: 'settings', label: 'Pengaturan', icon: Settings },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setProfileTab(tab.id)}
                    className={`py-2.5 px-3 rounded-2xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer transition ${profileTab === tab.id ? 'bg-indigo-600 text-white border-indigo-600' : pillInactive
                      }`}
                  >
                    <Icon className="w-4 h-4" /> {tab.label}
                  </button>
                );
              })}
            </div>

            {/* TAB 1: DAILY & WEEKLY QUESTS */}
            {profileTab === 'quests' && (
              <div className={`rounded-3xl border p-5 space-y-4 ${cardCls}`}>
                {profile.clockTampered && (
                  <div className="p-3 rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    Jam perangkat terdeteksi mundur. Klaim Misi dikunci sementara hingga waktu kembali normal.
                  </div>
                )}

                {(['daily', 'weekly'] as const).map((qType) => (
                  <div key={qType}>
                    <div className="flex items-center justify-between mb-2.5">
                      <h3 className="font-extrabold text-sm">
                        {qType === 'daily' ? 'Misi Harian (Reset 00:00 WIB)' : 'Misi Mingguan (Reset Malam Minggu 00:00 WIB)'}
                      </h3>
                      <span className={`text-xs font-bold tabular-nums ${mutedCls}`}>
                        Sisa: {qType === 'daily' ? wibCountdowns.dailyText : wibCountdowns.weeklyText}
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      {QUEST_DEFINITIONS.filter((q) => q.type === qType).map((q) => {
                        const st = questStates[q.id];
                        const progress = Math.min(q.target, st?.progress ?? 0);
                        const ready = progress >= q.target && !st?.claimedLocal;
                        const claimed = Boolean(st?.claimedLocal);
                        return (
                          <div
                            key={q.id}
                            className={`p-3.5 rounded-2xl border ${darkMode ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-50 border-slate-200/70'
                              }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <div className="font-bold text-xs sm:text-sm">{q.title}</div>
                                <div className={`text-[11px] font-semibold mt-0.5 tabular-nums ${mutedCls}`}>
                                  Progres: {progress.toLocaleString('id-ID')} / {q.target.toLocaleString('id-ID')} · Hadiah +{q.xpReward} XP
                                </div>
                              </div>
                              {claimed ? (
                                <span className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
                                  Selesai ✓
                                </span>
                              ) : ready ? (
                                <button
                                  onClick={() => void handleClaimQuest(q.id, q.type, q.xpReward)}
                                  disabled={profile.clockTampered}
                                  className="px-3.5 py-1.5 rounded-xl text-xs font-extrabold bg-amber-500 hover:bg-amber-600 text-slate-950 shrink-0 cursor-pointer disabled:opacity-50"
                                >
                                  Klaim +{q.xpReward} XP
                                </button>
                              ) : (
                                <ChevronRight className={`w-4 h-4 shrink-0 ${mutedCls}`} />
                              )}
                            </div>
                            <div className={`h-1.5 w-full rounded-full mt-2.5 overflow-hidden ${darkMode ? 'bg-slate-800' : 'bg-slate-200'}`}>
                              <div
                                className={`h-full rounded-full ${claimed ? 'bg-emerald-500' : 'bg-indigo-600'}`}
                                style={{ width: `${Math.min(100, (progress / q.target) * 100)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* TAB 2: ROLLING 30 LOCAL HISTORY */}
            {profileTab === 'history' && (
              <div className={`rounded-3xl border p-5 ${cardCls}`}>
                <h3 className="font-extrabold text-sm mb-3">30 Permainan Terakhir (Memori Lokal)</h3>
                {recentSessions.length === 0 ? (
                  <div className={`text-sm py-8 text-center ${mutedCls}`}>Belum ada riwayat permainan.</div>
                ) : (
                  <div className="divide-y divide-slate-200/60 dark:divide-slate-800">
                    {recentSessions.map((s) => (
                      <div key={s.id} className="py-3 flex items-center justify-between gap-2 text-xs sm:text-sm">
                        <div>
                          <div className="font-bold">
                            {DIFFICULTY_META[s.difficulty].name} · {s.modeKey.replace('_', ' ').toUpperCase()}
                          </div>
                          <div className={`text-[11px] tabular-nums ${mutedCls}`}>
                            Akurasi {s.accuracyPct}% · {(s.avgSpeedMs / 1000).toFixed(2)}d/soal · {s.logs.length} soal
                          </div>
                        </div>
                        <div className="text-right tabular-nums">
                          <div className="font-extrabold text-indigo-600 dark:text-indigo-400">
                            {s.mode === 'zen_practice' ? 'ZEN' : `${s.pureScore.toLocaleString('id-ID')} pts`}
                          </div>
                          <div className={`text-[10px] ${mutedCls}`}>
                            {new Date(s.playedAt).toLocaleDateString('id-ID')}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: PENGATURAN PROFIL, PRIVASI & HAPUS AKUN */}
            {profileTab === 'settings' && (
              <div className={`rounded-3xl border p-5 space-y-5 ${cardCls}`}>
                <div className="space-y-3">
                  <h3 className="font-extrabold text-sm">Edit Nama & Bio (Otomatis Terfilter)</h3>
                  <div>
                    <label className={`block text-xs font-semibold mb-1 ${mutedCls}`}>Nama Tampilan (3–20 karakter)</label>
                    <input
                      type="text"
                      maxLength={20}
                      value={editUsername}
                      onChange={(e) => setEditUsername(e.target.value)}
                      className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold ${cardCls}`}
                    />
                  </div>
                  <div>
                    <label className={`block text-xs font-semibold mb-1 ${mutedCls}`}>Bio Singkat (maks. 100 karakter)</label>
                    <textarea
                      rows={2}
                      maxLength={100}
                      value={editBio}
                      onChange={(e) => setEditBio(e.target.value)}
                      className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${cardCls}`}
                    />
                  </div>
                  {profileError && <div className="text-xs font-bold text-rose-500">{profileError}</div>}
                  <button
                    onClick={() => void handleSaveProfile()}
                    className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Simpan Perubahan
                  </button>
                </div>

                <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800 space-y-2.5">
                  <h3 className="font-extrabold text-sm">Akun & Privasi Data</h3>
                  <div className="flex flex-wrap gap-2">
                    {profile.userId && (
                      <button
                        onClick={() => void handleLogout()}
                        className={`px-4 py-2.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${pillInactive}`}
                      >
                        <LogOut className="w-4 h-4" /> Keluar (Bersihkan Lokal)
                      </button>
                    )}

                    <button
                      onClick={() => void handleResetLocal()}
                      className="px-4 py-2.5 rounded-xl text-xs font-bold border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" /> Reset Data Lokal
                    </button>

                    {profile.userId && (
                      <button
                        onClick={() => void handleDeleteAccount()}
                        className="px-4 py-2.5 rounded-xl text-xs font-bold border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" /> Hapus Akun & Data Cloud
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}