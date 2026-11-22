import { useState, useEffect, useRef, useCallback, type PointerEvent, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { UserAvatar } from './components/UserAvatar';
import {
  Zap,
  Play,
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

type ScreenView = 'home' | 'countdown' | 'playing' | 'result' | 'quests' | 'leaderboard' | 'profile';

const DIFFICULTY_META: Record<
  Difficulty,
  {
    name: string;
    pillText: string;
    desc: string;
    targetText: string;
    xpText: string;
    badgeLight: string;
    badgeDark: string;
    borderActive: string;
    bgActiveLight: string;
    bgActiveDark: string;
  }
> = {
  easy: {
    name: 'Mudah',
    pillText: '1x Poin · Base 100',
    desc: 'Tambah, kurang, kali & bagi angka satuan ramah pemula.',
    targetText: 'Target Ideal: 1,5d/soal',
    xpText: '+5 XP Misi/benar',
    badgeLight: 'bg-emerald-100 text-emerald-700',
    badgeDark: 'bg-emerald-500/20 text-emerald-300',
    borderActive: 'border-emerald-500',
    bgActiveLight: 'bg-emerald-50/70',
    bgActiveDark: 'bg-emerald-500/10',
  },
  medium: {
    name: 'Sedang',
    pillText: '3x Poin · Base 300',
    desc: 'Angka puluhan menengah untuk melatih kecepatan refleks.',
    targetText: 'Target Ideal: 2,5d/soal',
    xpText: '+12 XP Misi/benar',
    badgeLight: 'bg-blue-100 text-blue-700',
    badgeDark: 'bg-blue-500/20 text-blue-300',
    borderActive: 'border-blue-500',
    bgActiveLight: 'bg-blue-50/70',
    bgActiveDark: 'bg-blue-500/10',
  },
  hard: {
    name: 'Sulit',
    pillText: '8x Poin · Base 800',
    desc: 'Angka ratusan dan perkalian/pembagian dua digit.',
    targetText: 'Target Ideal: 4,0d/soal',
    xpText: '+25 XP Misi/benar',
    badgeLight: 'bg-violet-100 text-violet-700',
    badgeDark: 'bg-violet-500/20 text-violet-300',
    borderActive: 'border-violet-500',
    bgActiveLight: 'bg-violet-50/70',
    bgActiveDark: 'bg-violet-500/10',
  },
  insane: {
    name: 'Insane',
    pillText: '20x Poin · Base 2.000',
    desc: 'Pangkat x², Akar √x, Persen %, Modulo & Bagi 2 Desimal (8,33).',
    targetText: 'Target Ideal: 6,0d/soal',
    xpText: '+50 XP Misi/benar',
    badgeLight: 'bg-rose-100 text-rose-700',
    badgeDark: 'bg-rose-500/20 text-rose-300',
    borderActive: 'border-rose-500',
    bgActiveLight: 'bg-rose-50/70',
    bgActiveDark: 'bg-rose-500/10',
  },
};

const BASIC_OPS: { id: Operation; label: string; symbol: string }[] = [
  { id: 'mixed', label: 'Campuran', symbol: '★' },
  { id: 'add', label: 'Tambah', symbol: '+' },
  { id: 'sub', label: 'Kurang', symbol: '−' },
  { id: 'mul', label: 'Kali', symbol: '×' },
  { id: 'div', label: 'Bagi Bulat', symbol: '÷' },
];

const INSANE_OPS: { id: Operation; label: string; symbol: string }[] = [
  { id: 'pow', label: 'Pangkat', symbol: 'xʸ' },
  { id: 'sqrt', label: 'Akar', symbol: '√' },
  { id: 'pct', label: 'Persen', symbol: '%' },
  { id: 'mod', label: 'Modulo', symbol: 'mod' },
  { id: 'div_dec', label: '2 Desimal', symbol: ',00' },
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
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [selectedOps, setSelectedOps] = useState<Operation[]>(['mixed']);
  const [timedPresetSec, setTimedPresetSec] = useState<number>(60);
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
  const [timeLeftMs, setTimeLeftMs] = useState<number>(60000);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [isSkipCooldown, setIsSkipCooldown] = useState<boolean>(false);
  const [flashState, setFlashState] = useState<'none' | 'correct' | 'wrong'>('none');
  const [floatingPts, setFloatingPts] = useState<{ id: number; value: number } | null>(null);

  // === RESULT STATE ===
  const [lastSummary, setLastSummary] = useState<SessionSummary | null>(null);
  const [displayFinalScore, setDisplayFinalScore] = useState<number>(0);
  const [lastLogs, setLastLogs] = useState<QuestionLog[]>([]);
  const [lastSyncNote, setLastSyncNote] = useState<string>('');

  // === LEADERBOARD STATE ===
  const [lbModeKey, setLbModeKey] = useState<string>('timed_60s');
  const [lbDifficulty, setLbDifficulty] = useState<Difficulty>('medium');
  const [lbEntries, setLbEntries] = useState<LeaderboardEntry[]>([]);
  const [lbLoading, setLbLoading] = useState<boolean>(false);

  // === PROFILE EDIT STATE ===
  const [editUsername, setEditUsername] = useState<string>('');
  const [editBio, setEditBio] = useState<string>('');
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileTab, setProfileTab] = useState<'history' | 'settings'>('history');

  // === REFS ANTI STALE-CLOSURE ===
  const inputRef = useRef<HTMLInputElement>(null);
  const logsRef = useRef<QuestionLog[]>([]);
  const streakRef = useRef<number>(0);
  const floatIdRef = useRef<number>(0);
  const isFinishingRef = useRef<boolean>(false);
  const lastTickSecRef = useRef<number>(-1);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3200);
  }, []);

  // === ANIMASI COUNT-UP SKOR DI HALAMAN HASIL ===
  useEffect(() => {
    if (screen !== 'result' || !lastSummary) return;
    const target = lastSummary.finalPureScore;
    if (target <= 0) {
      setDisplayFinalScore(0);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const duration = 650;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      // Ease-out cubic agar berhenti lembut di angka akhir
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayFinalScore(Math.round(target * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [screen, lastSummary]);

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

    const authSub = supabase?.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        // Wajib dibungkus setTimeout(..., 0) agar tidak kena auth-lock deadlock Supabase v2
        setTimeout(() => {
          void (async () => {
            setIsSyncing(true);
            try {
              await syncWithSupabase();
              await refreshLocalData();
              if (event === 'SIGNED_IN') showToast('Berhasil masuk dengan akun Google!');
            } finally {
              setIsSyncing(false);
            }
          })();
        }, 0);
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

      setLastSyncNote('Memverifikasi skor di server...');
      const syncRes = await submitRankedToCloudOrQueue(modeKey, difficulty, finalLogs);
      if (syncRes.synced) {
        setLastSyncNote(
          syncRes.isNewPb ? 'Rekor Pribadi Baru tersimpan ke Top 10 Global!' : 'Skor terverifikasi di Cloud.'
        );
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
    setFloatingPts(null);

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
    }, 650);

    setTimeout(() => {
      setCountdownStep(1);
      soundFX.playCountdownBeep(1);
    }, 1300);

    setTimeout(() => {
      setCountdownStep('GO');
      soundFX.playCountdownBeep('GO');
    }, 1950);

    setTimeout(() => {
      beginLiveSession();
    }, 2400);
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

  // === INPUT CHANGE HANDLER ===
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
      setTimeout(() => setFlashState('none'), 220);

      if (check.log.pointsEarned > 0) {
        floatIdRef.current += 1;
        setFloatingPts({ id: floatIdRef.current, value: check.log.pointsEarned });
      }

      spawnNextOrFinish();
    }
  };

  // === SKIP BUTTON HANDLER ===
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

  const handleSkipPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    triggerSkipQuestion();
  };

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

  const claimableQuestCount = QUEST_DEFINITIONS.filter((q) => {
    const st = questStates[q.id];
    return (st?.progress ?? 0) >= q.target && !st?.claimedLocal;
  }).length;

  // === EXPLICIT THEME CLASSES ===
  const bgMain = darkMode ? 'bg-slate-950 text-slate-100' : 'bg-[#F8FAFC] text-slate-900';
  const cardCls = darkMode
    ? 'bg-slate-900 border-slate-800 shadow-none'
    : 'bg-white border-slate-200/90 shadow-xs';
  const subCardCls = darkMode
    ? 'bg-slate-950/60 border-slate-800'
    : 'bg-slate-50/90 border-slate-200/80';
  const dividerCls = darkMode ? 'border-slate-800' : 'border-slate-200/80';
  const divideListCls = darkMode ? 'divide-slate-800' : 'divide-slate-200/80';
  const mutedCls = darkMode ? 'text-slate-400' : 'text-slate-500';
  const pillInactive = darkMode
    ? 'bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-800'
    : 'bg-slate-100/90 text-slate-600 border-slate-200 hover:bg-slate-200/70';

  const navItems: {
    id: 'home' | 'quests' | 'leaderboard' | 'profile';
    label: string;
    icon: typeof Play;
    badge?: number;
  }[] = [
      { id: 'home', label: 'Arena', icon: Play },
      { id: 'quests', label: 'Misi', icon: Target, badge: claimableQuestCount },
      { id: 'leaderboard', label: 'Top 10 Global', icon: Trophy },
      { id: 'profile', label: 'Profil', icon: User },
    ];

  const isUrgentTimer =
    gameMode !== 'ranked_sprint' &&
    !(gameMode === 'zen_practice' && zenUnlimited) &&
    timeLeftMs <= 5000;

  return (
    <div className={`min-h-screen transition-colors duration-300 ${bgMain}`}>
      {/* TOAST NOTIFICATION */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 px-4 py-2.5 rounded-2xl bg-slate-900 text-white text-sm font-semibold shadow-xl border border-slate-700 animate-toast-in">
          {toast}
        </div>
      )}

      {/* TOP NAVIGATION BAR */}
      {screen !== 'playing' && screen !== 'countdown' && (
        <header
          className={`sticky top-0 z-30 backdrop-blur-md border-b transition-colors duration-300 ${darkMode ? 'bg-slate-950/90 border-slate-800' : 'bg-white/90 border-slate-200/80'
            }`}
        >
          <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
            {/* Brand Left */}
            <button
              onClick={() => setScreen('home')}
              className="flex items-center gap-2.5 text-left group cursor-pointer shrink-0 active:scale-95 transition-transform"
            >
              <div className="w-10 h-10 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-sm group-hover:scale-105 group-hover:-rotate-3 transition-transform duration-200">
                <Zap className="w-5 h-5 fill-white" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-lg leading-none tracking-tight text-indigo-600">
                    MathRush
                  </span>
                  <span
                    className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-md ${darkMode ? 'bg-indigo-500/20 text-indigo-300' : 'bg-indigo-100 text-indigo-700'
                      }`}
                  >
                    ID v2.0
                  </span>
                </div>
                <div className={`text-[11px] font-medium flex items-center gap-1 mt-0.5 ${mutedCls}`}>
                  {isOnline ? (
                    <>
                      <Cloud className="w-3 h-3 text-emerald-500" />
                      {isSyncing
                        ? 'Menyinkronkan...'
                        : profile?.userId
                          ? 'Cloud Aktif'
                          : 'Arena Hitung Cepat'}
                    </>
                  ) : (
                    <>
                      <CloudOff className="w-3 h-3 text-amber-500" /> Mode Offline
                    </>
                  )}
                </div>
              </div>
            </button>

            {/* Center Segmented Nav (Desktop) */}
            <nav
              className={`hidden md:flex items-center gap-1 p-1 rounded-2xl border ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-slate-100/90 border-slate-200/80'
                }`}
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = screen === item.id || (item.id === 'home' && screen === 'result');
                return (
                  <button
                    key={item.id}
                    onClick={() => setScreen(item.id)}
                    className={`relative px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all duration-150 active:scale-95 cursor-pointer ${active
                      ? darkMode
                        ? 'bg-slate-800 text-indigo-400 shadow-xs'
                        : 'bg-white text-indigo-600 shadow-xs'
                      : darkMode
                        ? 'text-slate-400 hover:text-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                      }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                    {item.badge && item.badge > 0 ? (
                      <span className="ml-0.5 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center animate-pulse">
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>

            {/* Right Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                onClick={() => setScreen('profile')}
                className={`tactile-press flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-extrabold cursor-pointer ${darkMode
                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-300 hover:bg-amber-500/20'
                  : 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100/80'
                  }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span className="tabular-nums">Lv.{levelInfo.level}</span>
                <span className="hidden sm:inline opacity-50">·</span>
                <span className="hidden sm:inline max-w-[100px] truncate">{profile?.username ?? 'Tamu'}</span>
              </button>

              <button
                onClick={() => setMuted((m) => !m)}
                className={`tactile-press p-2 rounded-xl border cursor-pointer ${pillInactive}`}
                title={muted ? 'Nyalakan Suara' : 'Matikan Suara'}
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                onClick={() => setDarkMode((d) => !d)}
                className={`tactile-press p-2 rounded-xl border cursor-pointer ${pillInactive}`}
                title="Ubah Tema"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Mobile 4-Tab Sub-Navigation Bar */}
          <div
            className={`md:hidden border-t px-2 py-1.5 grid grid-cols-4 gap-1 ${darkMode ? 'border-slate-800 bg-slate-950/90' : 'border-slate-200/70 bg-white/95'
              }`}
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = screen === item.id || (item.id === 'home' && screen === 'result');
              return (
                <button
                  key={item.id}
                  onClick={() => setScreen(item.id)}
                  className={`relative py-1.5 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95 cursor-pointer ${active
                    ? darkMode
                      ? 'bg-indigo-500/20 text-indigo-300'
                      : 'bg-indigo-50 text-indigo-600'
                    : mutedCls
                    }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="truncate max-w-full">{item.id === 'leaderboard' ? 'Top 10' : item.label}</span>
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute top-1 right-2 w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                  ) : null}
                </button>
              );
            })}
          </div>
        </header>
      )}

      {/* MAIN CONTAINER */}
      <main className="max-w-4xl mx-auto px-4 py-6">
        {/* ================= SCREEN 1: HOME LOBBY ================= */}
        {screen === 'home' && (
          <div key="screen-home" className="space-y-5">
            {/* Greeting & Quick Sync Card */}
            <div
              className={`stagger-1 rounded-3xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${cardCls}`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <UserAvatar
                  src={profile?.avatarUrl}
                  name={profile?.username}
                  sizeClass="w-12 h-12 rounded-2xl shadow-xs"
                  textClass="text-xl"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-base sm:text-lg truncate">
                      Halo, {profile?.username ?? 'Pemain Tamu'}!
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${darkMode ? 'bg-indigo-500/20 text-indigo-300' : 'bg-indigo-50 text-indigo-600'
                        }`}
                    >
                      Lv.{levelInfo.level} // {levelInfo.rankTitle}
                    </span>
                  </div>
                  <div className={`text-xs mt-1 tabular-nums ${mutedCls}`}>
                    Total Skor Murni:{' '}
                    <strong className={darkMode ? 'text-slate-200' : 'text-slate-800'}>
                      {(profile?.totalPureScore ?? 0).toLocaleString('id-ID')}
                    </strong>{' '}
                    · Soal Terjawab:{' '}
                    <strong className={darkMode ? 'text-slate-200' : 'text-slate-800'}>
                      {(profile?.totalSolved ?? 0).toLocaleString('id-ID')}
                    </strong>
                  </div>
                </div>
              </div>

              {!profile?.userId ? (
                <button
                  onClick={() => void loginWithGoogle()}
                  disabled={!isOnline}
                  className={`tactile-press px-4 py-2.5 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50 ${darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-100 hover:border-indigo-500'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-400 hover:text-indigo-600 shadow-xs'
                    }`}
                >
                  <Cloud className="w-4 h-4 text-indigo-500" />
                  Simpan Progress via Google
                </button>
              ) : (
                <div
                  className={`px-3.5 py-2 rounded-2xl border text-xs font-bold flex items-center gap-2 shrink-0 ${darkMode
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    }`}
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  Tersinkronisasi Cloud
                </div>
              )}
            </div>

            {/* SECTION 1: PILIH MODE PERMAINAN */}
            <section className={`stagger-2 rounded-3xl border p-5 sm:p-6 ${cardCls}`}>
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white text-xs font-extrabold flex items-center justify-center">
                    1
                  </span>
                  <h2 className="font-extrabold text-base">Pilih Mode Permainan</h2>
                </div>
                <span className={`text-xs font-medium ${mutedCls}`}>
                  {gameMode === 'zen_practice' ? 'Mode Latihan Santai' : 'Mode Kompetitif (Ranked)'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(
                  [
                    {
                      id: 'ranked_timed',
                      label: 'Mode Waktu',
                      desc: 'Kejar skor tertinggi sebelum waktu habis',
                      badge: 'Ranked',
                      isRanked: true,
                      icon: Clock,
                    },
                    {
                      id: 'ranked_sprint',
                      label: 'Mode Sprint',
                      desc: 'Tanpa timer mundur, adu cepat jumlah soal',
                      badge: 'Ranked',
                      isRanked: true,
                      icon: Flame,
                    },
                    {
                      id: 'zen_practice',
                      label: 'Latihan Zen',
                      desc: 'Timer bebas sesuka hati tanpa tekanan skor',
                      badge: '0 Poin',
                      isRanked: false,
                      icon: Sparkles,
                    },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  const active = gameMode === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setGameMode(m.id)}
                      className={`tactile-press p-4 rounded-2xl border-2 text-left cursor-pointer flex flex-col justify-between ${active
                        ? darkMode
                          ? 'border-indigo-500 bg-indigo-500/10'
                          : 'border-indigo-600 bg-indigo-50/50 shadow-sm'
                        : darkMode
                          ? 'border-slate-800 bg-slate-950/40 hover:border-slate-700'
                          : 'border-slate-200/80 bg-white hover:border-slate-300'
                        }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center transition-transform duration-200 ${active
                            ? 'bg-indigo-600 text-white shadow-xs scale-105'
                            : darkMode
                              ? 'bg-slate-800 text-slate-300'
                              : 'bg-slate-100 text-slate-600'
                            }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <span
                          className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full ${m.isRanked
                            ? darkMode
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-amber-100/90 text-amber-700'
                            : darkMode
                              ? 'bg-sky-500/20 text-sky-300'
                              : 'bg-sky-100 text-sky-700'
                            }`}
                        >
                          {m.badge}
                        </span>
                      </div>
                      <div>
                        <div className="font-extrabold text-sm">{m.label}</div>
                        <div className={`text-xs mt-1 leading-snug ${mutedCls}`}>{m.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Pengaturan Durasi / Target Soal */}
              <div className={`mt-5 pt-4 border-t flex flex-wrap items-center justify-between gap-3 ${dividerCls}`}>
                {gameMode === 'ranked_timed' && (
                  <>
                    <span className={`text-xs font-bold ${mutedCls}`}>Durasi Waktu:</span>
                    <div className="flex flex-wrap gap-2">
                      {[15, 30, 60, 120].map((sec) => (
                        <button
                          key={sec}
                          onClick={() => setTimedPresetSec(sec)}
                          className={`tactile-press px-4 py-2 rounded-xl text-xs font-extrabold border tabular-nums cursor-pointer ${timedPresetSec === sec
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : pillInactive
                            }`}
                        >
                          {sec} Detik
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {gameMode === 'ranked_sprint' && (
                  <>
                    <span className={`text-xs font-bold ${mutedCls}`}>Target Jumlah Soal:</span>
                    <div className="flex flex-wrap gap-2">
                      {[10, 25, 50].map((q) => (
                        <button
                          key={q}
                          onClick={() => setSprintTargetQ(q)}
                          className={`tactile-press px-4 py-2 rounded-xl text-xs font-extrabold border tabular-nums cursor-pointer ${sprintTargetQ === q
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : pillInactive
                            }`}
                        >
                          {q} Soal
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {gameMode === 'zen_practice' && (
                  <div className="w-full flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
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
                            className={`w-24 px-3 py-1.5 rounded-xl border text-xs font-extrabold tabular-nums ${cardCls}`}
                          />
                        </div>
                      )}
                    </div>
                    <span
                      className={`text-[11px] font-bold px-3 py-1 rounded-full ${darkMode ? 'bg-sky-500/20 text-sky-300' : 'bg-sky-100 text-sky-700'
                        }`}
                    >
                      Telemetri saja · Tidak masuk skor Ranked
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* SECTION 2: TINGKAT KESULITAN & BOBOT SKOR */}
            <section className={`stagger-3 rounded-3xl border p-5 sm:p-6 ${cardCls}`}>
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white text-xs font-extrabold flex items-center justify-center">
                    2
                  </span>
                  <h2 className="font-extrabold text-base">Tingkat Kesulitan & Bobot Skor</h2>
                </div>
                <span className={`hidden sm:inline text-xs font-medium ${mutedCls}`}>
                  Makin sulit & cepat, makin besar poin
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                      className={`tactile-press p-4 rounded-2xl border-2 text-left cursor-pointer ${active
                        ? `${meta.borderActive} ${darkMode ? meta.bgActiveDark : meta.bgActiveLight} shadow-sm`
                        : darkMode
                          ? 'border-slate-800 bg-slate-950/40 hover:border-slate-700'
                          : 'border-slate-200/80 bg-white hover:border-slate-300'
                        }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-base">{meta.name}</span>
                        <span
                          className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full tabular-nums ${darkMode ? meta.badgeDark : meta.badgeLight
                            }`}
                        >
                          {meta.pillText}
                        </span>
                      </div>
                      <p className={`text-xs mt-1.5 leading-relaxed ${mutedCls}`}>{meta.desc}</p>
                      <div className={`text-[11px] font-semibold mt-3 flex items-center gap-2 tabular-nums ${mutedCls}`}>
                        <span>{meta.targetText}</span>
                        <span>·</span>
                        <span>{meta.xpText}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* SECTION 3: JENIS OPERASI SOAL */}
            <section className={`stagger-4 rounded-3xl border p-5 sm:p-6 ${cardCls}`}>
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white text-xs font-extrabold flex items-center justify-center">
                    3
                  </span>
                  <h2 className="font-extrabold text-base">Jenis Operasi Soal</h2>
                </div>
                <span className={`text-xs font-medium ${mutedCls}`}>Bisa pilih lebih dari satu</span>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {BASIC_OPS.map((op) => {
                  const active = selectedOps.includes(op.id);
                  return (
                    <button
                      key={op.id}
                      onClick={() => toggleOperation(op.id)}
                      className={`tactile-press pl-2 pr-3.5 py-2 rounded-2xl text-xs font-extrabold border flex items-center gap-2 cursor-pointer ${active
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : darkMode
                          ? 'bg-slate-950/60 text-slate-300 border-slate-800 hover:border-slate-700'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                        }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-extrabold ${active
                          ? 'bg-white/20 text-white'
                          : darkMode
                            ? 'bg-slate-800 text-slate-300'
                            : 'bg-slate-200/80 text-slate-700'
                          }`}
                      >
                        {op.id === 'mixed' ? <Sparkles className="w-3.5 h-3.5" /> : op.symbol}
                      </span>
                      <span>{op.label}</span>
                    </button>
                  );
                })}

                {difficulty === 'insane' &&
                  INSANE_OPS.map((op) => {
                    const active = selectedOps.includes(op.id);
                    return (
                      <button
                        key={op.id}
                        onClick={() => toggleOperation(op.id)}
                        className={`tactile-press animate-screen-in pl-2 pr-3.5 py-2 rounded-2xl text-xs font-extrabold border flex items-center gap-2 cursor-pointer ${active
                          ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                          : darkMode
                            ? 'bg-rose-500/10 text-rose-300 border-rose-500/30 hover:border-rose-500/50'
                            : 'bg-rose-50 text-rose-700 border-rose-200 hover:border-rose-300'
                          }`}
                      >
                        <span
                          className={`min-w-6 h-6 px-1 rounded-lg flex items-center justify-center text-[11px] font-extrabold ${active
                            ? 'bg-white/20 text-white'
                            : darkMode
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-rose-200/70 text-rose-800'
                            }`}
                        >
                          {op.symbol}
                        </span>
                        <span>{op.label}</span>
                      </button>
                    );
                  })}
              </div>
            </section>

            {/* TOMBOL START UTAMA */}
            <button
              onClick={handleStartRush}
              className="stagger-4 tactile-press animate-cta-glow w-full py-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-lg border-b-4 border-indigo-800 flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <Play className="w-5 h-5 fill-white" />
              Mulai Rush Sekarang!
            </button>

            {/* Footer Legal Links */}
            <footer className={`pt-3 pb-6 text-center text-xs space-x-4 ${mutedCls}`}>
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
            <div className={`text-sm font-bold uppercase tracking-widest mb-4 animate-screen-in ${mutedCls}`}>
              Siapkan Jarimu di Keyboard!
            </div>
            <div
              key={String(countdownStep)}
              className={`text-7xl sm:text-9xl font-extrabold animate-countdown-pop tabular-nums ${countdownStep === 'GO' ? 'text-emerald-500' : 'text-indigo-600'
                }`}
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {countdownStep === 'GO' ? 'MULAI!' : countdownStep}
            </div>
            <div className={`mt-6 text-xs font-semibold px-3.5 py-1.5 rounded-full border ${cardCls} ${mutedCls}`}>
              {DIFFICULTY_META[difficulty].name} · {getCurrentModeKey().replace('_', ' ').toUpperCase()}
            </div>
          </div>
        )}

        {/* ================= SCREEN 3: LIVE GAMEPLAY ================= */}
        {screen === 'playing' && currentQ && (
          <div key="screen-playing" className="max-w-xl mx-auto pt-1 space-y-4 animate-screen-in">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`px-2.5 py-1 rounded-xl text-xs font-extrabold ${darkMode ? DIFFICULTY_META[difficulty].badgeDark : DIFFICULTY_META[difficulty].badgeLight
                    }`}
                >
                  {DIFFICULTY_META[difficulty].name}
                </span>
                <span
                  key={streak}
                  className={`px-2.5 py-1 rounded-xl text-xs font-extrabold flex items-center gap-1 tabular-nums ${streak > 0 ? 'animate-streak-pop' : ''
                    } ${darkMode ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-100 text-amber-700'}`}
                >
                  <Flame className="w-3.5 h-3.5 fill-amber-500 text-amber-500" /> {streak}x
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
                    className={`text-lg font-extrabold tabular-nums leading-none ${isUrgentTimer ? 'text-rose-500 animate-urgent-pulse' : ''
                      }`}
                  >
                    {gameMode === 'ranked_sprint' || (gameMode === 'zen_practice' && zenUnlimited)
                      ? `${(elapsedMs / 1000).toFixed(1)}d`
                      : `${(timeLeftMs / 1000).toFixed(1)}d`}
                  </div>
                </div>

                <button
                  onClick={() => void finishGame()}
                  className={`tactile-press px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${pillInactive}`}
                >
                  Selesai
                </button>
              </div>
            </div>

            <div className={`h-2 w-full rounded-full overflow-hidden ${darkMode ? 'bg-slate-800' : 'bg-slate-200'}`}>
              <div
                className={`h-full transition-all duration-100 rounded-full ${isUrgentTimer ? 'bg-rose-500' : 'bg-indigo-600'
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

            {/* Question Card with Shake & Floating Score Popup */}
            <div
              className={`relative rounded-3xl border-2 p-5 sm:p-7 transition-colors duration-150 ${cardCls} ${flashState === 'correct'
                ? 'border-emerald-500 bg-emerald-500/5'
                : flashState === 'wrong'
                  ? 'border-rose-500 bg-rose-500/10 animate-shake'
                  : darkMode
                    ? 'border-slate-800'
                    : 'border-slate-200'
                }`}
            >
              {/* Floating +Poin Popup */}
              {floatingPts && (
                <div
                  key={floatingPts.id}
                  className="pointer-events-none absolute top-4 right-6 text-sm sm:text-base font-extrabold text-emerald-500 tabular-nums animate-float-score"
                >
                  +{floatingPts.value.toLocaleString('id-ID')}
                </div>
              )}

              <div className="flex items-center justify-between text-xs mb-3">
                <span className={`font-bold tabular-nums ${mutedCls}`}>
                  {prevLog ? (
                    prevLog.isCorrect ? (
                      <span className="text-emerald-500">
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
                  <span className="font-extrabold text-indigo-500 tabular-nums">
                    {liveScore.toLocaleString('id-ID')} pts
                  </span>
                )}
              </div>

              {/* Persamaan Besar (Keyed by ID -> smooth pop tiap ganti soal) */}
              <div
                key={currentQ.id}
                className="text-center text-4xl sm:text-5xl font-extrabold tracking-tight my-4 tabular-nums select-none animate-question-in"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {currentQ.display}
              </div>

              {currentQ.isDecimal && (
                <div className="text-center mb-3 animate-question-in">
                  <span
                    className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full ${darkMode ? 'bg-rose-500/20 text-rose-300' : 'bg-rose-100 text-rose-700'
                      }`}
                  >
                    Bulatkan tepat 2 angka di belakang koma (contoh: 8,33)
                  </span>
                </div>
              )}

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
                  className={`flex-1 min-w-0 px-4 py-3.5 rounded-2xl border-2 text-center text-2xl font-extrabold tabular-nums outline-none transition-all duration-150 ${darkMode
                    ? 'bg-slate-950 border-slate-700 focus:border-indigo-500 text-white'
                    : 'bg-slate-50 border-slate-300 focus:border-indigo-600 text-slate-900'
                    }`}
                />

                <button
                  type="button"
                  onPointerDown={handleSkipPointerDown}
                  disabled={isSkipCooldown}
                  className={`tactile-press px-4 rounded-2xl font-bold text-xs sm:text-sm border-2 flex flex-col items-center justify-center shrink-0 cursor-pointer ${isSkipCooldown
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
          <div key="screen-result" className="space-y-4">
            <div className={`stagger-1 rounded-3xl border p-6 text-center ${cardCls}`}>
              <div
                className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold mb-3 ${darkMode ? 'bg-indigo-500/20 text-indigo-300' : 'bg-indigo-100 text-indigo-700'
                  }`}
              >
                {DIFFICULTY_META[difficulty].name} · {getCurrentModeKey().replace('_', ' ').toUpperCase()}
              </div>
              <div className={`text-xs font-bold uppercase tracking-wider ${mutedCls}`}>Skor Murni</div>
              <div
                className="text-5xl sm:text-6xl font-extrabold text-indigo-600 my-1 tabular-nums"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {displayFinalScore.toLocaleString('id-ID')}
              </div>

              {lastSummary.accuracyPct < 75 && gameMode !== 'zen_practice' && (
                <div className="text-xs font-semibold text-rose-500 mt-1">
                  Penalti anti-spam aktif (Akurasi di bawah 75%)
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                {lastSummary.questXpEarned > 0 && (
                  <span
                    className={`px-3 py-1 rounded-xl text-xs font-extrabold ${darkMode ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-100 text-amber-700'
                      }`}
                  >
                    +{lastSummary.questXpEarned} Quest XP
                  </span>
                )}
                <span className={`text-xs font-medium ${mutedCls}`}>{lastSyncNote}</span>
              </div>

              <div className="grid grid-cols-3 gap-2.5 mt-6">
                <div className={`stagger-2 p-3 rounded-2xl border ${subCardCls}`}>
                  <Target className="w-4 h-4 mx-auto text-emerald-500 mb-1" />
                  <div className="text-lg font-extrabold tabular-nums">{lastSummary.accuracyPct}%</div>
                  <div className={`text-[11px] ${mutedCls}`}>
                    {lastSummary.correctCount} Benar · {lastSummary.wrongOrSkippedCount} Lewat
                  </div>
                </div>
                <div className={`stagger-3 p-3 rounded-2xl border ${subCardCls}`}>
                  <Clock className="w-4 h-4 mx-auto text-blue-500 mb-1" />
                  <div className="text-lg font-extrabold tabular-nums">
                    {(lastSummary.avgTimePerQuestionMs / 1000).toFixed(2)}d
                  </div>
                  <div className={`text-[11px] ${mutedCls}`}>Rata-rata / soal</div>
                </div>
                <div className={`stagger-4 p-3 rounded-2xl border ${subCardCls}`}>
                  <Zap className="w-4 h-4 mx-auto text-violet-500 mb-1" />
                  <div className="text-lg font-extrabold tabular-nums">
                    {(lastSummary.totalTimeMs / 1000).toFixed(1)}d
                  </div>
                  <div className={`text-[11px] ${mutedCls}`}>Total Waktu</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 mt-6">
                <button
                  onClick={handleStartRush}
                  className="tactile-press py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer border-b-4 border-indigo-800"
                >
                  <RotateCcw className="w-4 h-4" /> Main Lagi
                </button>
                <button
                  onClick={() => setScreen('home')}
                  className={`tactile-press py-3.5 rounded-2xl font-bold text-sm border cursor-pointer ${pillInactive}`}
                >
                  Ubah Pengaturan
                </button>
              </div>
            </div>

            <div className={`stagger-2 rounded-3xl border p-5 ${cardCls}`}>
              <div className="font-bold text-sm mb-3 flex items-center justify-between">
                <span>Rincian Waktu Setiap Soal ({lastLogs.length})</span>
                <span className={`text-xs font-normal ${mutedCls}`}>Tersimpan di memori lokal</span>
              </div>
              {lastLogs.length === 0 ? (
                <div className={`text-sm py-6 text-center ${mutedCls}`}>Belum ada soal yang diselesaikan.</div>
              ) : (
                <div className={`divide-y max-h-80 overflow-y-auto pr-1 ${divideListCls}`}>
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
                            ? darkMode
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-emerald-100 text-emerald-700'
                            : darkMode
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-rose-100 text-rose-700'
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

        {/* ================= SCREEN 5: MISI HARIAN & MINGGUAN ================= */}
        {screen === 'quests' && profile && (
          <div key="screen-quests" className="space-y-4 animate-screen-in">
            <div className={`rounded-3xl border p-5 sm:p-6 ${cardCls}`}>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div>
                  <h2 className="text-xl font-extrabold flex items-center gap-2">
                    <Award className="w-5 h-5 text-indigo-500" /> Misi & Level XP
                  </h2>
                  <p className={`text-xs mt-0.5 ${mutedCls}`}>
                    Selesaikan misi untuk mengumpulkan Quest XP dan menaikkan Level akunmu.
                  </p>
                </div>
                <div
                  className={`px-3.5 py-2 rounded-2xl border text-xs font-extrabold tabular-nums ${darkMode
                    ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                    : 'bg-amber-50 border-amber-200 text-amber-700'
                    }`}
                >
                  Lv.{levelInfo.level} · {profile.questXp.toLocaleString('id-ID')} XP
                </div>
              </div>

              {profile.clockTampered && (
                <div
                  className={`p-3.5 rounded-2xl mb-5 text-xs font-bold flex items-center gap-2 ${darkMode ? 'bg-rose-500/20 text-rose-300' : 'bg-rose-100 text-rose-700'
                    }`}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Jam perangkat terdeteksi mundur. Klaim Misi dikunci sementara hingga waktu kembali normal.
                </div>
              )}

              <div className="space-y-6">
                {(['daily', 'weekly'] as const).map((qType) => (
                  <div key={qType}>
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="font-extrabold text-sm">
                        {qType === 'daily'
                          ? 'Misi Harian (Reset 00:00 WIB)'
                          : 'Misi Mingguan (Reset Malam Minggu 00:00 WIB)'}
                      </h3>
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-full tabular-nums ${darkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
                          }`}
                      >
                        Reset: {qType === 'daily' ? wibCountdowns.dailyText : wibCountdowns.weeklyText}
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      {QUEST_DEFINITIONS.filter((q) => q.type === qType).map((q) => {
                        const st = questStates[q.id];
                        const progress = Math.min(q.target, st?.progress ?? 0);
                        const ready = progress >= q.target && !st?.claimedLocal;
                        const claimed = Boolean(st?.claimedLocal);
                        return (
                          <div key={q.id} className={`p-4 rounded-2xl border transition-all ${subCardCls}`}>
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <div className="font-bold text-sm">{q.title}</div>
                                <div className={`text-xs font-semibold mt-0.5 tabular-nums ${mutedCls}`}>
                                  Progres: {progress.toLocaleString('id-ID')} / {q.target.toLocaleString('id-ID')} · Hadiah +{q.xpReward} XP
                                </div>
                              </div>
                              {claimed ? (
                                <span
                                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 ${darkMode ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-100 text-emerald-700'
                                    }`}
                                >
                                  Selesai ✓
                                </span>
                              ) : ready ? (
                                <button
                                  onClick={() => void handleClaimQuest(q.id, q.type, q.xpReward)}
                                  disabled={profile.clockTampered}
                                  className="tactile-press px-4 py-2 rounded-xl text-xs font-extrabold bg-amber-500 hover:bg-amber-600 text-slate-950 shrink-0 cursor-pointer disabled:opacity-50 shadow-xs"
                                >
                                  Klaim +{q.xpReward} XP
                                </button>
                              ) : (
                                <ChevronRight className={`w-4 h-4 shrink-0 ${mutedCls}`} />
                              )}
                            </div>
                            <div
                              className={`h-2 w-full rounded-full mt-3 overflow-hidden ${darkMode ? 'bg-slate-800' : 'bg-slate-200'
                                }`}
                            >
                              <div
                                className={`h-full rounded-full transition-all duration-500 ease-out ${claimed ? 'bg-emerald-500' : 'bg-indigo-600'
                                  }`}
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
            </div>
          </div>
        )}

        {/* ================= SCREEN 6: TOP 10 GLOBAL LEADERBOARD ================= */}
        {screen === 'leaderboard' && (
          <div key="screen-leaderboard" className="space-y-4 animate-screen-in">
            <div className={`rounded-3xl border p-5 sm:p-6 ${cardCls}`}>
              <div className="mb-4">
                <h2 className="text-xl font-extrabold flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-500" /> Top 10 Global
                </h2>
                <p className={`text-xs mt-0.5 ${mutedCls}`}>
                  Peringkat berdasarkan Rekor Skor Murni terverifikasi server (tanpa poin misi).
                </p>
              </div>

              <div className="space-y-2.5 mb-5">
                <div className="flex flex-wrap gap-1.5">
                  {LEADERBOARD_MODES.map((m) => (
                    <button
                      key={m.key}
                      onClick={() => setLbModeKey(m.key)}
                      className={`tactile-press px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${lbModeKey === m.key ? 'bg-indigo-600 text-white border-indigo-600' : pillInactive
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
                      className={`tactile-press px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${lbDifficulty === d
                        ? darkMode
                          ? 'bg-white text-slate-900 border-white'
                          : 'bg-slate-900 text-white border-slate-900'
                        : pillInactive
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
                <div className={`py-10 text-center text-sm animate-pulse ${mutedCls}`}>Memuat papan peringkat...</div>
              ) : lbEntries.length === 0 ? (
                <div className={`py-10 text-center text-sm ${mutedCls}`}>
                  Belum ada rekor di kategori ini. Jadilah peringkat #1 sekarang!
                </div>
              ) : (
                <div className={`divide-y ${divideListCls}`}>
                  {lbEntries.map((row) => {
                    const isMe = Boolean(profile?.userId && row.user_id === profile.userId);
                    return (
                      <div
                        key={`${row.user_id}_${row.global_rank}`}
                        className={`py-3 px-2.5 flex items-center justify-between gap-3 rounded-xl transition-colors ${isMe ? (darkMode ? 'bg-indigo-500/15' : 'bg-indigo-50') : ''
                          }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-7 h-7 rounded-xl font-extrabold text-xs flex items-center justify-center shrink-0 tabular-nums ${row.global_rank === 1
                              ? 'bg-amber-400 text-slate-950 shadow-xs'
                              : row.global_rank === 2
                                ? 'bg-slate-300 text-slate-900'
                                : row.global_rank === 3
                                  ? 'bg-amber-700 text-white'
                                  : pillInactive
                              }`}
                          >
                            #{row.global_rank}
                          </div>
                          <UserAvatar
                            src={row.avatar_url}
                            name={row.username}
                            sizeClass="w-8 h-8 rounded-xl"
                            textClass="text-xs"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-sm truncate flex items-center gap-1.5">
                              {row.username}
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${darkMode ? 'bg-indigo-500/20 text-indigo-300' : 'bg-indigo-100 text-indigo-700'
                                  }`}
                              >
                                Lv.{row.user_level}
                              </span>
                            </div>
                            <div className={`text-[11px] tabular-nums ${mutedCls}`}>
                              Akurasi {row.best_accuracy}% · {(row.avg_speed_ms / 1000).toFixed(2)}d/soal
                            </div>
                          </div>
                        </div>
                        <div className="font-extrabold text-base text-indigo-600 tabular-nums shrink-0">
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

        {/* ================= SCREEN 7: USER PROFILE, HISTORY & SETTINGS ================= */}
        {screen === 'profile' && profile && (
          <div key="screen-profile" className="space-y-4 animate-screen-in">
            <div className={`rounded-3xl border p-5 sm:p-6 ${cardCls}`}>
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <UserAvatar
                    src={profile.avatarUrl}
                    name={profile.username}
                    sizeClass="w-14 h-14 rounded-2xl"
                    textClass="text-2xl"
                  />
                  <div className="min-w-0">
                    <div className="font-extrabold text-lg truncate">{profile.username}</div>
                    <div className="text-xs font-bold text-indigo-500">
                      Lv.{levelInfo.level} · {levelInfo.rankTitle}
                    </div>
                    <p className={`text-xs mt-1 line-clamp-2 ${mutedCls}`}>{profile.bio}</p>
                  </div>
                </div>
                {!profile.userId && isOnline && (
                  <button
                    onClick={() => void loginWithGoogle()}
                    className="tactile-press px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    Login Google
                  </button>
                )}
              </div>

              <div className="mt-4">
                <div className="flex justify-between text-xs font-bold mb-1 tabular-nums">
                  <span>Quest XP: {profile.questXp.toLocaleString('id-ID')}</span>
                  <span className={mutedCls}>
                    {levelInfo.currentLevelXp} / {levelInfo.nextLevelXp} XP ke Lv.{levelInfo.level + 1}
                  </span>
                </div>
                <div className={`h-2.5 w-full rounded-full overflow-hidden ${darkMode ? 'bg-slate-800' : 'bg-slate-200'}`}>
                  <div
                    className="h-full bg-amber-500 rounded-full transition-all duration-500 ease-out"
                    style={{ width: `${Math.min(100, (levelInfo.currentLevelXp / levelInfo.nextLevelXp) * 100)}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-5">
                {[
                  { label: 'Total Skor', val: profile.totalPureScore.toLocaleString('id-ID') },
                  { label: 'Total Game', val: String(profile.gamesPlayed) },
                  { label: 'Akurasi', val: `${lifetimeAcc}%` },
                  {
                    label: 'Tercepat',
                    val: profile.fastestAnswerMs ? `${(profile.fastestAnswerMs / 1000).toFixed(2)}d` : '—',
                  },
                ].map((st) => (
                  <div key={st.label} className={`p-3 rounded-2xl border text-center ${subCardCls}`}>
                    <div className="text-base font-extrabold tabular-nums">{st.val}</div>
                    <div className={`text-[11px] ${mutedCls}`}>{st.label}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'history', label: 'Riwayat (30 Game)', icon: History },
                  { id: 'settings', label: 'Pengaturan & Privasi', icon: Settings },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setProfileTab(tab.id)}
                    className={`tactile-press py-2.5 px-3 rounded-2xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${profileTab === tab.id ? 'bg-indigo-600 text-white border-indigo-600' : pillInactive
                      }`}
                  >
                    <Icon className="w-4 h-4" /> {tab.label}
                  </button>
                );
              })}
            </div>

            {profileTab === 'history' && (
              <div key="tab-history" className={`rounded-3xl border p-5 animate-screen-in ${cardCls}`}>
                <h3 className="font-extrabold text-sm mb-3">30 Permainan Terakhir (Memori Lokal)</h3>
                {recentSessions.length === 0 ? (
                  <div className={`text-sm py-8 text-center ${mutedCls}`}>Belum ada riwayat permainan.</div>
                ) : (
                  <div className={`divide-y ${divideListCls}`}>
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
                          <div className="font-extrabold text-indigo-500">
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

            {profileTab === 'settings' && (
              <div key="tab-settings" className={`rounded-3xl border p-5 space-y-5 animate-screen-in ${cardCls}`}>
                <div className="space-y-3">
                  <h3 className="font-extrabold text-sm">Edit Nama & Bio (Otomatis Terfilter)</h3>
                  <div>
                    <label className={`block text-xs font-semibold mb-1 ${mutedCls}`}>
                      Nama Tampilan (3–20 karakter)
                    </label>
                    <input
                      type="text"
                      maxLength={20}
                      value={editUsername}
                      onChange={(e) => setEditUsername(e.target.value)}
                      className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold ${cardCls}`}
                    />
                  </div>
                  <div>
                    <label className={`block text-xs font-semibold mb-1 ${mutedCls}`}>
                      Bio Singkat (maks. 100 karakter)
                    </label>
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
                    className="tactile-press px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Simpan Perubahan
                  </button>
                </div>

                <div className={`pt-4 border-t space-y-2.5 ${dividerCls}`}>
                  <h3 className="font-extrabold text-sm">Akun & Privasi Data</h3>
                  <div className="flex flex-wrap gap-2">
                    {profile.userId && (
                      <button
                        onClick={() => void handleLogout()}
                        className={`tactile-press px-4 py-2.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${pillInactive}`}
                      >
                        <LogOut className="w-4 h-4" /> Keluar (Bersihkan Lokal)
                      </button>
                    )}

                    <button
                      onClick={() => void handleResetLocal()}
                      className={`tactile-press px-4 py-2.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${darkMode
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                        : 'border-amber-300 bg-amber-50 text-amber-700'
                        }`}
                    >
                      <RotateCcw className="w-4 h-4" /> Reset Data Lokal
                    </button>

                    {profile.userId && (
                      <button
                        onClick={() => void handleDeleteAccount()}
                        className={`tactile-press px-4 py-2.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${darkMode
                          ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                          : 'border-rose-300 bg-rose-50 text-rose-700'
                          }`}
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