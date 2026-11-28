import { useEffect, useState } from 'react';
import {
  Swords,
  Award,
  AlertTriangle,
  ChevronRight,
  Link2,
  Play,
  Sparkles,
  Users,
  X,
  Clock,
  Flame,
  RefreshCw,
} from 'lucide-react';
import {
  QUEST_DEFINITIONS,
  type LocalProfile,
  type LocalQuestState,
} from '../db/localDb';
import type { Difficulty } from '../engine/mathrushEngine';
import type { FriendChallengePayload } from '../engine/seededRng';
import type { DuelRoom, DuelRoomMode } from '../services/duelService';
import { isSupabaseConfigured } from '../lib/supabase';
import { DuelRoomView } from './DuelRoomView';
import { useAppPreferences } from '../i18n/AppPreferencesContext';
import { hapticNav } from '../services/hapticService';

interface ChallengesViewProps {
  darkMode: boolean;
  isOnline: boolean;
  initialSubTab?: 'duel' | 'quests';
  profile: LocalProfile;
  myDuelPlayerId: string;
  levelInfo: { level: number; rankTitle: string };
  questStates: Record<string, LocalQuestState>;
  wibCountdowns: {
    dailyHours: number;
    dailyMinutes: number;
    weeklyDays: number;
    weeklyHours: number;
    dailyText: string;
    weeklyText: string;
  };
  pendingChallenge: FriendChallengePayload | null;
  activeDuelRoom: DuelRoom | null;
  duelRoomHistory: DuelRoom[];
  duelHistoryLoading: boolean;
  isCreatingRoom: boolean;
  onDismissPending: () => void;
  onSelectDuelRoom: (room: DuelRoom | null) => void;
  onStartDuelGame: (room: DuelRoom) => void;
  onClaimQuest: (questId: string, type: 'daily' | 'weekly', xpReward: number) => void;
  onCreateLiveRoom: (mode: DuelRoomMode, difficulty: Difficulty, targetValue: number) => Promise<void>;
  onOpenCodeOrLink: (rawInput: string) => Promise<{ ok: boolean; errorMsg?: string }>;
  onRefreshDuelHistory: () => void;
  onAcceptFriendDuel: (payload: FriendChallengePayload) => void;
  onToast?: (msg: string) => void;
}

