import { useState, useEffect, useRef, useCallback, useMemo, type PointerEvent, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { Share } from '@capacitor/share';
import {
  Zap,
  Play,
  Trophy,
  User,
  Volume2,
  VolumeX,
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
  History,
  Settings,
  Sparkles,
  BookOpen,
  Swords,
  Copy,
  Share2,
  Bell,
  X,
  Image as ImageIcon,
  Download,
  Lightbulb,
} from 'lucide-react';
import {
  createMathQuestion,
  createSeededQuestionSet,
  checkAutoSubmit,
  handleSkipAsWrong,
  summarizeGameSession,
  calculateUserLevel,
  normalizeUserInput,
  SKIP_COOLDOWN_MS,
  type Difficulty,
  type BasicOperation,
  type Operation,
  type ConcreteOperation,
  type GameMode,
  type MathQuestion,
  type QuestionLog,
  type SessionSummary,
} from './engine/mathrushEngine';
import {
  buildChallengeShareUrl,
  createSeededRng,
  decodeChallengeCode,
  type FriendChallengePayload,
} from './engine/seededRng';
import { soundFX } from './engine/mathrushAudio';
import { validateProfileInput } from './engine/profanityFilter';
import {
  localDb,
  getOrInitLocalProfile,
  saveLocalSessionRolling30,
  clearAllLocalData,
  QUEST_DEFINITIONS,
  getWibDateKey,
  getWibDailyKey,
  getWibWeeklyKey,
  getWibCountdowns,
  type LocalProfile,
  type LocalSessionRecord,
  type LocalQuestState,
  type LocalDailyAttempt,
  type LocalMistakeRecord,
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
import {
  getDuelPlayerId,
  formatDuelError,
  extractDuelRoomCode,
  seedToNumeric,
  createDuelRoom,
  getDuelRoom,
  submitDuelResult,
  listMyDuelRooms,
  type DuelRoom,
  type DuelRoomMode,
} from './services/duelService';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import { MATH_TRICKS, type MathTrick } from './data/trickLibrary';
import { generateCoachReport } from './engine/aiCoach';
import { UserAvatar } from './components/UserAvatar';
import { WelcomeGate } from './components/WelcomeGate';
import { LearnView } from './components/LearnView';
import { ChallengesView } from './components/ChallengesView';
import { DownloadApkCard } from './components/DownloadApkCard';
import { PreferencesCard } from './components/PreferencesCard';
import { AudioHapticCard } from './components/AudioHapticCard';
import { NotificationsCard } from './components/NotificationsCard';
import { ProfileFooter } from './components/ProfileFooter';
import { DailyChallengeCard } from './components/DailyChallengeCard';
import { StatsVisualCard } from './components/StatsVisualCard';
import { OnboardingTour, type OnboardingTourStep } from './components/OnboardingTour';
import { QuickSetupModal } from './components/QuickSetupModal';
import {
  completeOnboarding,
  resolveOnboardingStatus,
  setOnboardingCompletedLocally,
} from './services/onboardingService';
import { useAppPreferences } from './i18n/AppPreferencesContext';
import { hapticNav, hapticCountdown, hapticSuccess } from './services/hapticService';
import {
  DAILY_CHALLENGE_COUNT,
  computeDailyPattern,
  generateDailyChallengeQuestions,
  getDailyEditionNumber,
  loadTodayDailyChallengeState,
  patternToEmojiRows,
  saveAndSyncDailyAttempt,
  shareDailyAttemptText,
} from './services/dailyChallengeService';
import {
  buildMistakeReviewQuestions,
  markMistakeSolved,
  recordMistakesFromLogs,
} from './services/mistakeService';
import { shareScoreCard } from './services/scoreCardService';
import {
  checkAndroidApkUpdate,
  dismissApkUpdateVersion,
  type ApkUpdateInfo,
} from './services/updateCheckerService';
import {
  dismissInAppReminderToday,
  dismissSoftAskPermanently,
  enableNotificationsWithPermission,
  loadNotificationSettings,
  recordUserActivity,
  registerAndroidNotificationActionListener,
  rescheduleAndroidNotifications,
  shouldShowInAppReminderBanner,
  shouldShowNotifSoftAsk,
  showAndroidDuelNotification,
  triggerLiveDuelPushNotification,
  type NotificationDeepLinkTarget,
  type NotificationSettings,
} from './services/notificationService';

type ScreenView =
  | 'home'
  | 'countdown'
  | 'playing'
  | 'result'
  | 'learn'
  | 'challenges'
  | 'leaderboard'
  | 'profile';

interface ActiveDuelConfig {
  role: 'creator' | 'challenger';
  seed: number;
  duelMode: DuelRoomMode;
  difficulty: Difficulty;
  targetValue: number;
  ops: Operation[];
  liveRoom?: DuelRoom;
  opponent?: FriendChallengePayload;
}

const DIFFICULTY_META: Record<
  Difficulty,
  {
    badgeLight: string;
    badgeDark: string;
    borderActive: string;
    bgActiveLight: string;
    bgActiveDark: string;
  }
> = {
  easy: {
    badgeLight: 'bg-emerald-100 text-emerald-700',
    badgeDark: 'bg-emerald-500/20 text-emerald-300',
    borderActive: 'border-emerald-500',
    bgActiveLight: 'bg-emerald-50/70',
    bgActiveDark: 'bg-emerald-500/10',
  },
  medium: {
    badgeLight: 'bg-blue-100 text-blue-700',
    badgeDark: 'bg-blue-500/20 text-blue-300',
    borderActive: 'border-blue-500',
    bgActiveLight: 'bg-blue-50/70',
    bgActiveDark: 'bg-blue-500/10',
  },
  hard: {
    badgeLight: 'bg-violet-100 text-violet-700',
    badgeDark: 'bg-violet-500/20 text-violet-300',
    borderActive: 'border-violet-500',
    bgActiveLight: 'bg-violet-50/70',
    bgActiveDark: 'bg-violet-500/10',
  },
  insane: {
    badgeLight: 'bg-rose-100 text-rose-700',
    badgeDark: 'bg-rose-500/20 text-rose-300',
    borderActive: 'border-rose-500',
    bgActiveLight: 'bg-rose-50/70',
    bgActiveDark: 'bg-rose-500/10',
  },
};

const BASIC_OPS: { id: Operation; symbol: string }[] = [
  { id: 'mixed', symbol: '★' },
  { id: 'add', symbol: '+' },
  { id: 'sub', symbol: '−' },
  { id: 'mul', symbol: '×' },
  { id: 'div', symbol: '÷' },
];

const INSANE_OPS: { id: Operation; symbol: string }[] = [
  { id: 'pow', symbol: 'xʸ' },
  { id: 'sqrt', symbol: '√' },
  { id: 'pct', symbol: '%' },
  { id: 'mod', symbol: 'mod' },
  { id: 'div_dec', symbol: ',00' },
];

const LEADERBOARD_MODE_KEYS = [
  'timed_15s',
  'timed_30s',
  'timed_60s',
  'timed_120s',
  'sprint_10q',
  'sprint_25q',
  'sprint_50q',
] as const;

const PENDING_CHALLENGE_KEY = 'mr_pending_challenge';
const PENDING_LIVE_ROOM_KEY = 'mr_pending_live_room';
const HANDLED_LAUNCH_URL_KEY = 'mr_handled_launch_url';
const TRICK_DRILL_COUNT = 5;

function parseDeepLinkSearchParams(params: URLSearchParams): NotificationDeepLinkTarget | null {
  const c = params.get('c');
  if (c) {
    return { tab: 'challenges', duelCode: c };
  }
  const rawTab = params.get('tab');
  if (!rawTab) return null;
  const trick = params.get('trick') || undefined;
  if (rawTab === 'learn') return { tab: 'learn', trickId: trick };
  if (rawTab === 'duel' || rawTab === 'challenges') return { tab: 'challenges' };
  if (rawTab === 'profile') return { tab: 'profile' };
  if (rawTab === 'top10' || rawTab === 'leaderboard') return { tab: 'leaderboard' };
  if (rawTab === 'home') return { tab: 'home' };
  return null;
}

export default function App() {
  const { language, darkMode, t, formatText, translateError } = useAppPreferences();
  const langRef = useRef(language);
  langRef.current = language;
  const tRef = useRef(t);
  tRef.current = t;
  const formatTextRef = useRef(formatText);
  formatTextRef.current = formatText;

  // === ONBOARDING & SYSTEM STATE ===
  const [isInitReady, setIsInitReady] = useState<boolean>(false);
  const [hasOnboarded, setHasOnboarded] = useState<boolean>(
    () => localStorage.getItem('mr_onboarded') === '1'
  );
  const [screen, setScreen] = useState<ScreenView>('home');
  const [muted, setMuted] = useState<boolean>(() => localStorage.getItem('mr_muted') === '1');
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const [showQuickSetup, setShowQuickSetup] = useState<boolean>(false);
  const [isTourOpen, setIsTourOpen] = useState<boolean>(false);
  const onboardingCheckedKeyRef = useRef<string | null>(null);
  const tourLaunchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // === USER, QUESTS & HISTORY STATE ===
  const [profile, setProfile] = useState<LocalProfile | null>(null);
  const [questStates, setQuestStates] = useState<Record<string, LocalQuestState>>({});
  const [recentSessions, setRecentSessions] = useState<LocalSessionRecord[]>([]);
  const [wibCountdowns, setWibCountdowns] = useState(() => getWibCountdowns());

  // === SPECIAL MODES: TRICK DRILL & FRIEND CHALLENGE / LIVE DUEL ===
  const [pendingChallenge, setPendingChallenge] = useState<FriendChallengePayload | null>(null);
  const [pendingLiveRoom, setPendingLiveRoom] = useState<DuelRoom | null>(null);
  const [liveResultRoom, setLiveResultRoom] = useState<DuelRoom | null>(null);
  const [liveResultSubmitError, setLiveResultSubmitError] = useState<string | null>(null);
  const [isCreatingDuelRoom, setIsCreatingDuelRoom] = useState<boolean>(false);
  const [duelRoomHistory, setDuelRoomHistory] = useState<DuelRoom[]>([]);
  const [duelHistoryLoading, setDuelHistoryLoading] = useState<boolean>(false);
  const [activeTrick, setActiveTrick] = useState<MathTrick | null>(null);
  const [activeDuel, setActiveDuel] = useState<ActiveDuelConfig | null>(null);
  const [generatedShareUrl, setGeneratedShareUrl] = useState<string | null>(null);

  // === LOBBY CONFIGURATION ===
  const [gameMode, setGameMode] = useState<GameMode>('ranked_timed');
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [selectedOps, setSelectedOps] = useState<Operation[]>(['mixed']);
  const [zenOps, setZenOps] = useState<BasicOperation[]>(['add', 'sub', 'mul', 'div']);
  const [zenWeakOverrideOp, setZenWeakOverrideOp] = useState<ConcreteOperation | null>(null);
  const [timedPresetSec, setTimedPresetSec] = useState<number>(60);
  const [sprintTargetQ, setSprintTargetQ] = useState<number>(25);
  const [zenCustomSec, setZenCustomSec] = useState<number>(60);
  const [zenInputText, setZenInputText] = useState<string>('60');
  const [zenUnlimited, setZenUnlimited] = useState<boolean>(false);

  // === DAILY CHALLENGE, MISTAKES & APK UPDATE STATE ===
  const [dailyAttempts, setDailyAttempts] = useState<LocalDailyAttempt[]>([]);
  const [todayDailyAttempt, setTodayDailyAttempt] = useState<LocalDailyAttempt | null>(null);
  const [dailyStreak, setDailyStreak] = useState<number>(0);
  const [dailyTotalPlayers, setDailyTotalPlayers] = useState<number | null>(null);
  const [lastDailyAttemptResult, setLastDailyAttemptResult] = useState<LocalDailyAttempt | null>(null);
  const [mistakes, setMistakes] = useState<LocalMistakeRecord[]>([]);
  const [sharingResultCard, setSharingResultCard] = useState<boolean>(false);
  const [apkUpdateInfo, setApkUpdateInfo] = useState<ApkUpdateInfo | null>(null);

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

  // === NOTIFICATIONS & DEEP-LINK STATE ===
  const [notifSettings, setNotifSettings] = useState<NotificationSettings>(() =>
    loadNotificationSettings()
  );
  const [deepLinkTrickId, setDeepLinkTrickId] = useState<string | null>(null);
  const [softAskDismissedNow, setSoftAskDismissedNow] = useState<boolean>(false);
  const [softAskBusy, setSoftAskBusy] = useState<boolean>(false);
  const [inAppReminderVisible, setInAppReminderVisible] = useState<boolean>(() =>
    shouldShowInAppReminderBanner(loadNotificationSettings())
  );

  // === REFS ANTI STALE-CLOSURE ===
  const inputRef = useRef<HTMLInputElement>(null);
  const screenRef = useRef<ScreenView>(screen);
  screenRef.current = screen;
  const pendingLiveRoomRef = useRef<DuelRoom | null>(pendingLiveRoom);
  pendingLiveRoomRef.current = pendingLiveRoom;
  const notifiedDuelKeysRef = useRef<Set<string>>(new Set());
  const logsRef = useRef<QuestionLog[]>([]);
  const streakRef = useRef<number>(0);
  const floatIdRef = useRef<number>(0);
  const isFinishingRef = useRef<boolean>(false);
  const lastTickSecRef = useRef<number>(-1);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  // Ref untuk konfigurasi sesi yang sedang aktif (mengatasi async state pada countdown)
  const sessionRunRef = useRef<{
    mode: GameMode;
    difficulty: Difficulty;
    ops: Operation[];
    trick: MathTrick | null;
    duel: ActiveDuelConfig | null;
    seededQueue: MathQuestion[];
    seededRng: (() => number) | null;
    targetCount: number;
    durationMs: number;
  }>({
    mode: 'ranked_timed',
    difficulty: 'easy',
    ops: ['mixed'],
    trick: null,
    duel: null,
    seededQueue: [],
    seededRng: null,
    targetCount: 0,
    durationMs: 0,
  });

  const clearActiveSessionTimers = useCallback(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (cooldownTimerRef.current) {
      clearTimeout(cooldownTimerRef.current);
      cooldownTimerRef.current = null;
    }
    if (flashTimerRef.current) {
      clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
    for (const id of countdownTimersRef.current) clearTimeout(id);
    countdownTimersRef.current = [];
  }, []);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(msg);
    toastTimerRef.current = setTimeout(() => {
      toastTimerRef.current = null;
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const refreshDuelHistory = useCallback(async () => {
    if (!isSupabaseConfigured || !navigator.onLine) return;
    setDuelHistoryLoading(true);
    try {
      const prof = await getOrInitLocalProfile();
      const playerId = getDuelPlayerId(prof.userId);
      const rows = await listMyDuelRooms(playerId, 10);
      setDuelRoomHistory(rows);
    } finally {
      setDuelHistoryLoading(false);
    }
  }, []);

  const applyLegacyChallengeCode = useCallback(
    (rawCode: string): boolean => {
      const decoded = decodeChallengeCode(rawCode);
      if (!decoded) return false;
      clearActiveSessionTimers();
      sessionStorage.removeItem(PENDING_LIVE_ROOM_KEY);
      setPendingLiveRoom(null);
      sessionStorage.setItem(PENDING_CHALLENGE_KEY, rawCode);
      setPendingChallenge(decoded);
      if (localStorage.getItem('mr_onboarded') === '1') {
        setScreen('challenges');
      }
      return true;
    },
    [clearActiveSessionTimers]
  );

  const openChallengeInput = useCallback(
    async (
      rawInput: string,
      options?: { silentError?: boolean }
    ): Promise<{ ok: boolean; errorMsg?: string }> => {
      const roomCode = extractDuelRoomCode(rawInput);
      if (roomCode) {
        sessionStorage.removeItem(PENDING_CHALLENGE_KEY);
        setPendingChallenge(null);

        if (!isSupabaseConfigured || !navigator.onLine) {
          sessionStorage.setItem(PENDING_LIVE_ROOM_KEY, roomCode);
          const offlineMsg = tRef.current.toasts.openDuelNeedInternet;
          if (!options?.silentError) {
            showToast(offlineMsg);
          }
          return { ok: false, errorMsg: offlineMsg };
        }

        try {
          const room = await getDuelRoom(roomCode);
          if (!room) {
            sessionStorage.removeItem(PENDING_LIVE_ROOM_KEY);
            const notFoundMsg = formatTextRef.current(tRef.current.toasts.roomNotFound, {
              code: roomCode,
            });
            if (!options?.silentError) {
              showToast(notFoundMsg);
            }
            return { ok: false, errorMsg: notFoundMsg };
          }

          clearActiveSessionTimers();
          sessionStorage.setItem(PENDING_LIVE_ROOM_KEY, room.code);
          setPendingLiveRoom(room);
          if (localStorage.getItem('mr_onboarded') === '1') {
            setScreen('challenges');
          }
          return { ok: true };
        } catch (err) {
          const errMsg = formatDuelError(
            err,
            tRef.current.toasts.loadDuelFailed,
            langRef.current
          );
          if (!options?.silentError) {
            showToast(errMsg);
          }
          return { ok: false, errorMsg: errMsg };
        }
      }

      const legacyOk = applyLegacyChallengeCode(rawInput);
      if (!legacyOk) {
        const invalidMsg = tRef.current.toasts.invalidChallengeLink;
        if (!options?.silentError) {
          showToast(invalidMsg);
        }
        return { ok: false, errorMsg: invalidMsg };
      }
      return { ok: true };
    },
    [applyLegacyChallengeCode, clearActiveSessionTimers, showToast]
  );

  const applyNotificationDeepLink = useCallback(
    (target: NotificationDeepLinkTarget) => {
      clearActiveSessionTimers();
      if (target.duelCode) {
        void openChallengeInput(target.duelCode);
        return;
      }
      if (target.tab === 'learn') {
        if (target.trickId) setDeepLinkTrickId(target.trickId);
        setScreen('learn');
        return;
      }
      if (target.tab === 'challenges') {
        setScreen('challenges');
        return;
      }
      if (target.tab === 'leaderboard') {
        setScreen('leaderboard');
        return;
      }
      if (target.tab === 'profile') {
        setScreen('profile');
        return;
      }
      setScreen('home');
    },
    [clearActiveSessionTimers, openChallengeInput]
  );

  // === BACA LINK TANTANGAN TEMAN (?c=...) & DEEP-LINK NOTIFIKASI (?tab=...) ===
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlCode = params.get('c');

    if (urlCode) {
      void openChallengeInput(urlCode);
      window.history.replaceState({}, '', window.location.pathname);
      return;
    }

    const deepTarget = parseDeepLinkSearchParams(params);
    if (deepTarget) {
      applyNotificationDeepLink(deepTarget);
      window.history.replaceState({}, '', window.location.pathname);
      return;
    }

    const storedLiveCode = sessionStorage.getItem(PENDING_LIVE_ROOM_KEY);
    if (storedLiveCode) {
      void openChallengeInput(storedLiveCode, { silentError: true });
      return;
    }

    const storedCode = sessionStorage.getItem(PENDING_CHALLENGE_KEY);
    if (storedCode && !applyLegacyChallengeCode(storedCode)) {
      sessionStorage.removeItem(PENDING_CHALLENGE_KEY);
    }
  }, [applyLegacyChallengeCode, applyNotificationDeepLink, openChallengeInput]);

  // === DENGARKAN EVENT UPDATE NOTIFIKASI & PESAN SERVICE WORKER ===
  useEffect(() => {
    const onNotifUpdated = () => {
      const fresh = loadNotificationSettings();
      setNotifSettings(fresh);
      setInAppReminderVisible(shouldShowInAppReminderBanner(fresh));
    };
    window.addEventListener('mathrush:notifications-updated', onNotifUpdated);
    return () => window.removeEventListener('mathrush:notifications-updated', onNotifUpdated);
  }, []);

  useEffect(() => {
    if (
      Capacitor.isNativePlatform() ||
      typeof navigator === 'undefined' ||
      !('serviceWorker' in navigator)
    ) {
      return;
    }
    const onSwMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; url?: string } | null;
      if (data?.type !== 'MATHRUSH_DEEP_LINK' || !data.url) return;
      try {
        const parsed = new URL(data.url, window.location.origin);
        const deepTarget = parseDeepLinkSearchParams(parsed.searchParams);
        if (deepTarget) applyNotificationDeepLink(deepTarget);
      } catch {
        // Ignore invalid deep-link payload from SW
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, [applyNotificationDeepLink]);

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

    if (p.userId) {
      localStorage.setItem('mr_onboarded', '1');
      setHasOnboarded(true);
    }

    const dailyKey = getWibDailyKey();
    const weeklyKey = getWibWeeklyKey();
    const allQuests = await localDb.quests.where('periodKey').anyOf([dailyKey, weeklyKey]).toArray();
    const qMap: Record<string, LocalQuestState> = {};
    for (const q of allQuests) qMap[q.questId] = q;
    setQuestStates(qMap);

    const history = await localDb.sessions.orderBy('playedAt').reverse().toArray();
    setRecentSessions(history);

    const allDaily = await localDb.dailyAttempts.orderBy('createdAt').reverse().toArray();
    setDailyAttempts(allDaily);

    const savedMistakes = await localDb.mistakes.orderBy('createdAt').reverse().toArray();
    setMistakes(savedMistakes);

    const dailySummary = await loadTodayDailyChallengeState();
    setTodayDailyAttempt(dailySummary.attempt);
    setDailyStreak(dailySummary.streak);
    setDailyTotalPlayers(dailySummary.totalPlayers);
  }, []);

  // === INITIALIZE & SYNC LISTENERS ===
  useEffect(() => {
    soundFX.isMuted = muted;
    localStorage.setItem('mr_muted', muted ? '1' : '0');
  }, [muted]);

  useEffect(() => {
    const runInit = async () => {
      try {
        await refreshLocalData();
        if (navigator.onLine) {
          setIsSyncing(true);
          try {
            const synced = await syncWithSupabase();
            if (synced.userId) {
              localStorage.setItem('mr_onboarded', '1');
              setHasOnboarded(true);
            }
            await refreshLocalData();
          } finally {
            setIsSyncing(false);
          }
        }
      } finally {
        setIsInitReady(true);
      }
    };
    void runInit();

    const handleOnline = async () => {
      setIsOnline(true);
      setIsSyncing(true);
      try {
        await syncWithSupabase();
        await refreshLocalData();
        const storedRoomCode = sessionStorage.getItem(PENDING_LIVE_ROOM_KEY);
        if (storedRoomCode) {
          void openChallengeInput(storedRoomCode, { silentError: true });
        }
        showToast(tRef.current.toasts.backOnlineSynced);
      } finally {
        setIsSyncing(false);
      }
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const authSub = supabase?.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        setTimeout(() => {
          void (async () => {
            setIsSyncing(true);
            try {
              const synced = await syncWithSupabase();
              if (synced.userId) {
                localStorage.setItem('mr_onboarded', '1');
                setHasOnboarded(true);
              }
              await refreshLocalData();
              if (event === 'SIGNED_IN') {
                showToast(tRef.current.toasts.googleLoginSuccess);
                const pendingCode = sessionStorage.getItem(PENDING_LIVE_ROOM_KEY);
                if (pendingCode) {
                  void openChallengeInput(pendingCode, { silentError: true });
                  setScreen('challenges');
                } else if (sessionStorage.getItem(PENDING_CHALLENGE_KEY)) {
                  setScreen('challenges');
                }
              }
            } finally {
              setIsSyncing(false);
            }
          })();
        }, 0);
      }
    });

    const countdownClock = setInterval(() => setWibCountdowns(getWibCountdowns()), 30000);

    if (Capacitor.isNativePlatform()) {
      void checkAndroidApkUpdate().then((info) => {
        if (info?.hasUpdate) setApkUpdateInfo(info);
      });
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      authSub?.data.subscription.unsubscribe();
      clearInterval(countdownClock);
      if (tourLaunchTimerRef.current) {
        clearTimeout(tourLaunchTimerRef.current);
        tourLaunchTimerRef.current = null;
      }
    };
  }, [openChallengeInput, refreshLocalData, showToast]);

  // === ONBOARDING QUICK SETUP & SPOTLIGHT TOUR (OFFLINE-FIRST + SYNC CLOUD) ===
  useEffect(() => {
    if (!isInitReady || !hasOnboarded || isSyncing || !profile) return;
    if (screen !== 'home' || pendingChallenge || pendingLiveRoom) return;

    const checkKey = profile.userId ? `user:${profile.userId}` : 'guest';
    if (onboardingCheckedKeyRef.current === checkKey) return;

    let cancelled = false;
    const hasLocalHistory =
      (profile.gamesPlayed ?? 0) > 0 ||
      recentSessions.length > 0 ||
      dailyAttempts.length > 0;

    void resolveOnboardingStatus({
      userId: profile.userId ?? null,
      hasLocalHistory,
    }).then((completed) => {
      if (cancelled) return;
      onboardingCheckedKeyRef.current = checkKey;
      if (!completed) {
        setShowQuickSetup(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    isInitReady,
    hasOnboarded,
    isSyncing,
    profile,
    screen,
    pendingChallenge,
    pendingLiveRoom,
    recentSessions.length,
    dailyAttempts.length,
  ]);

  const handleContinueFromQuickSetup = useCallback(() => {
    setShowQuickSetup(false);
    setIsTourOpen(true);
  }, []);

  const handleSkipQuickSetup = useCallback(() => {
    setShowQuickSetup(false);
    setIsTourOpen(true);
  }, []);

  const handleFinishTour = useCallback(() => {
    setIsTourOpen(false);
    void completeOnboarding(profile?.userId);
  }, [profile?.userId]);

  const handleSkipTour = useCallback(() => {
    setIsTourOpen(false);
    void completeOnboarding(profile?.userId);
    showToast(tRef.current.onboarding.tourSkippedToast);
  }, [profile?.userId, showToast]);

  const handleReplayTour = useCallback(() => {
    if (tourLaunchTimerRef.current) {
      clearTimeout(tourLaunchTimerRef.current);
    }
    setShowQuickSetup(false);
    setScreen('home');
    tourLaunchTimerRef.current = setTimeout(() => {
      tourLaunchTimerRef.current = null;
      setIsTourOpen(true);
    }, 150);
  }, []);

  const tourSteps = useMemo<OnboardingTourStep[]>(() => {
    const steps: OnboardingTourStep[] = [
      {
        id: 'mode',
        target: 'tour-mode',
        title: t.onboarding.steps.modeTitle,
        description: t.onboarding.steps.modeDesc,
        interactive: true,
      },
      {
        id: 'difficulty',
        target: 'tour-difficulty',
        title: t.onboarding.steps.settingsTitle,
        description: t.onboarding.steps.settingsDesc,
        interactive: true,
      },
    ];

    if (gameMode !== 'zen_practice') {
      steps.push({
        id: 'operations',
        target: 'tour-operations',
        title: t.onboarding.steps.opsTitle,
        description: t.onboarding.steps.opsDesc,
        interactive: true,
      });
    }

    steps.push(
      {
        id: 'daily',
        target: 'tour-daily',
        title: t.onboarding.steps.dailyTitle,
        description: t.onboarding.steps.dailyDesc,
      },
      {
        id: 'learn-duels',
        target: 'nav-learn',
        title: t.onboarding.steps.learnDuelsTitle,
        description: t.onboarding.steps.learnDuelsDesc,
      },
      {
        id: 'profile',
        target: 'nav-profile',
        title: t.onboarding.steps.profileTitle,
        description: t.onboarding.steps.profileDesc,
      }
    );

    return steps;
  }, [gameMode, t]);

  // Tangani tombol Back Android agar tidak langsung keluar paksa
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listenerPromise = CapacitorApp.addListener('backButton', () => {
      if (isTourOpen) {
        handleSkipTour();
        return;
      }
      if (showQuickSetup) {
        handleSkipQuickSetup();
        return;
      }
      if (screen === 'countdown') {
        clearActiveSessionTimers();
        setScreen('home');
        showToast(tRef.current.play.backCountdownToast);
        return;
      }
      if (screen === 'playing') {
        showToast(tRef.current.play.backPlayingToast);
        return;
      }
      if (screen !== 'home') {
        setScreen('home');
        return;
      }
      void CapacitorApp.exitApp();
    });
    return () => {
      void listenerPromise.then((handle) => handle.remove());
    };
  }, [clearActiveSessionTimers, screen, showToast]);

  // Tangkap Android App Link (misal https://mathrush.nekos.my.id/?c=... atau ?tab=...)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const handleIncomingUrl = (rawUrl?: string) => {
      if (!rawUrl) return;
      try {
        const parsed = new URL(rawUrl);
        const deepTarget = parseDeepLinkSearchParams(parsed.searchParams);
        if (!deepTarget) return;
        applyNotificationDeepLink(deepTarget);
      } catch {
        // Abaikan jika format URL tidak valid
      }
    };

    // 1. Jika APK baru dibuka dari kondisi tertutup total (cold start)
    void CapacitorApp.getLaunchUrl().then((res) => {
      if (!res?.url) return;
      if (sessionStorage.getItem(HANDLED_LAUNCH_URL_KEY) === res.url) return;
      sessionStorage.setItem(HANDLED_LAUNCH_URL_KEY, res.url);
      handleIncomingUrl(res.url);
    });

    // 2. Jika APK sudah terbuka di latar belakang (warm start)
    const listenerPromise = CapacitorApp.addListener('appUrlOpen', (event) => {
      handleIncomingUrl(event.url);
    });

    return () => {
      void listenerPromise.then((handle) => handle.remove());
    };
  }, [applyNotificationDeepLink]);

  // Tangkap tap notifikasi lokal Android (LocalNotifications)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cleanup: (() => void) | null = null;
    let cancelled = false;
    void registerAndroidNotificationActionListener((target) => {
      applyNotificationDeepLink(target);
    }).then((unsub) => {
      if (cancelled) {
        unsub?.();
      } else {
        cleanup = unsub;
      }
    });
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [applyNotificationDeepLink]);

  const recommendedTrick = useMemo(() => {
    const report = generateCoachReport(recentSessions, language);
    return report.recommendedTricks[0] ?? MATH_TRICKS[0];
  }, [recentSessions, language]);

  // Catat aktivitas belajar trik + jadwalkan ulang notifikasi pintar Android
  useEffect(() => {
    if (!isInitReady) return;
    if (screen === 'learn') {
      void recordUserActivity('learned', recommendedTrick.id);
    }
  }, [isInitReady, screen, recommendedTrick.id]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !isInitReady || !hasOnboarded) return;
    void rescheduleAndroidNotifications(notifSettings, language, {
      gamesPlayed: Math.max(profile?.gamesPlayed ?? 0, recentSessions.length),
      questXp: profile?.questXp ?? 0,
      recommendedTrickId: recommendedTrick.id,
      recommendedTrickTitle: recommendedTrick.title[language],
    });
  }, [
    isInitReady,
    hasOnboarded,
    notifSettings,
    language,
    profile?.gamesPlayed,
    profile?.questXp,
    recentSessions.length,
    recommendedTrick,
  ]);

  // Notifikasi Realtime Live Duel di Android saat pemain tidak sedang di layar room terkait
  useEffect(() => {
    if (
      !Capacitor.isNativePlatform() ||
      !isSupabaseConfigured ||
      !supabase ||
      !isOnline ||
      !profile ||
      !notifSettings.enabled ||
      !notifSettings.duel
    ) {
      return;
    }

    const myId = getDuelPlayerId(profile.userId);
    const channel = supabase
      .channel(`android-duel-watch-${myId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'duel_rooms' },
        (payload) => {
          const updated = payload.new as DuelRoom | undefined;
          if (!updated?.code) return;
          const involved = updated.creator_id === myId || updated.opponent_id === myId;
          if (!involved) return;
          if (screenRef.current === 'challenges' && pendingLiveRoomRef.current?.code === updated.code) {
            return;
          }

          const stateKey = `${updated.code}:${updated.creator_status}:${updated.opponent_status}`;
          if (notifiedDuelKeysRef.current.has(stateKey)) return;

          const dict = tRef.current;
          const fmt = formatTextRef.current;

          if (updated.creator_id !== myId && updated.creator_status === 'finished') {
            notifiedDuelKeysRef.current.add(stateKey);
            void showAndroidDuelNotification(
              updated.code,
              fmt(dict.notifications.payloads.duelFinishedTitle, { code: updated.code }),
              fmt(dict.notifications.payloads.duelFinishedBody, {
                name: updated.creator_name || dict.duelRoom.creatorLabel,
                score: (updated.creator_score ?? 0).toLocaleString(dict.locale),
              }),
              langRef.current
            );
          } else if (
            updated.opponent_id &&
            updated.opponent_id !== myId &&
            updated.opponent_status === 'finished'
          ) {
            notifiedDuelKeysRef.current.add(stateKey);
            void showAndroidDuelNotification(
              updated.code,
              fmt(dict.notifications.payloads.duelFinishedTitle, { code: updated.code }),
              fmt(dict.notifications.payloads.duelFinishedBody, {
                name: updated.opponent_name || dict.duelRoom.opponentLabel,
                score: (updated.opponent_score ?? 0).toLocaleString(dict.locale),
              }),
              langRef.current
            );
          } else if (
            updated.opponent_id &&
            updated.opponent_id !== myId &&
            updated.opponent_status === 'playing' &&
            updated.creator_id === myId
          ) {
            notifiedDuelKeysRef.current.add(stateKey);
            void showAndroidDuelNotification(
              updated.code,
              fmt(dict.notifications.payloads.duelTurnTitle, { code: updated.code }),
              fmt(dict.notifications.payloads.duelTurnBody, {
                name: updated.opponent_name || dict.duelRoom.opponentLabel,
              }),
              langRef.current
            );
          }
        }
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [isOnline, notifSettings.duel, notifSettings.enabled, profile]);

  // === REALTIME LIVE DUEL ROOM (LOBBY + HASIL LIVE + RIWAYAT) ===
  useEffect(() => {
    if (screen === 'challenges' && isOnline) {
      void refreshDuelHistory();
    }
  }, [screen, isOnline, refreshDuelHistory]);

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
  const getRunModeKey = useCallback(
    (mode: GameMode, trick: MathTrick | null, duel: ActiveDuelConfig | null): string => {
      if (mode === 'daily_challenge') return `daily_${getWibDateKey()}`;
      if (mode === 'mistake_review') return 'mistake_review';
      if (mode === 'trick_drill') return `trick_${trick?.id ?? 'drill'}`;
      if (mode === 'friend_challenge') {
        return duel?.duelMode === 'time'
          ? `duel_${duel.targetValue}s`
          : `duel_${duel?.targetValue ?? 10}q`;
      }
      if (mode === 'ranked_timed') return `timed_${timedPresetSec}s`;
      if (mode === 'ranked_sprint') return `sprint_${sprintTargetQ}q`;
      return zenUnlimited ? 'zen_unlimited' : `zen_${zenCustomSec}s`;
    },
    [timedPresetSec, sprintTargetQ, zenCustomSec, zenUnlimited]
  );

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

    clearActiveSessionTimers();

    const run = sessionRunRef.current;
    const finalLogs = [...logsRef.current];
    const isIncompleteSprint = run.mode === 'ranked_sprint' && finalLogs.length < run.targetCount;
    const summary = summarizeGameSession(finalLogs, run.difficulty, run.mode);
    const modeKey = getRunModeKey(run.mode, run.trick, run.duel);

    setLastLogs(finalLogs);
    setLastSummary(summary);
    setGeneratedShareUrl(null);
    setLiveResultSubmitError(null);
    setLastDailyAttemptResult(null);
    if (run.mode !== 'friend_challenge' || !run.duel?.liveRoom) {
      setLiveResultRoom(null);
    }
    setScreen('result');
    setInAppReminderVisible(false);
    void recordUserActivity(
      run.mode === 'trick_drill' || run.mode === 'mistake_review' ? 'learned' : 'played',
      run.mode === 'trick_drill' ? run.trick?.id : recommendedTrick.id
    );

    // Simpan kesalahan untuk fitur Ulangi Soal yang Salah
    if (run.mode !== 'mistake_review' && finalLogs.some((l) => !l.isCorrect)) {
      await recordMistakesFromLogs(finalLogs, run.difficulty);
    }

    // Simpan ke Rolling 30 Riwayat Lokal (supaya AI Coach makin cerdas & heatmap terisi)
    if (finalLogs.length > 0 && !isIncompleteSprint && run.mode !== 'mistake_review') {
      await saveLocalSessionRolling30({
        mode: run.mode,
        modeKey,
        difficulty: run.difficulty,
        pureScore: summary.finalPureScore,
        xpEarned: summary.questXpEarned,
        accuracyPct: summary.accuracyPct,
        totalTimeMs: summary.totalTimeMs,
        avgSpeedMs: summary.avgTimePerQuestionMs,
        logs: finalLogs,
        playedAt: Date.now(),
      });
    }

    const dict = tRef.current;
    const lang = langRef.current;
    const fmt = formatTextRef.current;

    // 0a. Mode Ulangi Kesalahan
    if (run.mode === 'mistake_review') {
      setLastSyncNote(dict.mistakes.noteDone);
      await refreshLocalData();
      return;
    }

    // 0b. Mode Tantangan Harian Global (1x/hari)
    if (run.mode === 'daily_challenge') {
      const dateKey = getWibDateKey();
      const edition = getDailyEditionNumber(dateKey);
      const { pattern, correctCount, elapsedMs: dailyElapsed } = computeDailyPattern(
        run.seededQueue,
        finalLogs
      );
      const savedDaily = await saveAndSyncDailyAttempt({
        challengeDate: dateKey,
        score: summary.finalPureScore,
        correctCount,
        elapsedMs: Math.max(dailyElapsed, Math.round(summary.totalTimeMs || 500)),
        pattern,
        logs: finalLogs,
      });
      setLastDailyAttemptResult(savedDaily);
      setTodayDailyAttempt(savedDaily);
      setLastSyncNote(
        savedDaily.syncedCloud && savedDaily.rank && savedDaily.totalPlayers
          ? fmt(dict.dailyChallenge.noteSynced, {
            edition,
            rank: `#${savedDaily.rank}/${savedDaily.totalPlayers}`,
          })
          : dict.dailyChallenge.noteOffline
      );
      await refreshLocalData();
      return;
    }

    // 1. Mode Latihan Trik
    if (run.mode === 'trick_drill') {
      setLastSyncNote(
        fmt(dict.result.noteTrickDone, { title: run.trick?.title[lang] ?? '' })
      );
      await refreshLocalData();
      return;
    }

    // 2. Mode Adu Link Teman (Live Room 1 vs 1 atau Legacy Ghost Challenge)
    if (run.mode === 'friend_challenge' && run.duel) {
      const currentProf = await getOrInitLocalProfile();
      if (run.duel.liveRoom) {
        const room = run.duel.liveRoom;
        setLiveResultRoom(room);
        setLiveResultSubmitError(null);
        setLastSyncNote(dict.result.noteSendingDuel);
        try {
          const updatedRoom = await submitDuelResult({
            code: room.code,
            playerId: getDuelPlayerId(currentProf.userId),
            score: summary.finalPureScore,
            correct: summary.correctCount,
            timeMs: summary.totalTimeMs,
          });
          const finisherDisplayName =
            currentProf.username === 'Tamu MathRush'
              ? dict.common.guestProfileName
              : currentProf.username || dict.common.guestProfileName;
          triggerLiveDuelPushNotification(
            room.code,
            getDuelPlayerId(currentProf.userId),
            finisherDisplayName
          );
          sessionStorage.setItem(PENDING_LIVE_ROOM_KEY, updatedRoom.code);
          setPendingLiveRoom(updatedRoom);
          setLiveResultRoom(null);
          setLastSyncNote(dict.result.noteLiveSaved);
          void refreshDuelHistory();
          await refreshLocalData();
          setScreen('challenges');
          showToast(dict.toasts.liveScoreSent);
          return;
        } catch (err) {
          const errMsg = formatDuelError(err, dict.toasts.sendScoreFailed, lang);
          setLiveResultSubmitError(errMsg);
          setLastSyncNote(dict.result.noteLiveSendFailed);
        }
        await refreshLocalData();
        return;
      }

      if (run.duel.role === 'creator') {
        const creatorDisplayName =
          currentProf.username === 'Tamu MathRush'
            ? dict.common.guestProfileName
            : currentProf.username;
        const shareUrl = buildChallengeShareUrl({
          seed: run.duel.seed,
          difficulty: run.duel.difficulty,
          count: run.duel.targetValue,
          ops: run.duel.ops,
          creatorName: creatorDisplayName,
          creatorScore: summary.finalPureScore,
          creatorAccuracy: summary.accuracyPct,
          creatorAvgMs: summary.avgTimePerQuestionMs,
        });
        setGeneratedShareUrl(shareUrl);
        setLastSyncNote(dict.result.noteLegacyReady);
      } else {
        setLastSyncNote(dict.result.noteLegacyFinished);
      }
      await refreshLocalData();
      return;
    }

    if (isIncompleteSprint) {
      setLastSyncNote(dict.result.noteSprintCancelled);
      await refreshLocalData();
      return;
    }

    // 3. Mode Ranked (Timed / Sprint) -> Update Profil, Misi, & Kirim RPC Anti-Cheat
    if ((run.mode === 'ranked_timed' || run.mode === 'ranked_sprint') && finalLogs.length > 0) {
      const currentProf = await getOrInitLocalProfile();
      const fastestInSession = finalLogs
        .filter((l) => l.isCorrect)
        .reduce<number | null>(
          (min, l) => (min === null || l.timeTakenMs < min ? l.timeTakenMs : min),
          null
        );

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

      await updateLocalQuestProgress(summary, finalLogs, run.difficulty);

      setLastSyncNote(dict.result.noteVerifyingServer);
      const syncRes = await submitRankedToCloudOrQueue(modeKey, run.difficulty, finalLogs);
      if (syncRes.synced) {
        setLastSyncNote(
          syncRes.isNewPb ? dict.result.noteNewPb : dict.result.noteCloudVerified
        );
      } else if (syncRes.errorMsg) {
        setLastSyncNote(
          fmt(dict.result.noteVerificationPrefix, { msg: syncRes.errorMsg })
        );
      } else {
        setLastSyncNote(
          currentProf.userId ? dict.result.noteSavedOffline : dict.result.noteSavedGuest
        );
      }
      await refreshLocalData();
    } else {
      setLastSyncNote(dict.result.noteZen);
      await refreshLocalData();
    }
  }, [
    clearActiveSessionTimers,
    getRunModeKey,
    recommendedTrick.id,
    refreshDuelHistory,
    refreshLocalData,
    updateLocalQuestProgress,
  ]);

  // === HELPER AMBIL SOAL BERIKUTNYA SESUAI MODE ===
  const generateQuestionForIndex = useCallback((index: number): MathQuestion => {
    const run = sessionRunRef.current;
    if (run.mode === 'trick_drill' && run.trick) {
      const q = run.trick.generateQuestion();
      return { ...q, createdAt: performance.now() };
    }
    if (run.mode === 'daily_challenge' || run.mode === 'mistake_review') {
      const preset = run.seededQueue[index];
      if (preset) {
        return { ...preset, createdAt: performance.now() };
      }
    }
    if (run.mode === 'friend_challenge') {
      while (run.seededQueue.length <= index && run.seededRng) {
        run.seededQueue.push(createMathQuestion(run.difficulty, run.ops, run.seededRng));
      }
      if (run.seededQueue[index]) {
        // Reset createdAt tepat saat soal tampil agar waktu per soal presisi
        return { ...run.seededQueue[index], createdAt: performance.now() };
      }
    }
    return createMathQuestion(run.difficulty, run.ops);
  }, []);

  // === START LIVE GAME AFTER COUNTDOWN ===
  const beginLiveSession = useCallback(() => {
    const run = sessionRunRef.current;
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

    const firstQ = generateQuestionForIndex(0);
    setCurrentQ(firstQ);
    setScreen('playing');

    const startTime = performance.now();
    const totalDurationMs = run.durationMs;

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
  }, [generateQuestionForIndex, finishGame]);

  // === LAUNCH COUNTDOWN (SHARED UNTUK ARENA, TRIK, & DUEL) ===
  const launchWithCountdown = useCallback(() => {
    clearActiveSessionTimers();
    setScreen('countdown');
    setCountdownStep(3);
    soundFX.playCountdownBeep(3);
    hapticCountdown(false);

    countdownTimersRef.current = [
      setTimeout(() => {
        setCountdownStep(2);
        soundFX.playCountdownBeep(2);
        hapticCountdown(false);
      }, 650),
      setTimeout(() => {
        setCountdownStep(1);
        soundFX.playCountdownBeep(1);
        hapticCountdown(false);
      }, 1300),
      setTimeout(() => {
        setCountdownStep('GO');
        soundFX.playCountdownBeep('GO');
        hapticCountdown(true);
      }, 1950),
      setTimeout(() => {
        countdownTimersRef.current = [];
        beginLiveSession();
      }, 2400),
    ];
  }, [beginLiveSession, clearActiveSessionTimers]);

  // === START FROM LOBBY ARENA ===
  const handleStartArena = () => {
    const modeToRun: GameMode =
      gameMode === 'trick_drill' || gameMode === 'friend_challenge' ? 'ranked_timed' : gameMode;
    const clampedZenSec = Math.min(3600, Math.max(5, parseInt(zenInputText, 10) || 60));
    setZenCustomSec(clampedZenSec);
    setZenInputText(String(clampedZenSec));
    const durationMs =
      modeToRun === 'ranked_timed'
        ? timedPresetSec * 1000
        : modeToRun === 'zen_practice' && !zenUnlimited
          ? clampedZenSec * 1000
          : 0;
    setActiveTrick(null);
    setActiveDuel(null);
    setLiveResultRoom(null);
    const runOps: Operation[] =
      modeToRun === 'zen_practice' ? (zenWeakOverrideOp ? [zenWeakOverrideOp] : zenOps) : selectedOps;
    sessionRunRef.current = {
      mode: modeToRun,
      difficulty,
      ops: runOps,
      trick: null,
      duel: null,
      seededQueue: [],
      seededRng: null,
      targetCount: modeToRun === 'ranked_sprint' ? sprintTargetQ : 0,
      durationMs,
    };
    launchWithCountdown();
  };

  // === START TANTANGAN HARIAN GLOBAL (15 SOAL DETERMINISTIK, 1X/HARI) ===
  const handleStartDailyChallenge = async () => {
    const dateKey = getWibDateKey();
    const existing = await localDb.dailyAttempts.get(dateKey);
    if (existing || todayDailyAttempt) return;

    const questions = generateDailyChallengeQuestions(dateKey);
    setActiveTrick(null);
    setActiveDuel(null);
    setLiveResultRoom(null);
    sessionRunRef.current = {
      mode: 'daily_challenge',
      difficulty: 'medium',
      ops: ['mixed'],
      trick: null,
      duel: null,
      seededQueue: questions,
      seededRng: null,
      targetCount: DAILY_CHALLENGE_COUNT,
      durationMs: 0,
    };
    launchWithCountdown();
  };

  // === START LATIH ULANG KESALAHAN (MISTAKE BANK) ===
  const handleStartMistakeReview = async () => {
    const list = await localDb.mistakes.orderBy('createdAt').reverse().toArray();
    if (list.length === 0) return;

    const questions = buildMistakeReviewQuestions(list);
    setActiveTrick(null);
    setActiveDuel(null);
    setLiveResultRoom(null);
    sessionRunRef.current = {
      mode: 'mistake_review',
      difficulty: list[0]?.difficulty ?? 'easy',
      ops: ['mixed'],
      trick: null,
      duel: null,
      seededQueue: questions,
      seededRng: null,
      targetCount: questions.length,
      durationMs: 0,
    };
    launchWithCountdown();
  };

  // === START 5-SOAL LATIHAN TRIK ===
  const handleStartTrickDrill = (trick: MathTrick) => {
    const diffMap: Record<MathTrick['category'], Difficulty> = {
      dasar: 'easy',
      menengah: 'medium',
      lanjutan: 'hard',
      insane: 'insane',
    };
    const trickDiff = diffMap[trick.category];
    setActiveTrick(trick);
    setActiveDuel(null);
    setLiveResultRoom(null);
    sessionRunRef.current = {
      mode: 'trick_drill',
      difficulty: trickDiff,
      ops: trick.relatedOps,
      trick,
      duel: null,
      seededQueue: [],
      seededRng: null,
      targetCount: TRICK_DRILL_COUNT,
      durationMs: 0,
    };
    launchWithCountdown();
  };

  // === LIVE ROOM DUEL: BUAT ROOM & MULAI ===
  const handleCreateLiveRoom = async (
    duelMode: DuelRoomMode,
    duelDiff: Difficulty,
    targetValue: number
  ) => {
    setIsCreatingDuelRoom(true);
    try {
      const currentProf = await getOrInitLocalProfile();
      const playerId = getDuelPlayerId(currentProf.userId);
      const creatorName =
        currentProf.username === 'Tamu MathRush'
          ? t.common.guestProfileName
          : currentProf.username;
      const room = await createDuelRoom({
        mode: duelMode,
        difficulty: duelDiff,
        targetValue,
        creatorId: playerId,
        creatorName,
      });
      sessionStorage.setItem(PENDING_LIVE_ROOM_KEY, room.code);
      setPendingLiveRoom(room);
      setDuelRoomHistory((prev) => [room, ...prev.filter((item) => item.id !== room.id)].slice(0, 10));
      showToast(formatText(t.toasts.roomReadyShare, { code: room.code }));
    } catch (err) {
      showToast(formatDuelError(err, t.toasts.createRoomFailed, language));
    } finally {
      setIsCreatingDuelRoom(false);
    }
  };

  const handleStartDuelGame = (updatedRoom: DuelRoom) => {
    const playerId = getDuelPlayerId(profile?.userId);
    sessionStorage.removeItem(PENDING_LIVE_ROOM_KEY);
    setPendingLiveRoom(null);

    const numericSeed = seedToNumeric(updatedRoom.seed);
    const rng = createSeededRng(numericSeed);
    const initialCount = updatedRoom.mode === 'sprint' ? updatedRoom.target_value : 25;
    const ops: Operation[] = ['mixed'];
    const queue: MathQuestion[] = [];
    for (let i = 0; i < initialCount; i++) {
      queue.push(createMathQuestion(updatedRoom.difficulty, ops, rng));
    }

    const duelCfg: ActiveDuelConfig = {
      role: updatedRoom.creator_id === playerId ? 'creator' : 'challenger',
      seed: numericSeed,
      duelMode: updatedRoom.mode,
      difficulty: updatedRoom.difficulty,
      targetValue: updatedRoom.target_value,
      ops,
      liveRoom: updatedRoom,
    };

    setActiveTrick(null);
    setActiveDuel(duelCfg);
    setLiveResultRoom(updatedRoom);
    setLiveResultSubmitError(null);
    sessionRunRef.current = {
      mode: 'friend_challenge',
      difficulty: updatedRoom.difficulty,
      ops,
      trick: null,
      duel: duelCfg,
      seededQueue: queue,
      seededRng: rng,
      targetCount: updatedRoom.mode === 'sprint' ? updatedRoom.target_value : 0,
      durationMs: updatedRoom.mode === 'time' ? updatedRoom.target_value * 1000 : 0,
    };
    launchWithCountdown();
  };

  const handleRetrySubmitLiveDuel = async () => {
    if (!liveResultRoom || !lastSummary) return;
    setLiveResultSubmitError(null);
    setLastSyncNote(t.result.noteResendingDuel);
    try {
      const currentProf = await getOrInitLocalProfile();
      const updated = await submitDuelResult({
        code: liveResultRoom.code,
        playerId: getDuelPlayerId(currentProf.userId),
        score: lastSummary.finalPureScore,
        correct: lastSummary.correctCount,
        timeMs: lastSummary.totalTimeMs,
      });
      const finisherDisplayName =
        currentProf.username === 'Tamu MathRush'
          ? t.common.guestProfileName
          : currentProf.username || t.common.guestProfileName;
      triggerLiveDuelPushNotification(
        liveResultRoom.code,
        getDuelPlayerId(currentProf.userId),
        finisherDisplayName
      );
      sessionStorage.setItem(PENDING_LIVE_ROOM_KEY, updated.code);
      setPendingLiveRoom(updated);
      setLiveResultRoom(null);
      setLastSyncNote(t.result.noteLiveResendSuccess);
      void refreshDuelHistory();
      setScreen('challenges');
      showToast(t.toasts.liveScoreSentSimple);
    } catch (err) {
      const errMsg = formatDuelError(err, t.toasts.sendScoreFailed, language);
      setLiveResultSubmitError(errMsg);
      setLastSyncNote(t.result.noteLiveResendFailed);
    }
  };

  // === START BUAT DUEL LINK TEMAN (LEGACY FALLBACK) ===
  const handleCreateFriendDuel = (duelDiff: Difficulty, count: number) => {
    const seed = Math.floor(Math.random() * 2147483640) + 1;
    const ops: Operation[] = ['mixed'];
    const queue = createSeededQuestionSet(seed, duelDiff, ops, count);
    const duelCfg: ActiveDuelConfig = {
      role: 'creator',
      seed,
      duelMode: 'sprint',
      difficulty: duelDiff,
      targetValue: count,
      ops,
    };
    setActiveTrick(null);
    setActiveDuel(duelCfg);
    setLiveResultRoom(null);
    sessionRunRef.current = {
      mode: 'friend_challenge',
      difficulty: duelDiff,
      ops,
      trick: null,
      duel: duelCfg,
      seededQueue: queue,
      seededRng: null,
      targetCount: count,
      durationMs: 0,
    };
    launchWithCountdown();
  };

  // === START TERIMA DUEL LINK TEMAN (LEGACY BASE64) ===
  const handleAcceptFriendDuel = (payload: FriendChallengePayload) => {
    sessionStorage.removeItem(PENDING_CHALLENGE_KEY);
    setPendingChallenge(null);
    const queue = createSeededQuestionSet(payload.seed, payload.difficulty, payload.ops, payload.count);
    const duelCfg: ActiveDuelConfig = {
      role: 'challenger',
      seed: payload.seed,
      duelMode: 'sprint',
      difficulty: payload.difficulty,
      targetValue: payload.count,
      ops: payload.ops,
      opponent: payload,
    };
    setActiveTrick(null);
    setActiveDuel(duelCfg);
    setLiveResultRoom(null);
    sessionRunRef.current = {
      mode: 'friend_challenge',
      difficulty: payload.difficulty,
      ops: payload.ops,
      trick: null,
      duel: duelCfg,
      seededQueue: queue,
      seededRng: null,
      targetCount: payload.count,
      durationMs: 0,
    };
    launchWithCountdown();
  };

  // === AI COACH PINTASAN LATIH OPERASI TERLEMAH ===
  const handlePracticeWeakOp = (op: ConcreteOperation) => {
    const isInsaneOnly = ['pow', 'sqrt', 'pct', 'mod', 'div_dec'].includes(op);
    setGameMode('zen_practice');
    setZenUnlimited(false);
    setZenCustomSec(60);
    setZenInputText('60');
    if (isInsaneOnly) {
      setDifficulty('insane');
      setZenWeakOverrideOp(op);
    } else {
      setZenWeakOverrideOp(null);
      setZenOps([op as BasicOperation]);
    }
    setSelectedOps([op]);
    setScreen('home');
    showToast(t.toasts.zenPreparedForWeakOp);
  };

  // === MAIN LAGI DI HALAMAN HASIL ===
  const handleReplayLastSession = () => {
    const run = sessionRunRef.current;
    if (run.mode === 'daily_challenge') {
      setScreen('home');
      return;
    }
    if (run.mode === 'mistake_review') {
      void handleStartMistakeReview();
      return;
    }
    if (run.mode === 'trick_drill' && run.trick) {
      handleStartTrickDrill(run.trick);
      return;
    }
    if (run.mode === 'friend_challenge' && run.duel) {
      if (run.duel.liveRoom) {
        setScreen('challenges');
        return;
      }
      handleCreateFriendDuel(run.duel.difficulty, run.duel.targetValue);
      return;
    }
    handleStartArena();
  };

  // === NEXT QUESTION HELPER ===
  const spawnNextOrFinish = useCallback(() => {
    const run = sessionRunRef.current;
    const nextIdx = logsRef.current.length;
    if (run.targetCount > 0 && nextIdx >= run.targetCount) {
      void finishGame();
      return;
    }
    const nextQ = generateQuestionForIndex(nextIdx);
    setCurrentQ(nextQ);
    setUserInput('');
    setTimeout(() => inputRef.current?.focus(), 10);
  }, [finishGame, generateQuestionForIndex]);

  // === INPUT CHANGE HANDLER ===
  const handleAnswerChange = (rawVal: string) => {
    if (!currentQ || isSkipCooldown || isFinishingRef.current) return;

    const cleaned = normalizeUserInput(rawVal);
    setUserInput(cleaned);

    const run = sessionRunRef.current;
    const check = checkAutoSubmit(currentQ, cleaned, streakRef.current, run.mode);
    if (check.isCorrect && check.log) {
      soundFX.playCorrect();
      logsRef.current.push(check.log);
      streakRef.current += 1;
      if (streakRef.current === 5 || streakRef.current === 10 || streakRef.current === 20) {
        hapticSuccess();
      }

      if (run.mode === 'mistake_review') {
        void markMistakeSolved(currentQ.display, currentQ.operation).then((removed) => {
          if (removed) {
            hapticSuccess();
            void localDb.mistakes.orderBy('createdAt').reverse().toArray().then(setMistakes);
          }
        });
      }

      setPrevLog(check.log);
      setLiveScore((s) => s + check.log!.pointsEarned);
      setStreak(streakRef.current);
      setAnsweredCount(logsRef.current.length);
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      setFlashState('correct');
      flashTimerRef.current = setTimeout(() => {
        flashTimerRef.current = null;
        setFlashState('none');
      }, 220);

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
    if (flashTimerRef.current) {
      clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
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

  const toggleZenOperation = (op: BasicOperation) => {
    setZenWeakOverrideOp(null);
    setZenOps((prev) => {
      if (prev.includes(op)) {
        return prev.length <= 1 ? prev : prev.filter((item) => item !== op);
      }
      return [...prev, op];
    });
  };

  // === COPY & SHARE CHALLENGE LINK ===
  const handleCopyShareLink = async (urlOverride?: string) => {
    const targetUrl = urlOverride ?? generatedShareUrl;
    if (!targetUrl) return;
    try {
      await navigator.clipboard.writeText(targetUrl);
      showToast(t.toasts.linkCopied);
    } catch {
      showToast(t.toasts.linkCopyManual);
    }
  };

  const handleNativeShareLink = async (urlOverride?: string, customText?: string) => {
    const targetUrl = urlOverride ?? generatedShareUrl;
    if (!targetUrl || !lastSummary) return;
    const text =
      customText ??
      formatText(t.toasts.legacyShareText, {
        score: lastSummary.finalPureScore.toLocaleString(t.locale),
      });
    if (Capacitor.isNativePlatform()) {
      try {
        await Share.share({
          title: t.toasts.legacyShareTitle,
          text,
          url: targetUrl,
          dialogTitle: t.toasts.legacyShareDialog,
        });
        return;
      } catch {
        return;
      }
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: t.toasts.legacyShareTitle, text, url: targetUrl });
        return;
      } catch {
        // User batal share
      }
    }
    await handleCopyShareLink(targetUrl);
  };

  // === PROFILE ACTIONS ===
  const handleSaveProfile = async () => {
    const check = validateProfileInput(editUsername, editBio);
    if (!check.valid) {
      const errMsg =
        check.errorCode === 'USERNAME_TOO_SHORT'
          ? t.profile.usernameTooShort
          : check.errorCode === 'PROFANITY_DETECTED'
            ? t.profile.profanityError
            : t.profile.invalidInput;
      setProfileError(errMsg);
      return;
    }
    setProfileError(null);
    try {
      const updated = await updateProfileOnline(check.cleanUsername, check.cleanBio);
      setProfile(updated);
      showToast(t.toasts.profileUpdated);
    } catch (err) {
      setProfileError(
        err instanceof Error ? translateError(err.message) : t.toasts.saveServerFailed
      );
    }
  };

  const handleClaimQuest = async (questId: string, type: 'daily' | 'weekly', xpReward: number) => {
    const res = await claimQuestRewardService(questId, type, xpReward);
    showToast(res.message);
    if (res.success) {
      soundFX.playCorrect();
      hapticSuccess();
      await refreshLocalData();
    }
  };

  const handleLogout = async () => {
    const fresh = await logoutAndClearLocal();
    localStorage.removeItem('mr_onboarded');
    setOnboardingCompletedLocally(false);
    onboardingCheckedKeyRef.current = null;
    setShowQuickSetup(false);
    setIsTourOpen(false);
    setHasOnboarded(false);
    setProfile(fresh);
    await refreshLocalData();
    setScreen('home');
    showToast(t.toasts.loggedOut);
  };

  const handleResetLocal = async () => {
    if (!window.confirm(t.profile.resetConfirmPrompt)) return;
    const fresh = await clearAllLocalData();
    localStorage.removeItem('mr_onboarded');
    setOnboardingCompletedLocally(false);
    onboardingCheckedKeyRef.current = null;
    setShowQuickSetup(false);
    setIsTourOpen(false);
    setHasOnboarded(false);
    setProfile(fresh);
    await refreshLocalData();
    setScreen('home');
    showToast(t.toasts.localResetDone);
  };

  const handleDeleteAccount = async () => {
    if (!window.confirm(t.profile.deleteConfirmPrompt)) {
      return;
    }
    try {
      const fresh = await deleteCloudAccountAndLocal();
      localStorage.removeItem('mr_onboarded');
      setOnboardingCompletedLocally(false);
      onboardingCheckedKeyRef.current = null;
      setShowQuickSetup(false);
      setIsTourOpen(false);
      setHasOnboarded(false);
      setProfile(fresh);
      await refreshLocalData();
      setScreen('home');
      showToast(t.toasts.accountDeleted);
    } catch (err) {
      showToast(
        err instanceof Error ? translateError(err.message) : t.toasts.deleteAccountFailed
      );
    }
  };

  const handleGoogleLoginClick = async () => {
    try {
      await loginWithGoogle();
    } catch (err) {
      const msg =
        err instanceof Error ? translateError(err.message) : t.toasts.googleLoginFailed;
      showToast(msg);
    }
  };

  useEffect(() => {
    return () => {
      clearActiveSessionTimers();
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, [clearActiveSessionTimers]);

  const toastBanner = toast ? (
    <div className="fixed bottom-5 left-1/2 z-50 px-4 py-2.5 rounded-2xl bg-slate-900 text-white text-sm font-semibold shadow-xl border border-slate-700 animate-toast-in">
      {toast}
    </div>
  ) : null;

  // Tampilkan layar polos ringan saat membaca profil lokal (<50ms) agar WelcomeGate tidak berkedip
  if (!isInitReady) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${darkMode ? 'bg-slate-950' : 'bg-[#F8FAFC]'}`}>
        <div className="w-10 h-10 rounded-2xl bg-indigo-600 flex items-center justify-center text-white animate-pulse">
          <Zap className="w-5 h-5 fill-white" />
        </div>
      </div>
    );
  }

  // === LAYAR PEMBUKA: PILIH GOOGLE ATAU TAMU ===
  if (!hasOnboarded && !profile?.userId) {
    return (
      <>
        {toastBanner}
        <WelcomeGate
          darkMode={darkMode}
          isOnline={isOnline}
          pendingChallenge={pendingChallenge}
          pendingLiveRoom={pendingLiveRoom}
          onLoginGoogle={() => void handleGoogleLoginClick()}
          onContinueGuest={() => {
            localStorage.setItem('mr_onboarded', '1');
            setHasOnboarded(true);
            if (pendingChallenge || pendingLiveRoom) setScreen('challenges');
          }}
        />
      </>
    );
  }

  const levelInfo = calculateUserLevel(profile?.questXp ?? 0);
  const rankTitle = t.ranks[levelInfo.rankKey];
  const displayProfileName =
    profile?.username === 'Tamu MathRush'
      ? t.common.guestProfileName
      : profile?.username || t.common.guestFull;
  const displayHeaderName =
    profile?.username === 'Tamu MathRush'
      ? t.common.guestShort
      : profile?.username || t.common.guestShort;
  const lifetimeTotalQ = (profile?.totalSolved ?? 0) + (profile?.totalSkipped ?? 0);
  const lifetimeAcc =
    lifetimeTotalQ > 0 ? Math.round(((profile?.totalSolved ?? 0) / lifetimeTotalQ) * 1000) / 10 : 100;

  const claimableQuestCount = QUEST_DEFINITIONS.filter((q) => {
    const st = questStates[q.id];
    return (st?.progress ?? 0) >= q.target && !st?.claimedLocal;
  }).length;

  const challengeBadgeCount = claimableQuestCount + (pendingChallenge || pendingLiveRoom ? 1 : 0);
  const currentDuelPlayerId = getDuelPlayerId(profile?.userId);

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
    id: 'home' | 'learn' | 'challenges' | 'leaderboard' | 'profile';
    label: string;
    mobileLabel: string;
    icon: typeof Play;
    badge?: number;
    hasDot?: boolean;
  }[] = [
      { id: 'home', label: t.nav.arena, mobileLabel: t.nav.arena, icon: Play },
      { id: 'learn', label: t.nav.learn, mobileLabel: t.nav.learn, icon: BookOpen },
      {
        id: 'challenges',
        label: t.nav.challenges,
        mobileLabel: t.nav.challengesMobile,
        icon: Swords,
        badge: challengeBadgeCount,
      },
      { id: 'leaderboard', label: t.nav.leaderboard, mobileLabel: t.nav.leaderboard, icon: Trophy },
      {
        id: 'profile',
        label: t.nav.profile,
        mobileLabel: t.nav.profile,
        icon: User,
        hasDot: Boolean(apkUpdateInfo?.hasUpdate),
      },
    ];

  const activeRun = sessionRunRef.current;
  const isTimedRun = activeRun.durationMs > 0;
  const isUrgentTimer = isTimedRun && timeLeftMs <= 5000;

  return (
    <div className={`min-h-screen transition-colors duration-300 ${bgMain}`}>
      {/* TOAST NOTIFICATION */}
      {toastBanner}

      {/* TOP NAVIGATION BAR (5 TAB RAPI) */}
      {screen !== 'playing' && screen !== 'countdown' && (
        <header
          className={`sticky top-0 z-30 safe-area-top backdrop-blur-md border-b transition-colors duration-300 ${darkMode ? 'bg-slate-950/90 border-slate-800' : 'bg-white/90 border-slate-200/80'
            }`}
        >
          <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
            {/* Brand Left */}
            <button
              onClick={() => {
                hapticNav();
                setScreen('home');
              }}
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
                </div>
                <div className={`text-[11px] font-medium flex items-center gap-1 mt-0.5 ${mutedCls}`}>
                  {isOnline ? (
                    <>
                      <Cloud className="w-3 h-3 text-emerald-500" />
                      {isSyncing
                        ? t.header.syncing
                        : profile?.userId
                          ? t.header.cloudActive
                          : t.header.arenaSubtitle}
                    </>
                  ) : (
                    <>
                      <CloudOff className="w-3 h-3 text-amber-500" /> {t.header.offlineMode}
                    </>
                  )}
                </div>
              </div>
            </button>

            {/* Center 5-Tab Segmented Nav (Desktop) */}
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
                    data-tour={`nav-${item.id}`}
                    onClick={() => {
                      hapticNav();
                      setScreen(item.id);
                    }}
                    className={`relative px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all duration-150 active:scale-95 cursor-pointer ${active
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
                    ) : item.hasDot ? (
                      <span
                        data-testid="profile-update-dot"
                        className="w-2 h-2 rounded-full bg-emerald-500"
                        aria-hidden="true"
                      />
                    ) : null}
                  </button>
                );
              })}
            </nav>

            {/* Right Controls */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => {
                  hapticNav();
                  setScreen('profile');
                }}
                title={t.header.loginTitle}
                className={`tactile-press flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-extrabold cursor-pointer ${darkMode
                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-300 hover:bg-amber-500/20'
                  : 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100/80'
                  }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span className="tabular-nums">Lv.{levelInfo.level}</span>
                <span className="hidden lg:inline opacity-50">·</span>
                <span className="hidden lg:inline max-w-22.5 truncate">{displayHeaderName}</span>
              </button>

              <button
                onClick={() => {
                  hapticNav();
                  setMuted((m) => !m);
                }}
                className={`tactile-press p-2 rounded-xl border cursor-pointer ${pillInactive}`}
                title={muted ? t.header.soundOnTitle : t.header.soundOffTitle}
                aria-label={muted ? t.header.soundOnTitle : t.header.soundOffTitle}
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Mobile 5-Tab Sub-Navigation Bar */}
          <div
            className={`md:hidden border-t px-1.5 py-1.5 grid grid-cols-5 gap-1 ${darkMode ? 'border-slate-800 bg-slate-950/90' : 'border-slate-200/70 bg-white/95'
              }`}
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = screen === item.id || (item.id === 'home' && screen === 'result');
              return (
                <button
                  key={item.id}
                  data-tour={`nav-${item.id}`}
                  onClick={() => {
                    hapticNav();
                    setScreen(item.id);
                  }}
                  className={`relative py-1.5 rounded-xl text-[10px] font-bold flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95 cursor-pointer ${active
                    ? darkMode
                      ? 'bg-indigo-500/20 text-indigo-300'
                      : 'bg-indigo-50 text-indigo-600'
                    : mutedCls
                    }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="truncate max-w-full">{item.mobileLabel}</span>
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute top-1 right-2 w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                  ) : item.hasDot ? (
                    <span
                      className="absolute top-1.5 right-3 w-2 h-2 rounded-full bg-emerald-500"
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </header>
      )}

      {/* MAIN CONTAINER */}
      <main className="max-w-4xl mx-auto px-4 py-6">
        {/* ================= SCREEN 1: HOME ARENA ================= */}
        {screen === 'home' && (
          <div key="screen-home" className="space-y-5">
            {/* Banner jika ada Room Duel / Tantangan Teman menunggu */}
            {(pendingLiveRoom || pendingChallenge) && (
              <div
                className={`stagger-1 rounded-2xl border-2 p-3.5 flex flex-wrap items-center justify-between gap-3 ${darkMode
                  ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}
              >
                <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold">
                  <Swords className="w-5 h-5 text-amber-500 shrink-0" aria-hidden="true" />
                  <span>
                    {pendingLiveRoom
                      ? pendingLiveRoom.creator_id === currentDuelPlayerId
                        ? formatText(t.home.pendingBannerOwnRoom, { code: pendingLiveRoom.code })
                        : formatText(t.home.pendingBannerOpponentRoom, {
                          name: pendingLiveRoom.creator_name,
                          code: pendingLiveRoom.code,
                        })
                      : pendingChallenge
                        ? formatText(t.home.pendingBannerLegacy, {
                          name: pendingChallenge.creatorName,
                          count: pendingChallenge.count,
                        })
                        : ''}
                  </span>
                </div>
                <button
                  onClick={() => {
                    hapticNav();
                    setScreen('challenges');
                  }}
                  className="tactile-press px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold cursor-pointer"
                >
                  {t.home.viewChallenge}
                </button>
              </div>
            )}

            {/* Banner Pengingat Halus In-App (Fallback Anti-Spam jika Web Push tidak aktif) */}
            {inAppReminderVisible && notifSettings.enabled && (
              <div
                data-testid="inapp-reminder-banner"
                className={`stagger-1 rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${darkMode
                  ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-100'
                  : 'bg-indigo-50/80 border-indigo-200 text-indigo-950'
                  }`}
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <Bell className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold">
                      {t.notifications.inAppReminderTitle}
                    </div>
                    <p className={`text-[11px] leading-snug mt-0.5 ${mutedCls}`}>
                      {t.notifications.inAppReminderBody}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      hapticNav();
                      dismissInAppReminderToday();
                      setInAppReminderVisible(false);
                      handleStartArena();
                    }}
                    className="tactile-press px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer"
                  >
                    {t.notifications.inAppReminderAction}
                  </button>
                  <button
                    type="button"
                    aria-label={t.common.close}
                    onClick={() => {
                      hapticNav();
                      dismissInAppReminderToday();
                      setInAppReminderVisible(false);
                    }}
                    className={`p-1.5 rounded-xl border cursor-pointer ${pillInactive}`}
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* Tantangan Harian Global (Ala Wordle) */}
            <div data-tour="tour-daily">
              <DailyChallengeCard
                dateKey={getWibDateKey()}
                edition={getDailyEditionNumber()}
                attempt={todayDailyAttempt}
                streak={dailyStreak}
                totalPlayers={dailyTotalPlayers}
                countdownText={
                  language === 'en'
                    ? `${wibCountdowns.dailyHours}h ${wibCountdowns.dailyMinutes}m`
                    : `${wibCountdowns.dailyHours}j ${wibCountdowns.dailyMinutes}m`
                }
                playerName={displayProfileName}
                onPlayDaily={() => void handleStartDailyChallenge()}
                onToast={showToast}
              />
            </div>

            {/* Greeting & Quick Sync Card */}
            <div
              className={`stagger-1 rounded-3xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${cardCls}`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <UserAvatar
                  src={profile?.avatarUrl}
                  name={displayProfileName}
                  sizeClass="w-12 h-12 rounded-2xl shadow-xs"
                  textClass="text-xl"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-base sm:text-lg truncate">
                      {formatText(t.home.greetingHello, { name: displayProfileName })}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${darkMode ? 'bg-indigo-500/20 text-indigo-300' : 'bg-indigo-50 text-indigo-600'
                        }`}
                    >
                      Lv.{levelInfo.level} · {rankTitle}
                    </span>
                  </div>
                  <div className={`text-xs mt-1 tabular-nums ${mutedCls}`}>
                    {t.home.totalPureScoreLabel}:{' '}
                    <strong className={darkMode ? 'text-slate-200' : 'text-slate-800'}>
                      {(profile?.totalPureScore ?? 0).toLocaleString(t.locale)}
                    </strong>{' '}
                    · {t.home.questionsSolvedLabel}:{' '}
                    <strong className={darkMode ? 'text-slate-200' : 'text-slate-800'}>
                      {(profile?.totalSolved ?? 0).toLocaleString(t.locale)}
                    </strong>
                  </div>
                </div>
              </div>

              {!profile?.userId ? (
                <button
                  onClick={() => {
                    hapticNav();
                    void handleGoogleLoginClick();
                  }}
                  disabled={!isOnline}
                  className={`tactile-press px-4 py-2.5 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50 ${darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-100 hover:border-indigo-500'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-400 hover:text-indigo-600 shadow-xs'
                    }`}
                >
                  <Cloud className="w-4 h-4 text-indigo-500" />
                  {t.home.saveProgressGoogle}
                </button>
              ) : (
                <div
                  className={`px-3.5 py-2 rounded-2xl border text-xs font-bold flex items-center gap-2 shrink-0 ${darkMode
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    }`}
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  {t.home.syncedCloudBadge}
                </div>
              )}
            </div>

            {/* SECTION 1: PILIH MODE PERMAINAN */}
            <section data-tour="tour-mode" className={`stagger-2 rounded-3xl border p-5 sm:p-6 ${cardCls}`}>
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white text-xs font-extrabold flex items-center justify-center">
                    1
                  </span>
                  <h2 className="font-extrabold text-base">{t.home.selectModeTitle}</h2>
                </div>
                <span className={`text-xs font-medium ${mutedCls}`}>
                  {gameMode === 'zen_practice' ? t.home.zenTag : t.home.rankedTag}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(
                  [
                    {
                      id: 'ranked_timed',
                      label: t.modes.ranked_timed,
                      desc: t.modes.ranked_timed_desc,
                      badge: t.modes.rankedBadge,
                      isRanked: true,
                      icon: Clock,
                    },
                    {
                      id: 'ranked_sprint',
                      label: t.modes.ranked_sprint,
                      desc: t.modes.ranked_sprint_desc,
                      badge: t.modes.rankedBadge,
                      isRanked: true,
                      icon: Flame,
                    },
                    {
                      id: 'zen_practice',
                      label: t.modes.zen_practice,
                      desc: t.modes.zen_practice_desc,
                      badge: t.modes.zenBadge,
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
                      onClick={() => {
                        hapticNav();
                        setGameMode(m.id);
                      }}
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
                    <span className={`text-xs font-bold ${mutedCls}`}>{t.home.durationLabel}</span>
                    <div className="flex flex-wrap gap-2">
                      {[15, 30, 60, 120].map((sec) => (
                        <button
                          key={sec}
                          onClick={() => {
                            hapticNav();
                            setTimedPresetSec(sec);
                          }}
                          className={`tactile-press px-4 py-2 rounded-xl text-xs font-extrabold border tabular-nums cursor-pointer ${timedPresetSec === sec
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : pillInactive
                            }`}
                        >
                          {sec} {t.common.secWord}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {gameMode === 'ranked_sprint' && (
                  <>
                    <span className={`text-xs font-bold ${mutedCls}`}>{t.home.sprintTargetLabel}</span>
                    <div className="flex flex-wrap gap-2">
                      {[10, 25, 50].map((q) => (
                        <button
                          key={q}
                          onClick={() => {
                            hapticNav();
                            setSprintTargetQ(q);
                          }}
                          className={`tactile-press px-4 py-2 rounded-xl text-xs font-extrabold border tabular-nums cursor-pointer ${sprintTargetQ === q
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : pillInactive
                            }`}
                        >
                          {q} {t.common.questionsWord}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {gameMode === 'zen_practice' && (
                  <div className="w-full space-y-3.5">
                    <div className="w-full flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={zenUnlimited}
                            onChange={(e) => {
                              hapticNav();
                              setZenUnlimited(e.target.checked);
                            }}
                            className="rounded accent-indigo-600 w-4 h-4"
                          />
                          {t.home.zenNoTimeLimit}
                        </label>
                        {!zenUnlimited && (
                          <div className="flex items-center gap-2">
                            <label htmlFor="zen-custom-sec" className={`text-xs font-semibold ${mutedCls}`}>
                              {t.home.zenCustomTimerLabel}
                            </label>
                            <input
                              id="zen-custom-sec"
                              type="text"
                              inputMode="numeric"
                              value={zenInputText}
                              onChange={(e) => {
                                const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 4);
                                setZenInputText(digitsOnly);
                              }}
                              onBlur={() => {
                                const clamped = Math.min(3600, Math.max(5, parseInt(zenInputText, 10) || 60));
                                setZenCustomSec(clamped);
                                setZenInputText(String(clamped));
                              }}
                              placeholder="60"
                              className={`w-24 px-3 py-1.5 rounded-xl border text-xs font-extrabold tabular-nums ${cardCls}`}
                            />
                          </div>
                        )}
                      </div>
                      <span
                        className={`text-[11px] font-bold px-3 py-1 rounded-full ${darkMode ? 'bg-sky-500/20 text-sky-300' : 'bg-sky-100 text-sky-700'
                          }`}
                      >
                        {t.home.zenTelemetryPill}
                      </span>
                    </div>

                    {/* Zen Custom Basic Operations (+ - × ÷) */}
                    <div className={`pt-3 border-t ${dividerCls}`}>
                      <div className={`text-xs font-bold mb-2 ${mutedCls}`}>{t.home.zenOpsLabel}</div>
                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            { id: 'add', symbol: '+' },
                            { id: 'sub', symbol: '−' },
                            { id: 'mul', symbol: '×' },
                            { id: 'div', symbol: '÷' },
                          ] as const
                        ).map((zOp) => {
                          const active = !zenWeakOverrideOp && zenOps.includes(zOp.id);
                          const shortLabel = t.operations.short[zOp.id];
                          return (
                            <button
                              type="button"
                              key={zOp.id}
                              data-testid={`zen-op-${zOp.id}`}
                              aria-pressed={active}
                              onClick={() => {
                                hapticNav();
                                toggleZenOperation(zOp.id);
                              }}
                              className={`tactile-press px-3.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 cursor-pointer ${active
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                : pillInactive
                                }`}
                            >
                              <span>{zOp.symbol}</span>
                              <span>{shortLabel}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* SECTION 2: TINGKAT KESULITAN & BOBOT SKOR */}
            <section data-tour="tour-difficulty" className={`stagger-3 rounded-3xl border p-5 sm:p-6 ${cardCls}`}>
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white text-xs font-extrabold flex items-center justify-center">
                    2
                  </span>
                  <h2 className="font-extrabold text-base">{t.home.difficultyTitle}</h2>
                </div>
                <span className={`hidden sm:inline text-xs font-medium ${mutedCls}`}>
                  {t.home.difficultySub}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(['easy', 'medium', 'hard', 'insane'] as Difficulty[]).map((diff) => {
                  const meta = DIFFICULTY_META[diff];
                  const diffCopy = t.difficulties[diff];
                  const active = difficulty === diff;
                  return (
                    <button
                      key={diff}
                      onClick={() => {
                        hapticNav();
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
                        <span className="font-extrabold text-base">{diffCopy.name}</span>
                        <span
                          className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full tabular-nums ${darkMode ? meta.badgeDark : meta.badgeLight
                            }`}
                        >
                          {diffCopy.pillText}
                        </span>
                      </div>
                      <p className={`text-xs mt-1.5 leading-relaxed ${mutedCls}`}>{diffCopy.desc}</p>
                      <div className={`text-[11px] font-semibold mt-3 flex items-center gap-2 tabular-nums ${mutedCls}`}>
                        <span>{diffCopy.targetText}</span>
                        <span>·</span>
                        <span>{diffCopy.xpText}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* SECTION 3: JENIS OPERASI SOAL (RANKED / DEFAULT) */}
            {gameMode !== 'zen_practice' && (
              <section data-tour="tour-operations" className={`stagger-4 rounded-3xl border p-5 sm:p-6 ${cardCls}`}>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white text-xs font-extrabold flex items-center justify-center">
                      3
                    </span>
                    <h2 className="font-extrabold text-base">{t.home.operationTitle}</h2>
                  </div>
                  <span className={`text-xs font-medium ${mutedCls}`}>{t.home.operationMultiHint}</span>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  {BASIC_OPS.map((op) => {
                    const active = selectedOps.includes(op.id);
                    const opLabel = t.operations.short[op.id as keyof typeof t.operations.short];
                    return (
                      <button
                        key={op.id}
                        onClick={() => {
                          hapticNav();
                          toggleOperation(op.id);
                        }}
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
                        <span>{opLabel}</span>
                      </button>
                    );
                  })}

                  {difficulty === 'insane' &&
                    INSANE_OPS.map((op) => {
                      const active = selectedOps.includes(op.id);
                      const opLabel = t.operations.short[op.id as keyof typeof t.operations.short];
                      return (
                        <button
                          key={op.id}
                          onClick={() => {
                            hapticNav();
                            toggleOperation(op.id);
                          }}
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
                          <span>{opLabel}</span>
                        </button>
                      );
                    })}
                </div>
              </section>
            )}

            {/* TOMBOL START UTAMA */}
            <button
              onClick={() => {
                hapticNav();
                handleStartArena();
              }}
              className="stagger-4 tactile-press animate-cta-glow w-full py-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-lg border-b-4 border-indigo-800 flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <Play className="w-5 h-5 fill-white" />
              {t.home.startRush}
            </button>

            <footer className={`pt-3 pb-6 text-center text-xs space-x-4 ${mutedCls}`}>
              <Link to="/privacy" className="hover:underline">
                {t.welcome.privacyPolicy}
              </Link>
              <span>·</span>
              <Link to="/terms" className="hover:underline">
                {t.welcome.termsOfService}
              </Link>
            </footer>
          </div>
        )}

        {/* ================= SCREEN 2: COUNTDOWN 3-2-1-MULAI ================= */}
        {screen === 'countdown' && (
          <div className="min-h-[70vh] flex flex-col items-center justify-center text-center">
            <div className={`text-sm font-bold uppercase tracking-widest mb-4 animate-screen-in ${mutedCls}`}>
              {activeTrick
                ? formatText(t.play.countdownTrick, { title: activeTrick.title[language] })
                : activeDuel
                  ? activeDuel.liveRoom
                    ? formatText(t.play.countdownRoom, {
                      code: activeDuel.liveRoom.code,
                      vs:
                        activeDuel.role === 'challenger'
                          ? ` · ${t.common.vs} ${activeDuel.liveRoom.creator_name}`
                          : activeDuel.liveRoom.opponent_name
                            ? ` · ${t.common.vs} ${activeDuel.liveRoom.opponent_name}`
                            : '',
                    })
                    : activeDuel.role === 'challenger'
                      ? formatText(t.play.countdownLegacyChallenge, {
                        name: activeDuel.opponent?.creatorName ?? t.play.countdownFriendFallback,
                      })
                      : t.play.countdownLegacyCreator
                  : t.play.countdownDefault}
            </div>
            <div
              key={String(countdownStep)}
              className={`text-7xl sm:text-9xl font-extrabold animate-countdown-pop tabular-nums ${countdownStep === 'GO' ? 'text-emerald-500' : 'text-indigo-600'
                }`}
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {countdownStep === 'GO' ? t.play.countdownGo : countdownStep}
            </div>
            <div className={`mt-6 text-xs font-semibold px-3.5 py-1.5 rounded-full border ${cardCls} ${mutedCls}`}>
              {t.difficulties[activeRun.difficulty].name} ·{' '}
              {getRunModeKey(activeRun.mode, activeTrick, activeDuel).replace(/_/g, ' ').toUpperCase()}
            </div>
          </div>
        )}

        {/* ================= SCREEN 3: LIVE GAMEPLAY ================= */}
        {screen === 'playing' && currentQ && (
          <div key="screen-playing" className="max-w-xl mx-auto pt-1 space-y-4 animate-screen-in">
            {/* Compact Hint Pill khusus Latihan Trik / Duel */}
            {activeTrick && (
              <div
                className={`px-3.5 py-2 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${darkMode
                  ? 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
                  : 'bg-indigo-50 border-indigo-200 text-indigo-700'
                  }`}
              >
                <span className="truncate">
                  {formatText(t.play.trickHintPill, { title: activeTrick.title[language] })}
                </span>
                <span className="shrink-0 tabular-nums">
                  {answeredCount}/{TRICK_DRILL_COUNT}
                </span>
              </div>
            )}

            {activeRun.mode === 'mistake_review' && currentQ.trickId && (
              <div
                data-testid="mistake-trick-hint"
                className={`px-3.5 py-2 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${darkMode
                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-200'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <Lightbulb className="w-3.5 h-3.5 shrink-0 text-amber-500" aria-hidden="true" />
                  <span className="truncate">
                    {MATH_TRICKS.find((item) => item.id === currentQ.trickId)?.title[language] ?? ''}
                  </span>
                </span>
                <button
                  type="button"
                  data-testid="mistake-view-trick-btn"
                  onClick={() => {
                    hapticNav();
                    clearActiveSessionTimers();
                    setDeepLinkTrickId(currentQ.trickId ?? null);
                    setScreen('learn');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-extrabold shrink-0 cursor-pointer"
                >
                  {t.mistakes.viewRelatedTrick}
                </button>
              </div>
            )}

            {activeDuel && (
              <div
                className={`px-3.5 py-2 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${darkMode
                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <Swords className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {activeDuel.liveRoom
                    ? `Room #${activeDuel.liveRoom.code} · ${activeDuel.role === 'challenger'
                      ? `${t.common.vs} ${activeDuel.liveRoom.creator_name}`
                      : activeDuel.liveRoom.opponent_name
                        ? `${t.common.vs} ${activeDuel.liveRoom.opponent_name}`
                        : t.play.duelTwinLabel
                    }`
                    : activeDuel.role === 'challenger'
                      ? formatText(t.play.duelTargetScore, {
                        name: activeDuel.opponent?.creatorName ?? '',
                        score: (activeDuel.opponent?.creatorScore ?? 0).toLocaleString(t.locale),
                      })
                      : formatText(t.play.duelCreatingLink, { count: activeDuel.targetValue })}
                </span>
                <span className="shrink-0 tabular-nums">
                  {activeDuel.duelMode === 'time'
                    ? formatText(t.play.duelAnsweredCount, { count: answeredCount })
                    : `${answeredCount}/${activeDuel.targetValue}`}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`px-2.5 py-1 rounded-xl text-xs font-extrabold ${darkMode
                    ? DIFFICULTY_META[activeRun.difficulty].badgeDark
                    : DIFFICULTY_META[activeRun.difficulty].badgeLight
                    }`}
                >
                  {t.difficulties[activeRun.difficulty].name}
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
                    {activeRun.targetCount > 0
                      ? formatText(t.play.questionProgress, {
                        current: answeredCount,
                        total: activeRun.targetCount,
                      })
                      : !isTimedRun
                        ? t.play.elapsedTime
                        : t.play.remainingTime}
                  </div>
                  <div
                    className={`text-lg font-extrabold tabular-nums leading-none ${isUrgentTimer ? 'text-rose-500 animate-urgent-pulse' : ''
                      }`}
                  >
                    {!isTimedRun
                      ? `${(elapsedMs / 1000).toFixed(1)}${t.common.secCompact}`
                      : `${(timeLeftMs / 1000).toFixed(1)}${t.common.secCompact}`}
                  </div>
                </div>

                <button
                  onClick={() => {
                    hapticNav();
                    void finishGame();
                  }}
                  className={`tactile-press px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${pillInactive}`}
                >
                  {t.common.finish}
                </button>
              </div>
            </div>

            <div className={`h-2 w-full rounded-full overflow-hidden ${darkMode ? 'bg-slate-800' : 'bg-slate-200'}`}>
              <div
                className={`h-full transition-all duration-100 rounded-full ${isUrgentTimer ? 'bg-rose-500' : 'bg-indigo-600'
                  }`}
                style={{
                  width:
                    activeRun.targetCount > 0
                      ? `${Math.min(100, (answeredCount / activeRun.targetCount) * 100)}%`
                      : activeRun.durationMs > 0
                        ? `${Math.max(0, (timeLeftMs / activeRun.durationMs) * 100)}%`
                        : '100%',
                }}
              />
            </div>

            {/* Question Card */}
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
              {floatingPts && (
                <div
                  key={floatingPts.id}
                  className="pointer-events-none absolute top-4 right-6 text-sm sm:text-base font-extrabold text-emerald-500 tabular-nums animate-float-score"
                >
                  +{floatingPts.value.toLocaleString(t.locale)}
                </div>
              )}

              <div className="flex items-center justify-between text-xs mb-3">
                <span className={`font-bold tabular-nums ${mutedCls}`}>
                  {prevLog ? (
                    prevLog.isCorrect ? (
                      <span className="text-emerald-500">
                        ✓ {prevLog.equation} = {prevLog.correctAnswer} (
                        {(prevLog.timeTakenMs / 1000).toFixed(2)}
                        {t.common.secCompact})
                      </span>
                    ) : (
                      <span className="text-rose-500">
                        ✕ {prevLog.equation} = {prevLog.correctAnswer} ({t.play.zeroPoints})
                      </span>
                    )
                  ) : (
                    t.play.typeNumberAutoNext
                  )}
                </span>
                {activeRun.mode !== 'zen_practice' &&
                  activeRun.mode !== 'trick_drill' &&
                  activeRun.mode !== 'mistake_review' && (
                    <span className="font-extrabold text-indigo-500 tabular-nums">
                      {liveScore.toLocaleString(t.locale)} {t.play.pointsAbbr}
                    </span>
                  )}
              </div>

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
                    {t.play.decimalNotice}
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
                  placeholder={isSkipCooldown ? t.play.cooldownPlaceholder : t.play.answerPlaceholder}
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
                  <span>{t.common.skip}</span>
                  <span className="text-[10px] opacity-75">{t.play.zeroPoints}</span>
                </button>
              </div>

              <div className={`text-center text-[11px] mt-3 ${mutedCls}`}>
                {t.play.pcShortcutPre} <strong>{t.play.pcShortcutKeyBackspace}</strong> {t.play.pcShortcutMid}{' '}
                <strong>{t.play.pcShortcutKeySpace}</strong> {t.play.pcShortcutPost}
              </div>
            </div>
          </div>
        )}

        {/* ================= SCREEN 4: RESULT & HEAD-TO-HEAD / SHARE LINK ================= */}
        {screen === 'result' && lastSummary && (
          <div key="screen-result" className="space-y-4">
            {/* BANNER KIRIM ULANG JIKA SINKRONISASI LIVE DUEL SEMPAT GAGAL */}
            {activeDuel?.liveRoom && liveResultRoom && liveResultSubmitError && (
              <div
                className={`stagger-1 rounded-3xl border-2 p-5 space-y-3 ${darkMode
                  ? 'bg-rose-500/10 border-rose-500/40 text-rose-100'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
                  }`}
                aria-live="polite"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-sm font-extrabold">
                    {formatText(t.result.liveSubmitFailedTitle, { code: liveResultRoom.code })}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      hapticNav();
                      void handleRetrySubmitLiveDuel();
                    }}
                    className="tactile-press px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
                  >
                    {t.result.retrySendScore}
                  </button>
                </div>
                <p className="text-xs opacity-90">{liveResultSubmitError}</p>
              </div>
            )}

            {/* KARTU KHUSUS HASIL DUEL TEMAN (LEGACY CHALLENGER HEAD-TO-HEAD) */}
            {!activeDuel?.liveRoom && activeDuel?.role === 'challenger' && activeDuel.opponent && (
              <div
                className={`stagger-1 rounded-3xl border-2 p-5 sm:p-6 text-center space-y-4 ${lastSummary.finalPureScore > activeDuel.opponent.creatorScore
                  ? darkMode
                    ? 'bg-emerald-500/10 border-emerald-500/50'
                    : 'bg-emerald-50 border-emerald-300'
                  : lastSummary.finalPureScore === activeDuel.opponent.creatorScore
                    ? darkMode
                      ? 'bg-amber-500/10 border-amber-500/50'
                      : 'bg-amber-50 border-amber-300'
                    : darkMode
                      ? 'bg-rose-500/10 border-rose-500/50'
                      : 'bg-rose-50 border-rose-300'
                  }`}
              >
                <div className="text-2xl sm:text-3xl font-extrabold">
                  {lastSummary.finalPureScore > activeDuel.opponent.creatorScore
                    ? t.result.legacyResultWin
                    : lastSummary.finalPureScore === activeDuel.opponent.creatorScore
                      ? t.result.legacyResultDraw
                      : t.result.legacyResultLose}
                </div>

                <div className="grid grid-cols-2 gap-3 text-left">
                  <div className={`p-3.5 rounded-2xl border ${cardCls}`}>
                    <div className={`text-[11px] font-bold ${mutedCls}`}>
                      {formatText(t.result.legacyYouCard, { name: displayProfileName })}
                    </div>
                    <div className="text-2xl font-extrabold text-indigo-500 tabular-nums mt-0.5">
                      {lastSummary.finalPureScore.toLocaleString(t.locale)}
                    </div>
                    <div className={`text-[11px] tabular-nums mt-1 ${mutedCls}`}>
                      {lastSummary.accuracyPct}% · {(lastSummary.avgTimePerQuestionMs / 1000).toFixed(2)}
                      {t.result.perQuestionSpeedUnit}
                    </div>
                  </div>
                  <div className={`p-3.5 rounded-2xl border ${cardCls}`}>
                    <div className={`text-[11px] font-bold ${mutedCls}`}>
                      {formatText(t.result.legacyOpponentCard, {
                        name: activeDuel.opponent.creatorName,
                      })}
                    </div>
                    <div className="text-2xl font-extrabold tabular-nums mt-0.5">
                      {activeDuel.opponent.creatorScore.toLocaleString(t.locale)}
                    </div>
                    <div className={`text-[11px] tabular-nums mt-1 ${mutedCls}`}>
                      {activeDuel.opponent.creatorAccuracy}% · {(activeDuel.opponent.creatorAvgMs / 1000).toFixed(2)}
                      {t.result.perQuestionSpeedUnit}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* KARTU KHUSUS BAGIKAN LINK TANTANGAN (LEGACY CREATOR) */}
            {generatedShareUrl && (
              <div
                className={`stagger-1 rounded-3xl border-2 p-5 sm:p-6 space-y-3 ${darkMode
                  ? 'bg-indigo-500/10 border-indigo-500/40'
                  : 'bg-indigo-50/80 border-indigo-300'
                  }`}
              >
                <div className="flex items-center gap-2 font-extrabold text-base text-indigo-600">
                  <Swords className="w-5 h-5" aria-hidden="true" /> {t.result.legacyShareTitle}
                </div>
                <p className={`text-xs leading-relaxed ${mutedCls}`}>
                  {formatText(t.result.legacyShareSub, {
                    score: lastSummary.finalPureScore.toLocaleString(t.locale),
                  })}
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    readOnly
                    aria-label={t.result.linkInputAria}
                    value={generatedShareUrl}
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                    className={`flex-1 px-3.5 py-2.5 rounded-xl border text-xs font-mono ${cardCls}`}
                  />
                  <button
                    onClick={() => {
                      hapticNav();
                      void handleCopyShareLink();
                    }}
                    className="tactile-press px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Copy className="w-4 h-4" aria-hidden="true" /> {t.common.copyLink}
                  </button>
                  <button
                    onClick={() => {
                      hapticNav();
                      void handleNativeShareLink();
                    }}
                    className={`tactile-press px-4 py-2.5 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer ${cardCls}`}
                  >
                    <Share2 className="w-4 h-4" aria-hidden="true" /> {t.common.share}
                  </button>
                </div>
              </div>
            )}

            {/* HERO RESULT CARD */}
            <div className={`stagger-1 rounded-3xl border p-6 text-center ${cardCls}`}>
              <div
                className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold mb-3 ${darkMode ? 'bg-indigo-500/20 text-indigo-300' : 'bg-indigo-100 text-indigo-700'
                  }`}
              >
                {activeTrick
                  ? formatText(t.result.modeBadgeTrick, { title: activeTrick.title[language] })
                  : `${t.difficulties[activeRun.difficulty].name} · ${getRunModeKey(
                    activeRun.mode,
                    activeTrick,
                    activeDuel
                  )
                    .replace(/_/g, ' ')
                    .toUpperCase()}`}
              </div>

              {activeRun.mode !== 'trick_drill' &&
                activeRun.mode !== 'zen_practice' &&
                activeRun.mode !== 'mistake_review' &&
                !(activeRun.mode === 'ranked_sprint' && lastLogs.length < activeRun.targetCount) ? (
                <>
                  <div className={`text-xs font-bold uppercase tracking-wider ${mutedCls}`}>
                    {t.result.pureScoreTitle}
                  </div>
                  <div
                    className="text-5xl sm:text-6xl font-extrabold text-indigo-600 my-1 tabular-nums"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {displayFinalScore.toLocaleString(t.locale)}
                  </div>
                </>
              ) : (
                <div
                  className={`text-3xl sm:text-4xl font-extrabold my-2 ${activeRun.mode === 'ranked_sprint' && lastLogs.length < activeRun.targetCount
                    ? 'text-amber-500'
                    : 'text-emerald-500'
                    }`}
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {activeRun.mode === 'ranked_sprint' && lastLogs.length < activeRun.targetCount
                    ? t.result.sprintCancelledTitle
                    : t.result.practiceFinishedTitle}
                </div>
              )}

              {lastSummary.accuracyPct < 75 &&
                activeRun.mode !== 'zen_practice' &&
                activeRun.mode !== 'trick_drill' &&
                activeRun.mode !== 'mistake_review' &&
                !(activeRun.mode === 'ranked_sprint' && lastLogs.length < activeRun.targetCount) && (
                  <div className="text-xs font-semibold text-rose-500 mt-1">
                    {t.result.antiSpamPenalty}
                  </div>
                )}

              {lastDailyAttemptResult && activeRun.mode === 'daily_challenge' && (
                <div
                  data-testid="daily-result-summary"
                  className={`mt-4 p-4 rounded-2xl border space-y-2 ${subCardCls}`}
                >
                  <div className="font-mono text-xl leading-tight tracking-wider">
                    {patternToEmojiRows(lastDailyAttemptResult.pattern).map((row, idx) => (
                      <div key={idx}>{row}</div>
                    ))}
                  </div>
                  {lastDailyAttemptResult.rank && lastDailyAttemptResult.totalPlayers ? (
                    <div className="text-xs font-bold text-indigo-500">
                      {formatText(t.dailyChallenge.rankLine, {
                        rank: lastDailyAttemptResult.rank,
                        total: lastDailyAttemptResult.totalPlayers,
                        pct: lastDailyAttemptResult.percentile ?? 100,
                      })}
                    </div>
                  ) : null}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                {lastSummary.questXpEarned > 0 &&
                  activeRun.mode !== 'friend_challenge' &&
                  !(activeRun.mode === 'ranked_sprint' && lastLogs.length < activeRun.targetCount) && (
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
                    {formatText(t.result.resultRightWrongSummary, {
                      correct: lastSummary.correctCount,
                      wrong: lastSummary.wrongOrSkippedCount,
                    })}
                  </div>
                </div>
                <div className={`stagger-3 p-3 rounded-2xl border ${subCardCls}`}>
                  <Clock className="w-4 h-4 mx-auto text-blue-500 mb-1" />
                  <div className="text-lg font-extrabold tabular-nums">
                    {(lastSummary.avgTimePerQuestionMs / 1000).toFixed(2)}
                    {t.common.secCompact}
                  </div>
                  <div className={`text-[11px] ${mutedCls}`}>{t.result.avgPerQuestion}</div>
                </div>
                <div className={`stagger-4 p-3 rounded-2xl border ${subCardCls}`}>
                  <Zap className="w-4 h-4 mx-auto text-violet-500 mb-1" />
                  <div className="text-lg font-extrabold tabular-nums">
                    {(lastSummary.totalTimeMs / 1000).toFixed(1)}
                    {t.common.secCompact}
                  </div>
                  <div className={`text-[11px] ${mutedCls}`}>{t.result.statTotalTime}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 mt-6">
                {activeRun.mode === 'daily_challenge' && lastDailyAttemptResult ? (
                  <button
                    type="button"
                    data-testid="result-share-daily-text-btn"
                    onClick={async () => {
                      hapticNav();
                      const res = await shareDailyAttemptText(lastDailyAttemptResult, language);
                      showToast(
                        res === 'shared' ? t.dailyChallenge.sharedToast : t.dailyChallenge.copiedToast
                      );
                    }}
                    className="tactile-press py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer border-b-4 border-emerald-800"
                  >
                    <Share2 className="w-4 h-4" aria-hidden="true" />
                    {t.dailyChallenge.shareTextBtn}
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      hapticNav();
                      handleReplayLastSession();
                    }}
                    className="tactile-press py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer border-b-4 border-indigo-800"
                  >
                    <RotateCcw className="w-4 h-4" />{' '}
                    {activeTrick
                      ? t.result.replayTrick
                      : activeDuel
                        ? t.result.newDuel
                        : activeRun.mode === 'mistake_review'
                          ? formatText(t.mistakes.startReviewBtn, { count: mistakes.length || 1 })
                          : t.result.playAgain}
                  </button>
                )}
                <button
                  onClick={() => {
                    hapticNav();
                    setScreen(
                      activeTrick || activeRun.mode === 'mistake_review'
                        ? 'learn'
                        : activeDuel
                          ? 'challenges'
                          : 'home'
                    );
                  }}
                  className={`tactile-press py-3.5 rounded-2xl font-bold text-sm border cursor-pointer ${pillInactive}`}
                >
                  {activeTrick || activeRun.mode === 'mistake_review'
                    ? t.result.toTrickLibrary
                    : activeDuel
                      ? t.result.toChallenges
                      : t.result.changeSettings}
                </button>
              </div>

              {/* Action bar v2.5.0: Bagikan Kartu PNG & Latih Soal yang Salah */}
              <div className="flex flex-wrap gap-2.5 mt-3">
                {activeRun.mode !== 'zen_practice' &&
                  activeRun.mode !== 'trick_drill' &&
                  activeRun.mode !== 'mistake_review' &&
                  !(activeRun.mode === 'ranked_sprint' && lastLogs.length < activeRun.targetCount) && (
                    <button
                      type="button"
                      data-testid="result-share-card-btn"
                      disabled={sharingResultCard}
                      onClick={async () => {
                        if (sharingResultCard) return;
                        hapticNav();
                        setSharingResultCard(true);
                        try {
                          const edition = getDailyEditionNumber(
                            lastDailyAttemptResult?.challengeDate ?? getWibDateKey()
                          );
                          const outcomeRes = await shareScoreCard({
                            variant:
                              activeRun.mode === 'daily_challenge' ? 'daily' : 'arena',
                            score: lastSummary.finalPureScore,
                            accuracyPct: lastSummary.accuracyPct,
                            totalTimeMs: lastSummary.totalTimeMs,
                            difficultyLabel:
                              activeRun.mode === 'daily_challenge'
                                ? 'Dasar → Insane'
                                : t.difficulties[activeRun.difficulty].name,
                            playerName: displayProfileName,
                            modeLabel:
                              activeRun.mode === 'daily_challenge'
                                ? formatText(t.dailyChallenge.modeLabel, { edition })
                                : t.modes[activeRun.mode] ?? activeRun.mode,
                            lang: language,
                            ...(lastDailyAttemptResult
                              ? {
                                dailyEdition: edition,
                                dailyDate: lastDailyAttemptResult.challengeDate,
                                dailyPattern: lastDailyAttemptResult.pattern,
                                dailyStreak: Math.max(
                                  1,
                                  lastDailyAttemptResult.streak ?? dailyStreak ?? 1
                                ),
                              }
                              : {}),
                          });
                          showToast(
                            outcomeRes === 'shared'
                              ? t.scoreCard.sharedToast
                              : t.scoreCard.downloadedToast
                          );
                        } catch {
                          showToast(t.scoreCard.failedToast);
                        } finally {
                          setSharingResultCard(false);
                        }
                      }}
                      className={`tactile-press flex-1 min-w-35 py-2.5 px-4 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${cardCls}`}
                    >
                      <ImageIcon className="w-4 h-4 text-indigo-500" aria-hidden="true" />
                      {sharingResultCard ? t.scoreCard.rendering : t.scoreCard.shareCardBtn}
                    </button>
                  )}

                {lastSummary.wrongOrSkippedCount > 0 && mistakes.length > 0 && (
                  <button
                    type="button"
                    data-testid="result-review-mistakes-btn"
                    onClick={() => {
                      hapticNav();
                      void handleStartMistakeReview();
                    }}
                    className="tactile-press flex-1 min-w-42.5 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Target className="w-4 h-4" aria-hidden="true" />
                    {formatText(t.mistakes.reviewBtn, { count: mistakes.length })}
                  </button>
                )}
              </div>
            </div>

            {/* SOFT-ASK NOTIFIKASI PINTAR (HANYA SETELAH SELESAI >= 1 GAME) */}
            {!softAskDismissedNow &&
              shouldShowNotifSoftAsk(
                Math.max(profile?.gamesPlayed ?? 0, recentSessions.length),
                notifSettings
              ) && (
                <div
                  data-testid="notif-soft-ask-card"
                  className={`stagger-2 rounded-3xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${darkMode
                    ? 'bg-indigo-500/10 border-indigo-500/30 text-slate-100'
                    : 'bg-indigo-50/70 border-indigo-200 text-slate-900'
                    }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                      <Bell className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="font-extrabold text-sm">{t.notifications.softAskTitle}</div>
                      <p className={`text-xs mt-0.5 leading-relaxed ${mutedCls}`}>
                        {t.notifications.softAskDesc}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      data-testid="notif-soft-ask-dismiss"
                      onClick={() => {
                        hapticNav();
                        dismissSoftAskPermanently();
                        setSoftAskDismissedNow(true);
                      }}
                      className={`tactile-press px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer ${pillInactive}`}
                    >
                      {t.notifications.softAskDismissBtn}
                    </button>
                    <button
                      type="button"
                      disabled={softAskBusy}
                      data-testid="notif-soft-ask-enable"
                      onClick={async () => {
                        hapticNav();
                        setSoftAskBusy(true);
                        try {
                          const res = await enableNotificationsWithPermission(
                            notifSettings,
                            language,
                            {
                              gamesPlayed: Math.max(
                                profile?.gamesPlayed ?? 0,
                                recentSessions.length
                              ),
                              questXp: profile?.questXp ?? 0,
                              recommendedTrickId: recommendedTrick.id,
                              recommendedTrickTitle: recommendedTrick.title[language],
                            },
                            currentDuelPlayerId
                          );
                          setNotifSettings(res.settings);
                          setInAppReminderVisible(shouldShowInAppReminderBanner(res.settings));
                          dismissSoftAskPermanently();
                          setSoftAskDismissedNow(true);
                          showToast(
                            res.denied
                              ? t.notifications.softAskBlockedToast
                              : t.notifications.softAskEnabledToast
                          );
                        } finally {
                          setSoftAskBusy(false);
                        }
                      }}
                      className="tactile-press px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
                    >
                      {t.notifications.softAskEnableBtn}
                    </button>
                  </div>
                </div>
              )}

            {/* Rincian Waktu Setiap Soal */}
            <div className={`stagger-2 rounded-3xl border p-5 ${cardCls}`}>
              <div className="font-bold text-sm mb-3 flex items-center justify-between">
                <span>
                  {formatText(t.result.questionBreakdownTitle, { count: lastLogs.length })}
                </span>
                <span className={`text-xs font-normal ${mutedCls}`}>{t.result.analyzedByAi}</span>
              </div>
              {lastLogs.length === 0 ? (
                <div className={`text-sm py-6 text-center ${mutedCls}`}>
                  {t.result.noQuestionsCompleted}
                </div>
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
                          {(log.timeTakenMs / 1000).toFixed(2)}
                          {t.common.secCompact}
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
                          {log.isCorrect ? `+${log.pointsEarned}` : `0 ${t.play.pointsAbbr}`}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= SCREEN 5: TAB BELAJAR (AI COACH + PERPUSTAKAAN TRIK) ================= */}
        {screen === 'learn' && (
          <LearnView
            darkMode={darkMode}
            sessions={recentSessions}
            mistakes={mistakes}
            initialTrickId={deepLinkTrickId}
            onConsumeInitialTrick={() => setDeepLinkTrickId(null)}
            onStartTrickDrill={handleStartTrickDrill}
            onStartMistakeReview={() => void handleStartMistakeReview()}
            onPracticeWeakOp={handlePracticeWeakOp}
            onGoToArena={() => setScreen('home')}
            onReplayTour={handleReplayTour}
          />
        )}

        {/* ================= SCREEN 6: TAB TANTANGAN (ADU LINK TEMAN + MISI) ================= */}
        {screen === 'challenges' && profile && (
          <ChallengesView
            darkMode={darkMode}
            isOnline={isOnline}
            initialSubTab={
              pendingChallenge || pendingLiveRoom ? 'duel' : claimableQuestCount > 0 ? 'quests' : 'duel'
            }
            profile={profile}
            myDuelPlayerId={currentDuelPlayerId}
            levelInfo={{ level: levelInfo.level, rankTitle }}
            questStates={questStates}
            wibCountdowns={wibCountdowns}
            pendingChallenge={pendingChallenge}
            activeDuelRoom={pendingLiveRoom}
            duelRoomHistory={duelRoomHistory}
            duelHistoryLoading={duelHistoryLoading}
            isCreatingRoom={isCreatingDuelRoom}
            onSelectDuelRoom={(room) => {
              if (room) {
                sessionStorage.setItem(PENDING_LIVE_ROOM_KEY, room.code);
              } else {
                sessionStorage.removeItem(PENDING_LIVE_ROOM_KEY);
              }
              setPendingLiveRoom(room);
            }}
            onDismissPending={() => {
              sessionStorage.removeItem(PENDING_CHALLENGE_KEY);
              setPendingChallenge(null);
            }}
            onClaimQuest={(id, type, xp) => void handleClaimQuest(id, type, xp)}
            onCreateLiveRoom={handleCreateLiveRoom}
            onStartDuelGame={handleStartDuelGame}
            onOpenCodeOrLink={(raw) => openChallengeInput(raw, { silentError: true })}
            onRefreshDuelHistory={() => void refreshDuelHistory()}
            onAcceptFriendDuel={handleAcceptFriendDuel}
            onToast={showToast}
          />
        )}

        {/* ================= SCREEN 7: TOP 10 GLOBAL LEADERBOARD ================= */}
        {screen === 'leaderboard' && (
          <div key="screen-leaderboard" className="space-y-4 animate-screen-in">
            <div className={`rounded-3xl border p-5 sm:p-6 ${cardCls}`}>
              <div className="mb-4">
                <h2 className="text-xl font-extrabold flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-500" /> {t.leaderboard.title}
                </h2>
                <p className={`text-xs mt-0.5 ${mutedCls}`}>{t.leaderboard.subtitle}</p>
              </div>

              <div className="space-y-2.5 mb-5">
                <div className="flex flex-wrap gap-1.5">
                  {LEADERBOARD_MODE_KEYS.map((modeKey) => (
                    <button
                      key={modeKey}
                      onClick={() => {
                        hapticNav();
                        setLbModeKey(modeKey);
                      }}
                      className={`tactile-press px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${lbModeKey === modeKey ? 'bg-indigo-600 text-white border-indigo-600' : pillInactive
                        }`}
                    >
                      {t.leaderboardModes[modeKey]}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(['easy', 'medium', 'hard', 'insane'] as Difficulty[]).map((d) => (
                    <button
                      key={d}
                      onClick={() => {
                        hapticNav();
                        setLbDifficulty(d);
                      }}
                      className={`tactile-press px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${lbDifficulty === d
                        ? darkMode
                          ? 'bg-white text-slate-900 border-white'
                          : 'bg-slate-900 text-white border-slate-900'
                        : pillInactive
                        }`}
                    >
                      {t.difficulties[d].name}
                    </button>
                  ))}
                </div>
              </div>

              {!isOnline ? (
                <div className={`py-10 text-center text-sm ${mutedCls}`}>
                  <CloudOff className="w-8 h-8 mx-auto mb-2 text-amber-500" />
                  {t.leaderboard.offlineNotice}
                </div>
              ) : lbLoading ? (
                <div className={`py-10 text-center text-sm animate-pulse ${mutedCls}`}>
                  {t.leaderboard.loading}
                </div>
              ) : lbEntries.length === 0 ? (
                <div className={`py-10 text-center text-sm ${mutedCls}`}>{t.leaderboard.empty}</div>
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
                              {formatText(t.leaderboard.rowMeta, {
                                acc: row.best_accuracy,
                                avg: (row.avg_speed_ms / 1000).toFixed(2),
                              })}
                            </div>
                          </div>
                        </div>
                        <div className="font-extrabold text-base text-indigo-600 tabular-nums shrink-0">
                          {row.best_pure_score.toLocaleString(t.locale)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= SCREEN 8: USER PROFILE, HISTORY & SETTINGS ================= */}
        {screen === 'profile' && profile && (
          <div key="screen-profile" className="space-y-4 animate-screen-in">
            {apkUpdateInfo?.hasUpdate && (
              <div
                data-testid="apk-update-banner"
                className={`rounded-2xl border-2 p-4 flex flex-wrap items-center justify-between gap-3 ${darkMode
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-100'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  }`}
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <Download className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold">
                      {formatText(t.apkUpdate.bannerTitle, {
                        version: apkUpdateInfo.latestVersion,
                      })}
                    </div>
                    <p className={`text-[11px] mt-0.5 line-clamp-2 ${mutedCls}`}>
                      {apkUpdateInfo.notesSummary || t.apkUpdate.bannerSubDefault}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={apkUpdateInfo.releaseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={hapticNav}
                    className="tactile-press px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                  >
                    {t.apkUpdate.updateNowBtn}
                  </a>
                  <button
                    type="button"
                    aria-label={t.apkUpdate.dismissAria}
                    onClick={() => {
                      hapticNav();
                      dismissApkUpdateVersion(apkUpdateInfo.latestVersion);
                      setApkUpdateInfo(null);
                    }}
                    className={`p-1.5 rounded-xl border cursor-pointer ${pillInactive}`}
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            <div className={`rounded-3xl border p-5 sm:p-6 ${cardCls}`}>
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <UserAvatar
                    src={profile.avatarUrl}
                    name={displayProfileName}
                    sizeClass="w-14 h-14 rounded-2xl"
                    textClass="text-2xl"
                  />
                  <div className="min-w-0">
                    <div className="font-extrabold text-lg truncate">{displayProfileName}</div>
                    <div className="text-xs font-bold text-indigo-500">
                      Lv.{levelInfo.level} · {rankTitle}
                    </div>
                    <p className={`text-xs mt-1 line-clamp-2 ${mutedCls}`}>{profile.bio}</p>
                  </div>
                </div>
                {!profile.userId && isOnline && (
                  <button
                    onClick={() => {
                      hapticNav();
                      void handleGoogleLoginClick();
                    }}
                    className="tactile-press px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    {t.profile.loginGoogleBtn}
                  </button>
                )}
              </div>

              <div className="mt-4">
                <div className="flex justify-between text-xs font-bold mb-1 tabular-nums">
                  <span>Quest XP: {profile.questXp.toLocaleString(t.locale)}</span>
                  <span className={mutedCls}>
                    {formatText(t.profile.levelProgressText, {
                      curr: levelInfo.currentLevelXp,
                      next: levelInfo.nextLevelXp,
                      nextLevel: levelInfo.level + 1,
                    })}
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
                  {
                    label: t.profile.statTotalScore,
                    val: profile.totalPureScore.toLocaleString(t.locale),
                  },
                  { label: t.profile.statGames, val: String(profile.gamesPlayed) },
                  { label: t.profile.statAccuracy, val: `${lifetimeAcc}%` },
                  {
                    label: t.profile.statFastest,
                    val: profile.fastestAnswerMs
                      ? `${(profile.fastestAnswerMs / 1000).toFixed(2)}${t.common.secCompact}`
                      : '—',
                  },
                ].map((st) => (
                  <div key={st.label} className={`p-3 rounded-2xl border text-center ${subCardCls}`}>
                    <div className="text-base font-extrabold tabular-nums">{st.val}</div>
                    <div className={`text-[11px] ${mutedCls}`}>{st.label}</div>
                  </div>
                ))}
              </div>
            </div>

            <DownloadApkCard darkMode={darkMode} />

            <StatsVisualCard sessions={recentSessions} dailyAttempts={dailyAttempts} />

            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'history', label: t.profile.tabHistory, icon: History },
                  { id: 'settings', label: t.profile.tabSettings, icon: Settings },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      hapticNav();
                      setProfileTab(tab.id);
                    }}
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
                <h3 className="font-extrabold text-sm mb-3">{t.profile.historyHeader}</h3>
                {recentSessions.length === 0 ? (
                  <div className={`text-sm py-8 text-center ${mutedCls}`}>{t.profile.historyEmpty}</div>
                ) : (
                  <div className={`divide-y ${divideListCls}`}>
                    {recentSessions.map((s) => (
                      <div key={s.id} className="py-3 flex items-center justify-between gap-2 text-xs sm:text-sm">
                        <div>
                          <div className="font-bold">
                            {t.difficulties[s.difficulty].name} · {s.modeKey.replace(/_/g, ' ').toUpperCase()}
                          </div>
                          <div className={`text-[11px] tabular-nums ${mutedCls}`}>
                            {formatText(t.profile.historyMeta, {
                              acc: s.accuracyPct,
                              avg: (s.avgSpeedMs / 1000).toFixed(2),
                              count: s.logs.length,
                            })}
                          </div>
                        </div>
                        <div className="text-right tabular-nums">
                          <div className="font-extrabold text-indigo-500">
                            {s.mode === 'zen_practice'
                              ? 'ZEN'
                              : s.mode === 'trick_drill'
                                ? t.profile.historyTrickTag
                                : `${s.pureScore.toLocaleString(t.locale)} ${t.play.pointsAbbr}`}
                          </div>
                          <div className={`text-[10px] ${mutedCls}`}>
                            {new Date(s.playedAt).toLocaleDateString(t.locale)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {profileTab === 'settings' && (
              <div key="tab-settings" className="space-y-4 animate-screen-in">
                <PreferencesCard onReplayTour={handleReplayTour} />

                <AudioHapticCard muted={muted} onToggleMuted={() => setMuted((m) => !m)} />

                <NotificationsCard
                  settings={notifSettings}
                  gamesPlayed={Math.max(profile?.gamesPlayed ?? 0, recentSessions.length)}
                  questXp={profile?.questXp ?? 0}
                  recommendedTrickId={recommendedTrick.id}
                  recommendedTrickTitle={recommendedTrick.title[language]}
                  playerId={currentDuelPlayerId}
                  isLoggedIn={Boolean(profile?.userId)}
                  onSettingsChange={(next) => {
                    setNotifSettings(next);
                    setInAppReminderVisible(shouldShowInAppReminderBanner(next));
                  }}
                  onToast={showToast}
                />

                <div className={`rounded-3xl border p-5 space-y-5 ${cardCls}`}>
                  <div className="space-y-3">
                    <h3 className="font-extrabold text-sm">{t.profile.editTitle}</h3>
                    <div>
                      <label className={`block text-xs font-semibold mb-1 ${mutedCls}`}>
                        {t.profile.usernameLabel}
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
                        {t.profile.bioLabel}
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
                      onClick={() => {
                        hapticNav();
                        void handleSaveProfile();
                      }}
                      className="tactile-press px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                    >
                      {t.common.saveChanges}
                    </button>
                  </div>

                  <div className={`pt-4 border-t space-y-2.5 ${dividerCls}`}>
                    <h3 className="font-extrabold text-sm">{t.profile.accountSectionTitle}</h3>
                    <div className="flex flex-wrap gap-2">
                      {profile.userId && (
                        <button
                          onClick={() => {
                            hapticNav();
                            void handleLogout();
                          }}
                          className={`tactile-press px-4 py-2.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${pillInactive}`}
                        >
                          <LogOut className="w-4 h-4" /> {t.profile.logoutBtn}
                        </button>
                      )}

                      <button
                        onClick={() => {
                          hapticNav();
                          void handleResetLocal();
                        }}
                        className={`tactile-press px-4 py-2.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${darkMode
                          ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                          : 'border-amber-300 bg-amber-50 text-amber-700'
                          }`}
                      >
                        <RotateCcw className="w-4 h-4" /> {t.profile.resetGuestBtn}
                      </button>

                      {profile.userId && (
                        <button
                          onClick={() => {
                            hapticNav();
                            void handleDeleteAccount();
                          }}
                          className={`tactile-press px-4 py-2.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${darkMode
                            ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                            : 'border-rose-300 bg-rose-50 text-rose-700'
                            }`}
                        >
                          <Trash2 className="w-4 h-4" /> {t.profile.deleteAccountBtn}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <ProfileFooter />
          </div>
        )}

        <QuickSetupModal
          isOpen={showQuickSetup}
          muted={muted}
          onToggleMuted={() => setMuted((m) => !m)}
          onContinueToTour={handleContinueFromQuickSetup}
          onSkip={handleSkipQuickSetup}
        />

        <OnboardingTour
          isOpen={isTourOpen}
          steps={tourSteps}
          labels={{
            skip: t.onboarding.tourSkip,
            back: t.onboarding.tourBack,
            next: t.onboarding.tourNext,
            finish: t.onboarding.tourFinish,
            stepOf: (current, total) =>
              formatText(t.onboarding.tourStepOf, { current, total }),
          }}
          onComplete={handleFinishTour}
          onSkip={handleSkipTour}
        />
      </main>
    </div>
  );
}