export function ChallengesView({
  darkMode: darkModeProp,
  isOnline,
  initialSubTab = 'duel',
  profile,
  myDuelPlayerId,
  levelInfo,
  questStates,
  wibCountdowns,
  pendingChallenge,
  activeDuelRoom,
  duelRoomHistory,
  duelHistoryLoading,
  isCreatingRoom,
  onDismissPending,
  onSelectDuelRoom,
  onStartDuelGame,
  onClaimQuest,
  onCreateLiveRoom,
  onOpenCodeOrLink,
  onRefreshDuelHistory,
  onAcceptFriendDuel,
  onToast,
}: ChallengesViewProps) {
  const { darkMode: ctxDark, t, formatText } = useAppPreferences();
  const darkMode = darkModeProp ?? ctxDark;

  const [subTab, setSubTab] = useState<'duel' | 'quests'>(initialSubTab);
  const [duelMode, setDuelMode] = useState<DuelRoomMode>('sprint');
  const [duelDiff, setDuelDiff] = useState<Difficulty>('medium');
  const [duelSprintCount, setDuelSprintCount] = useState<number>(10);
  const [duelTimeSec, setDuelTimeSec] = useState<number>(60);
  const [pasteInput, setPasteInput] = useState<string>('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [isOpeningPaste, setIsOpeningPaste] = useState<boolean>(false);

  useEffect(() => {
    if (pendingChallenge || activeDuelRoom) setSubTab('duel');
  }, [pendingChallenge, activeDuelRoom]);

  const cardCls = darkMode
    ? 'bg-slate-900 border-slate-800 shadow-none'
    : 'bg-white border-slate-200/90 shadow-xs';
  const subCardCls = darkMode
    ? 'bg-slate-950/60 border-slate-800'
    : 'bg-slate-50/90 border-slate-200/80';
  const mutedCls = darkMode ? 'text-slate-400' : 'text-slate-500';
  const pillInactive = darkMode
    ? 'bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-800'
    : 'bg-slate-100/90 text-slate-600 border-slate-200 hover:bg-slate-200/70';

  const getDiffLabel = (d: Difficulty) => t.difficulties[d]?.fullLabel ?? d;

  const formatRoomSpec = (room: DuelRoom): string => {
    const modeText =
      room.mode === 'time'
        ? `${t.modes.ranked_timed} · ${room.target_value} ${t.common.secWord}`
        : `${t.modes.ranked_sprint} · ${room.target_value} ${t.common.questionsWord}`;
    return `${modeText} · ${getDiffLabel(room.difficulty)}`;
  };

  const claimableCount = QUEST_DEFINITIONS.filter((q) => {
    const st = questStates[q.id];
    return (st?.progress ?? 0) >= q.target && !st?.claimedLocal;
  }).length;

  const handleJoinFromPaste = async () => {
    if (!pasteInput.trim()) {
      setPasteError(t.challenges.pasteRequiredError);
      return;
    }
    setPasteError(null);
    setIsOpeningPaste(true);
    try {
      const res = await onOpenCodeOrLink(pasteInput);
      if (res.ok) {
        setPasteInput('');
      } else {
        setPasteError(res.errorMsg ?? t.challenges.pasteInvalidError);
      }
    } finally {
      setIsOpeningPaste(false);
    }
  };

  const canUseLiveDuel = isOnline && isSupabaseConfigured;
  const displayName =
    profile.username === 'Tamu MathRush' ? t.common.guestProfileName : profile.username || t.common.guestProfileName;

  const dailyCountdownText = formatText(t.challenges.countdownDailyFormat, {
    h: wibCountdowns.dailyHours,
    m: wibCountdowns.dailyMinutes,
  });
  const weeklyCountdownText = formatText(t.challenges.countdownWeeklyFormat, {
    d: wibCountdowns.weeklyDays,
    h: wibCountdowns.weeklyHours,
  });

  return (
    <div key="screen-challenges" className="space-y-4 animate-screen-in">
      {/* Sub-Tab Switcher: Duel | Misi XP */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            hapticNav();
            setSubTab('duel');
          }}
          className={`tactile-press py-3 px-4 rounded-2xl text-xs sm:text-sm font-extrabold border flex items-center justify-center gap-2 cursor-pointer ${subTab === 'duel' ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : pillInactive
            }`}
        >
          <Swords className="w-4 h-4" aria-hidden="true" /> {t.challenges.tabDuel}
        </button>
        <button
          type="button"
          onClick={() => {
            hapticNav();
            setSubTab('quests');
          }}
          className={`relative tactile-press py-3 px-4 rounded-2xl text-xs sm:text-sm font-extrabold border flex items-center justify-center gap-2 cursor-pointer ${subTab === 'quests' ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : pillInactive
            }`}
        >
          <Award className="w-4 h-4" aria-hidden="true" /> {t.challenges.tabQuests}
          {claimableCount > 0 && (
            <span className="w-5 h-5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center animate-pulse">
              {claimableCount}
            </span>
          )}
        </button>
      </div>

      {/* ================= SUB-TAB 1: ADU LINK TEMAN (ROOM LIVE 1 VS 1) ================= */}
      {subTab === 'duel' && (
        <div key="sub-duel" className="space-y-4 animate-screen-in">
          {activeDuelRoom ? (
            <DuelRoomView
              initialRoom={activeDuelRoom}
              myPlayerId={myDuelPlayerId}
              myPlayerName={displayName}
              darkMode={darkMode}
              onStartPlay={(room) => onStartDuelGame(room)}
              onToast={onToast}
              onClose={() => {
                onSelectDuelRoom(null);
                onRefreshDuelHistory();
              }}
            />
          ) : (
            <>
              {/* Fallback: Kartu Tantangan Lama (Format Base64 Ghost Challenge) */}
              {pendingChallenge && (
                <div
                  className={`rounded-3xl border-2 p-5 sm:p-6 space-y-4 ${darkMode
                      ? 'bg-amber-500/10 border-amber-500/50'
                      : 'bg-amber-50/90 border-amber-300 shadow-sm'
                    }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-600">
                        <Swords className="w-4 h-4" aria-hidden="true" /> {t.challenges.incomingTitle}
                      </div>
                      <h3 className="text-lg sm:text-xl font-extrabold mt-1">
                        {formatText(t.challenges.incomingHeading, {
                          name: pendingChallenge.creatorName,
                        })}
                      </h3>
                      <p className={`text-xs mt-1 ${mutedCls}`}>
                        {formatText(t.challenges.incomingDesc, {
                          count: pendingChallenge.count,
                          diff: getDiffLabel(pendingChallenge.difficulty),
                        })}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        hapticNav();
                        onDismissPending();
                      }}
                      aria-label={t.challenges.closeIncomingAria}
                      className={`p-2 rounded-xl border cursor-pointer ${pillInactive}`}
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className={`p-3 rounded-2xl border text-center ${cardCls}`}>
                      <div className="text-base font-extrabold text-indigo-500 tabular-nums">
                        {pendingChallenge.creatorScore.toLocaleString(t.locale)}
                      </div>
                      <div className={`text-[11px] ${mutedCls}`}>{t.challenges.targetScore}</div>
                    </div>
                    <div className={`p-3 rounded-2xl border text-center ${cardCls}`}>
                      <div className="text-base font-extrabold tabular-nums">
                        {pendingChallenge.creatorAccuracy}%
                      </div>
                      <div className={`text-[11px] ${mutedCls}`}>{t.challenges.opponentAccuracy}</div>
                    </div>
                    <div className={`p-3 rounded-2xl border text-center ${cardCls}`}>
                      <div className="text-base font-extrabold tabular-nums">
                        {(pendingChallenge.creatorAvgMs / 1000).toFixed(2)}
                        {t.common.secCompact}
                      </div>
                      <div className={`text-[11px] ${mutedCls}`}>{t.challenges.opponentAvg}</div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      hapticNav();
                      onAcceptFriendDuel(pendingChallenge);
                    }}
                    className="tactile-press w-full py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer border-b-4 border-amber-700"
                  >
                    <Play className="w-4 h-4 fill-slate-950" aria-hidden="true" />{' '}
                    {t.challenges.acceptAndBeat}
                  </button>
                </div>
              )}

              {/* Buat Room Duel Baru */}
              <div className={`rounded-3xl border p-5 sm:p-6 space-y-5 ${cardCls}`}>
                <div>
                  <h2 className="text-xl font-extrabold flex items-center gap-2">
                    <Users className="w-5 h-5 text-indigo-500" aria-hidden="true" />{' '}
                    {t.challenges.createRoomTitle}
                  </h2>
                  <p className={`text-xs mt-1 leading-relaxed ${mutedCls}`}>
                    {t.challenges.createRoomDesc}
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <div className={`text-xs font-bold mb-2 ${mutedCls}`}>{t.challenges.step1Mode}</div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          hapticNav();
                          setDuelMode('sprint');
                        }}
                        className={`tactile-press py-2.5 px-3 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1.5 cursor-pointer ${duelMode === 'sprint'
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : pillInactive
                          }`}
                      >
                        <Flame className="w-3.5 h-3.5" aria-hidden="true" />{' '}
                        {t.challenges.duelModeSprint}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          hapticNav();
                          setDuelMode('time');
                        }}
                        className={`tactile-press py-2.5 px-3 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1.5 cursor-pointer ${duelMode === 'time'
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : pillInactive
                          }`}
                      >
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />{' '}
                        {t.challenges.duelModeTime}
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className={`text-xs font-bold mb-2 ${mutedCls}`}>
                      {duelMode === 'sprint' ? t.challenges.step2Sprint : t.challenges.step2Time}
                    </div>
                    {duelMode === 'sprint' ? (
                      <div className="flex flex-wrap gap-2">
                        {[10, 15, 25].map((cnt) => (
                          <button
                            type="button"
                            key={cnt}
                            onClick={() => {
                              hapticNav();
                              setDuelSprintCount(cnt);
                            }}
                            className={`tactile-press px-4 py-2 rounded-xl text-xs font-extrabold border tabular-nums cursor-pointer ${duelSprintCount === cnt
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                : pillInactive
                              }`}
                          >
                            {cnt} {t.common.questionsWord}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {[30, 60, 120].map((sec) => (
                          <button
                            type="button"
                            key={sec}
                            onClick={() => {
                              hapticNav();
                              setDuelTimeSec(sec);
                            }}
                            className={`tactile-press px-4 py-2 rounded-xl text-xs font-extrabold border tabular-nums cursor-pointer ${duelTimeSec === sec
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                : pillInactive
                              }`}
                          >
                            {sec} {t.common.secWord}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className={`text-xs font-bold mb-2 ${mutedCls}`}>{t.challenges.step3Diff}</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(['easy', 'medium', 'hard', 'insane'] as Difficulty[]).map((d) => (
                        <button
                          type="button"
                          key={d}
                          onClick={() => {
                            hapticNav();
                            setDuelDiff(d);
                          }}
                          className={`tactile-press py-2.5 px-3 rounded-xl text-xs font-extrabold border cursor-pointer ${duelDiff === d
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                              : pillInactive
                            }`}
                        >
                          {getDiffLabel(d)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {!canUseLiveDuel && (
                  <div
                    className={`p-3 rounded-2xl text-xs font-semibold ${darkMode ? 'bg-amber-500/10 text-amber-300' : 'bg-amber-50 text-amber-800'
                      }`}
                  >
                    {!isSupabaseConfigured
                      ? t.challenges.supabaseMissing
                      : t.challenges.offlineRoomNotice}
                  </div>
                )}

                <button
                  type="button"
                  disabled={!canUseLiveDuel || isCreatingRoom}
                  onClick={() => {
                    hapticNav();
                    void onCreateLiveRoom(
                      duelMode,
                      duelDiff,
                      duelMode === 'sprint' ? duelSprintCount : duelTimeSec
                    );
                  }}
                  className="tactile-press w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer border-b-4 border-indigo-800 shadow-md shadow-indigo-600/20"
                >
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  {isCreatingRoom
                    ? t.challenges.creatingRoomBtn
                    : formatText(t.challenges.createRoomBtn, {
                      spec:
                        duelMode === 'sprint'
                          ? `${duelSprintCount} ${t.common.questionsWord}`
                          : `${duelTimeSec} ${t.common.secWord}`,
                    })}
                </button>

                <div className={`text-[11px] text-center ${mutedCls}`}>
                  {t.challenges.fairPlayNote}
                </div>
              </div>

              {/* Tempel Link / Kode Room dari Teman */}
              <div className={`rounded-3xl border p-5 sm:p-6 space-y-3 ${cardCls}`}>
                <h3 className="font-extrabold text-sm flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-indigo-500" aria-hidden="true" />{' '}
                  {t.challenges.pasteSectionTitle}
                </h3>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    aria-label={t.challenges.pasteAria}
                    value={pasteInput}
                    onChange={(e) => {
                      setPasteInput(e.target.value);
                      if (pasteError) setPasteError(null);
                    }}
                    placeholder={t.challenges.pastePlaceholder}
                    className={`flex-1 px-4 py-2.5 rounded-xl border text-xs sm:text-sm outline-none ${cardCls}`}
                  />
                  <button
                    type="button"
                    disabled={isOpeningPaste}
                    onClick={() => {
                      hapticNav();
                      void handleJoinFromPaste();
                    }}
                    className="tactile-press px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-extrabold shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {isOpeningPaste ? t.common.loading : t.challenges.openDuelBtn}
                  </button>
                </div>
                {pasteError && <div className="text-xs font-bold text-rose-500">{pasteError}</div>}
              </div>

              {/* Riwayat Room Duel Aktif & Selesai */}
              {canUseLiveDuel && (
                <div className={`rounded-3xl border p-5 sm:p-6 space-y-3 ${cardCls}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-extrabold text-sm">{t.challenges.historyTitle}</h3>
                      <p className={`text-[11px] ${mutedCls}`}>{t.challenges.historySub}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        hapticNav();
                        onRefreshDuelHistory();
                      }}
                      disabled={duelHistoryLoading}
                      className={`tactile-press px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${pillInactive}`}
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${duelHistoryLoading ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      {t.common.refresh}
                    </button>
                  </div>

                  {duelHistoryLoading && duelRoomHistory.length === 0 ? (
                    <div className={`py-5 text-center text-xs ${mutedCls}`}>
                      {t.challenges.historyLoading}
                    </div>
                  ) : duelRoomHistory.length === 0 ? (
                    <div className={`py-5 text-center text-xs ${mutedCls}`}>
                      {t.challenges.historyEmpty}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {duelRoomHistory.map((room) => {
                        const isCreator = room.creator_id === myDuelPlayerId;
                        const myStatus = isCreator ? room.creator_status : room.opponent_status;
                        const myScore = isCreator ? room.creator_score : room.opponent_score;
                        const oppStatus = isCreator ? room.opponent_status : room.creator_status;
                        const oppScore = isCreator ? room.opponent_score : room.creator_score;
                        const oppName = isCreator
                          ? room.opponent_name ?? t.challenges.waitingFriend
                          : room.creator_name;

                        let badgeText = t.duelRoom.notFinishedYet;
                        let badgeCls = darkMode
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'bg-amber-100 text-amber-800';

                        if (myStatus !== 'finished') {
                          badgeText =
                            myStatus === 'playing'
                              ? t.challenges.statusInProgress
                              : t.challenges.statusNotStarted;
                          badgeCls = darkMode
                            ? 'bg-indigo-500/20 text-indigo-300'
                            : 'bg-indigo-100 text-indigo-700';
                        } else if (oppStatus === 'finished' && myScore !== null && oppScore !== null) {
                          if (myScore > oppScore) {
                            badgeText = formatText(t.challenges.badgeWin, {
                              my: myScore.toLocaleString(t.locale),
                              opp: oppScore.toLocaleString(t.locale),
                            });
                            badgeCls = darkMode
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-emerald-100 text-emerald-700';
                          } else if (myScore < oppScore) {
                            badgeText = formatText(t.challenges.badgeLose, {
                              my: myScore.toLocaleString(t.locale),
                              opp: oppScore.toLocaleString(t.locale),
                            });
                            badgeCls = darkMode
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-rose-100 text-rose-700';
                          } else {
                            badgeText = formatText(t.challenges.badgeDraw, {
                              my: myScore.toLocaleString(t.locale),
                            });
                            badgeCls = darkMode
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-amber-100 text-amber-800';
                          }
                        } else {
                          badgeText =
                            oppStatus === 'playing'
                              ? formatText(t.challenges.badgeOppPlaying, {
                                my: (myScore ?? 0).toLocaleString(t.locale),
                              })
                              : formatText(t.challenges.badgeOppPending, {
                                my: (myScore ?? 0).toLocaleString(t.locale),
                              });
                        }

                        return (
                          <button
                            type="button"
                            key={room.id}
                            onClick={() => {
                              hapticNav();
                              onSelectDuelRoom(room);
                            }}
                            className={`tactile-press w-full p-3.5 rounded-2xl border text-left flex flex-wrap items-center justify-between gap-2 cursor-pointer ${subCardCls}`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold">
                                <span className="font-mono text-indigo-500">#{room.code}</span>
                                <span className="truncate">
                                  {t.common.vs} {oppName}
                                </span>
                              </div>
                              <div className={`text-[11px] mt-0.5 ${mutedCls}`}>
                                {formatRoomSpec(room)}
                              </div>
                            </div>
                            <span
                              className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold tabular-nums ${badgeCls}`}
                            >
                              {badgeText}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ================= SUB-TAB 2: MISI HARIAN & MINGGUAN ================= */}
      {subTab === 'quests' && (
        <div key="sub-quests" className={`rounded-3xl border p-5 sm:p-6 animate-screen-in ${cardCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-xl font-extrabold flex items-center gap-2">
                <Award className="w-5 h-5 text-indigo-500" aria-hidden="true" />{' '}
                {t.challenges.questsTitle}
              </h2>
              <p className={`text-xs mt-0.5 ${mutedCls}`}>{t.challenges.questsSub}</p>
            </div>
            <div
              className={`px-3.5 py-2 rounded-2xl border text-xs font-extrabold tabular-nums ${darkMode
                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                  : 'bg-amber-50 border-amber-200 text-amber-700'
                }`}
            >
              Lv.{levelInfo.level} · {profile.questXp.toLocaleString(t.locale)} XP
            </div>
          </div>

          {profile.clockTampered && (
            <div
              className={`p-3.5 rounded-2xl mb-5 text-xs font-bold flex items-center gap-2 ${darkMode ? 'bg-rose-500/20 text-rose-300' : 'bg-rose-100 text-rose-700'
                }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              {t.challenges.clockTamperedWarning}
            </div>
          )}

          <div className="space-y-6">
            {(['daily', 'weekly'] as const).map((qType) => (
              <div key={qType}>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="font-extrabold text-sm">
                    {qType === 'daily' ? t.challenges.dailyHeader : t.challenges.weeklyHeader}
                  </h3>
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-full tabular-nums shrink-0 ${darkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
                      }`}
                  >
                    {formatText(t.challenges.resetCountdownPill, {
                      time: qType === 'daily' ? dailyCountdownText : weeklyCountdownText,
                    })}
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
                            <div className="font-bold text-sm">{t.quests[q.id]}</div>
                            <div className={`text-xs font-semibold mt-0.5 tabular-nums ${mutedCls}`}>
                              {formatText(t.challenges.questProgressText, {
                                progress: progress.toLocaleString(t.locale),
                                target: q.target.toLocaleString(t.locale),
                                xp: q.xpReward,
                              })}
                            </div>
                          </div>
                          {claimed ? (
                            <span
                              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 ${darkMode
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-emerald-100 text-emerald-700'
                                }`}
                            >
                              {t.challenges.questClaimedBadge}
                            </span>
                          ) : ready ? (
                            <button
                              type="button"
                              onClick={() => onClaimQuest(q.id, q.type, q.xpReward)}
                              disabled={profile.clockTampered}
                              className="tactile-press px-4 py-2 rounded-xl text-xs font-extrabold bg-amber-500 hover:bg-amber-600 text-slate-950 shrink-0 cursor-pointer disabled:opacity-50 shadow-xs"
                            >
                              {formatText(t.challenges.questClaimBtn, { xp: q.xpReward })}
                            </button>
                          ) : (
                            <ChevronRight className={`w-4 h-4 shrink-0 ${mutedCls}`} aria-hidden="true" />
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
      )}
    </div>
  );
}
