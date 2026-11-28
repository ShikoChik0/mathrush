import { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import {
  buildDuelShareUrl,
  formatDuelError,
  getDuelRoom,
  joinOrStartDuel,
  subscribeDuelRoom,
  type DuelPlayerStatus,
  type DuelRoom,
} from '../services/duelService';
import { useAppPreferences } from '../i18n/AppPreferencesContext';
import type { TranslationDictionary } from '../i18n/id';
import { hapticNav, hapticSuccess } from '../services/hapticService';
import { shareScoreCard } from '../services/scoreCardService';

interface DuelRoomViewProps {
  initialRoom: DuelRoom;
  myPlayerId: string;
  myPlayerName: string;
  darkMode?: boolean;
  onStartPlay: (room: DuelRoom) => void;
  onRoomUpdated?: (room: DuelRoom) => void;
  onToast?: (msg: string) => void;
  onClose: () => void;
}

function getDifficultyLabel(rawDiff: string, t: TranslationDictionary): string {
  const key = rawDiff.toLowerCase();
  if (key === 'basic' || key === 'easy' || key === 'mudah') return t.difficulties.easy.fullLabel;
  if (key === 'medium' || key === 'sedang') return t.difficulties.medium.fullLabel;
  if (key === 'hard' || key === 'sulit') return t.difficulties.hard.fullLabel;
  if (key === 'insane') return t.difficulties.insane.fullLabel;
  return rawDiff;
}

function formatDurationMs(ms: number | null, t: TranslationDictionary): string {
  if (ms === null || ms < 0) return '-';
  const totalSec = ms / 1000;
  if (totalSec < 60) return `${totalSec.toFixed(1)} ${t.common.secShort}`;
  const mins = Math.floor(totalSec / 60);
  const remSec = (totalSec % 60).toFixed(0).padStart(2, '0');
  return `${mins}m ${remSec}${t.common.secCompact}`;
}

function getStatusBadge(
  status: DuelPlayerStatus,
  hasPlayer: boolean,
  darkMode: boolean,
  t: TranslationDictionary
) {
  if (!hasPlayer) {
    return {
      text: t.duelRoom.statusWaitingOpponent,
      cls: darkMode
        ? 'bg-slate-800 text-slate-400 border-slate-700'
        : 'bg-slate-100 text-slate-500 border-slate-200',
      pulse: false,
    };
  }
  if (status === 'finished') {
    return {
      text: t.duelRoom.statusFinished,
      cls: darkMode
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200',
      pulse: false,
    };
  }
  if (status === 'playing') {
    return {
      text: t.duelRoom.statusPlaying,
      cls: darkMode
        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
        : 'bg-amber-50 text-amber-700 border-amber-200',
      pulse: true,
    };
  }
  return {
    text: t.duelRoom.statusNotStarted,
    cls: darkMode
      ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
      : 'bg-indigo-50 text-indigo-700 border-indigo-200',
    pulse: false,
  };
}

export function DuelRoomView({
  initialRoom,
  myPlayerId,
  myPlayerName,
  darkMode: darkModeProp,
  onStartPlay,
  onRoomUpdated,
  onToast,
  onClose,
}: DuelRoomViewProps) {
  const { language, darkMode: ctxDark, t, formatText } = useAppPreferences();
  const darkMode = darkModeProp ?? ctxDark;

  const [room, setRoom] = useState<DuelRoom>(initialRoom);
  const [copied, setCopied] = useState(false);
  const [joining, setJoining] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [sharingCard, setSharingCard] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sinkronkan jika parent mengirim data room terbaru (misal selesai submit skor)
  useEffect(() => {
    setRoom(initialRoom);
  }, [initialRoom]);

  const bothFinished =
    room.creator_status === 'finished' && room.opponent_status === 'finished';

  // Berlangganan Supabase Realtime + polling cadangan agar status & skor lawan langsung masuk
  useEffect(() => {
    let active = true;
    const syncLatest = async () => {
      try {
        const latest = await getDuelRoom(room.code);
        if (active && latest) {
          setRoom(latest);
          onRoomUpdated?.(latest);
        }
      } catch {
        // Abaikan error sementara saat polling latar belakang
      }
    };

    void syncLatest();
    if (bothFinished) return () => { active = false; };

    const unsubscribe = subscribeDuelRoom(room.code, (updatedRoom) => {
      if (!active) return;
      setRoom(updatedRoom);
      onRoomUpdated?.(updatedRoom);
    });

    const fallbackPoll = setInterval(() => {
      void syncLatest();
    }, 10000);

    return () => {
      active = false;
      unsubscribe();
      clearInterval(fallbackPoll);
    };
  }, [room.code, bothFinished, onRoomUpdated]);

  const shareUrl = useMemo(() => buildDuelShareUrl(room.code), [room.code]);

  const isCreator = room.creator_id === myPlayerId;
  const isOpponent = room.opponent_id === myPlayerId;
  const isSpectator = !isCreator && !isOpponent && room.opponent_id !== null;

  const leftPlayer = isOpponent
    ? {
        label: t.duelRoom.youLabel,
        name: room.opponent_name ?? myPlayerName,
        status: room.opponent_status,
        score: room.opponent_score,
        correct: room.opponent_correct,
        timeMs: room.opponent_time_ms,
        joined: true,
      }
    : {
        label: isCreator ? t.duelRoom.youCreatorLabel : t.duelRoom.creatorLabel,
        name: room.creator_name,
        status: room.creator_status,
        score: room.creator_score,
        correct: room.creator_correct,
        timeMs: room.creator_time_ms,
        joined: true,
      };

  const rightPlayer = isOpponent
    ? {
        label: t.duelRoom.opponentCreatorLabel,
        name: room.creator_name,
        status: room.creator_status,
        score: room.creator_score,
        correct: room.creator_correct,
        timeMs: room.creator_time_ms,
        joined: true,
      }
    : {
        label: isCreator ? t.duelRoom.opponentLabel : t.duelRoom.challengerLabel,
        name: room.opponent_name ?? t.duelRoom.waitingFriendDots,
        status: room.opponent_status,
        score: room.opponent_score,
        correct: room.opponent_correct,
        timeMs: room.opponent_time_ms,
        joined: room.opponent_id !== null,
      };

  const myStatus: DuelPlayerStatus = isCreator
    ? room.creator_status
    : isOpponent
      ? room.opponent_status
      : 'waiting';

  const showResultScreen = myStatus === 'finished' || isSpectator;

  const leftScore = leftPlayer.score ?? 0;
  const rightScore = rightPlayer.score ?? 0;
  const leftCorrect = leftPlayer.correct ?? 0;
  const rightCorrect = rightPlayer.correct ?? 0;
  const leftTime = leftPlayer.timeMs ?? Number.MAX_SAFE_INTEGER;
  const rightTime = rightPlayer.timeMs ?? Number.MAX_SAFE_INTEGER;

  const winHapticRoomRef = useRef<string | null>(null);

  // Penentuan pemenang (Skor > Benar > Waktu tercepat)
  const outcome = useMemo<'win' | 'lose' | 'draw' | null>(() => {
    if (!bothFinished) return null;
    if (leftScore !== rightScore) return leftScore > rightScore ? 'win' : 'lose';
    if (leftCorrect !== rightCorrect) return leftCorrect > rightCorrect ? 'win' : 'lose';
    if (leftTime !== rightTime) return leftTime < rightTime ? 'win' : 'lose';
    return 'draw';
  }, [bothFinished, leftScore, rightScore, leftCorrect, rightCorrect, leftTime, rightTime]);

  useEffect(() => {
    if (bothFinished && !isSpectator && outcome === 'win' && winHapticRoomRef.current !== room.code) {
      winHapticRoomRef.current = room.code;
      hapticSuccess();
    }
  }, [bothFinished, isSpectator, outcome, room.code]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMsg(t.duelRoom.copyFailed);
    }
  };

  const handleShareNative = async () => {
    const modeDesc =
      room.mode === 'sprint'
        ? formatText(t.duelRoom.shareModeSprint, { count: room.target_value })
        : formatText(t.duelRoom.shareModeTime, { sec: room.target_value });
    const diffDesc = getDifficultyLabel(room.difficulty, t);

    const shareTitle = t.duelRoom.shareTitle;
    const shareText = formatText(t.duelRoom.shareText, { mode: modeDesc, diff: diffDesc });

    // 1. Di dalam APK Android -> Buka Native Share Sheet
    if (Capacitor.isNativePlatform()) {
      try {
        await Share.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
          dialogTitle: t.duelRoom.shareDialogTitle,
        });
        return;
      } catch {
        return;
      }
    }

    // 2. Di Browser HP -> Web Share API
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        return;
      }
    }

    // 3. Fallback Browser PC -> Salin Link
    void handleCopyLink();
  };

  const handleShareDuelCard = async () => {
    if (sharingCard) return;
    hapticNav();
    setSharingCard(true);
    try {
      const outcomeRes = await shareScoreCard({
        variant: outcome === 'win' ? 'duel_win' : 'duel_finish',
        score: leftPlayer.score ?? 0,
        accuracyPct:
          room.mode === 'sprint'
            ? Math.round(((leftPlayer.correct ?? 0) / Math.max(1, room.target_value)) * 100)
            : 100,
        totalTimeMs: leftPlayer.timeMs ?? 1000,
        difficultyLabel: getDifficultyLabel(room.difficulty, t),
        playerName: leftPlayer.name,
        modeLabel: `Room #${room.code}`,
        lang: language,
        duelCode: room.code,
        duelOpponentName: rightPlayer.name,
        ...(room.mode === 'time'
          ? {
              stat1Override: {
                label: t.common.correctWord,
                value: String(leftPlayer.correct ?? 0),
              },
            }
          : {}),
      });
      onToast?.(outcomeRes === 'shared' ? t.scoreCard.sharedToast : t.scoreCard.downloadedToast);
    } catch {
      onToast?.(t.scoreCard.failedToast);
    } finally {
      setSharingCard(false);
    }
  };

  const handleManualRefresh = async () => {
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const latest = await getDuelRoom(room.code);
      if (latest) {
        setRoom(latest);
        onRoomUpdated?.(latest);
      }
    } catch (err) {
      setErrorMsg(formatDuelError(err, t.duelRoom.refreshFailedFallback, language));
    } finally {
      setRefreshing(false);
    }
  };

  const handleStartDuel = async () => {
    setJoining(true);
    setErrorMsg(null);
    try {
      const updated = await joinOrStartDuel(room.code, myPlayerId, myPlayerName);
      setRoom(updated);
      onRoomUpdated?.(updated);
      onStartPlay(updated);
    } catch (err) {
      setErrorMsg(formatDuelError(err, t.duelRoom.startFailedFallback, language));
    } finally {
      setJoining(false);
    }
  };

  const cardBg = darkMode
    ? 'border-slate-800 bg-slate-900/90 text-white'
    : 'border-slate-200 bg-white text-slate-900';
  const subCardBg = darkMode
    ? 'border-slate-800 bg-slate-950/60'
    : 'border-slate-200/80 bg-slate-50';
  const mutedText = darkMode ? 'text-slate-400' : 'text-slate-500';

  const leftBadge = getStatusBadge(leftPlayer.status, leftPlayer.joined, darkMode, t);
  const rightBadge = getStatusBadge(rightPlayer.status, rightPlayer.joined, darkMode, t);

  const modeLabel =
    room.mode === 'sprint'
      ? formatText(t.duelRoom.specSprint, { count: room.target_value })
      : formatText(t.duelRoom.specTime, { sec: room.target_value });
  const diffLabel = getDifficultyLabel(room.difficulty, t);

  return (
    <div className={`rounded-2xl border p-5 shadow-sm ${cardBg}`}>
      {/* Header Room */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600/15 px-2.5 py-1 text-xs font-bold text-indigo-400">
              <span className="h-2 w-2 rounded-full bg-indigo-500" aria-hidden="true" />
              Room #{room.code}
            </span>
            <span className={`text-xs font-medium ${mutedText}`}>
              {modeLabel} • {diffLabel}
            </span>
          </div>
          <h2 className="mt-2 text-lg font-extrabold tracking-tight">
            {showResultScreen ? t.duelRoom.titleResult : t.duelRoom.titleLobby}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              hapticNav();
              void handleManualRefresh();
            }}
            disabled={refreshing}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              darkMode
                ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {refreshing ? t.common.refreshing : t.common.refresh}
          </button>
          <button
            type="button"
            onClick={() => {
              hapticNav();
              onClose();
            }}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              darkMode
                ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                : 'border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.common.back}
          </button>
        </div>
      </div>

      {/* Banner Hasil */}
      {showResultScreen && (
        <div
          aria-live="polite"
          className={`mt-4 rounded-2xl border p-4 text-center ${
            !bothFinished
              ? darkMode
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                : 'border-amber-200 bg-amber-50 text-amber-800'
              : outcome === 'win'
                ? darkMode
                  ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : outcome === 'lose'
                  ? darkMode
                    ? 'border-rose-500/35 bg-rose-500/15 text-rose-200'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                  : darkMode
                    ? 'border-indigo-500/35 bg-indigo-500/15 text-indigo-200'
                    : 'border-indigo-200 bg-indigo-50 text-indigo-800'
          }`}
        >
          {!bothFinished ? (
            <>
              <div className="flex items-center justify-center gap-2 text-sm font-bold">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-amber-400" aria-hidden="true" />
                <span>{t.duelRoom.bannerWaitingTitle}</span>
              </div>
              <p className="mt-1 text-xs opacity-85">{t.duelRoom.bannerWaitingDesc}</p>
            </>
          ) : isSpectator ? (
            <p className="text-sm font-extrabold">{t.duelRoom.bannerSpectatorTitle}</p>
          ) : outcome === 'win' ? (
            <>
              <p className="text-base font-extrabold">{t.duelRoom.bannerWinTitle}</p>
              <p className="mt-0.5 text-xs opacity-85">
                {formatText(t.duelRoom.bannerWinDesc, { name: rightPlayer.name })}
              </p>
            </>
          ) : outcome === 'lose' ? (
            <>
              <p className="text-base font-extrabold">
                {formatText(t.duelRoom.bannerLoseTitle, { name: rightPlayer.name })}
              </p>
              <p className="mt-0.5 text-xs opacity-85">{t.duelRoom.bannerLoseDesc}</p>
            </>
          ) : (
            <>
              <p className="text-base font-extrabold">{t.duelRoom.bannerDrawTitle}</p>
              <p className="mt-0.5 text-xs opacity-85">{t.duelRoom.bannerDrawDesc}</p>
            </>
          )}

          {bothFinished && !isSpectator && (
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                data-testid="duel-share-card-btn"
                disabled={sharingCard}
                onClick={() => void handleShareDuelCard()}
                className="tactile-press rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 px-4 py-2 text-xs font-extrabold text-white shadow-xs cursor-pointer"
              >
                {sharingCard ? t.scoreCard.rendering : t.scoreCard.shareCardBtn}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Kotak Bagikan Link */}
      {(!showResultScreen || !bothFinished) && (
        <div className={`mt-4 rounded-xl border p-3.5 ${subCardBg}`}>
          <p className={`text-xs font-semibold ${mutedText}`}>{t.duelRoom.shareBoxPrompt}</p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              readOnly
              aria-label={t.duelRoom.shareBoxAria}
              value={shareUrl}
              onFocus={(e) => e.currentTarget.select()}
              className={`w-full rounded-xl border px-3 py-2 font-mono text-xs outline-none ${
                darkMode
                  ? 'border-slate-700 bg-slate-900 text-indigo-300'
                  : 'border-slate-300 bg-white text-indigo-700'
              }`}
            />
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => {
                  hapticNav();
                  void handleCopyLink();
                }}
                className="flex-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-indigo-500 active:scale-[0.98] sm:flex-none cursor-pointer"
              >
                {copied ? t.common.copied : t.common.copyLink}
              </button>
              <button
                type="button"
                onClick={() => {
                  hapticNav();
                  void handleShareNative();
                }}
                className={`flex-1 rounded-xl border px-3.5 py-2 text-xs font-bold transition sm:flex-none cursor-pointer ${
                  darkMode
                    ? 'border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                }`}
              >
                {t.common.share}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Kartu Head-to-Head (1 vs 1) */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2" aria-live="polite">
        {/* Kartu Kiri */}
        <div className={`rounded-2xl border p-4 ${subCardBg}`}>
          <div className="flex items-center justify-between gap-2">
            <span className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>
              {leftPlayer.label}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${leftBadge.cls}`}
            >
              {leftBadge.pulse && (
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" aria-hidden="true" />
              )}
              {leftBadge.text}
            </span>
          </div>
          <p className="mt-1.5 truncate text-base font-extrabold">{leftPlayer.name}</p>

          <div className="mt-4 border-t border-slate-500/15 pt-3">
            {leftPlayer.status === 'finished' ? (
              <>
                <p className={`text-[11px] font-medium ${mutedText}`}>{t.duelRoom.finalScoreLabel}</p>
                <p className="text-3xl font-black text-indigo-500 tabular-nums">
                  {(leftPlayer.score ?? 0).toLocaleString(t.locale)}
                </p>
                <div className={`mt-2 flex items-center gap-3 text-xs tabular-nums ${mutedText}`}>
                  <span>
                    {t.common.correctWord}:{' '}
                    <strong className={darkMode ? 'text-slate-200' : 'text-slate-800'}>
                      {leftPlayer.correct ?? 0}
                    </strong>
                  </span>
                  <span>•</span>
                  <span>
                    {t.common.timeWord}:{' '}
                    <strong className={darkMode ? 'text-slate-200' : 'text-slate-800'}>
                      {formatDurationMs(leftPlayer.timeMs, t)}
                    </strong>
                  </span>
                </div>
              </>
            ) : (
              <div className="py-2">
                <p className={`text-lg font-extrabold ${mutedText}`}>{t.duelRoom.notFinishedYet}</p>
                <p className={`mt-0.5 text-xs ${mutedText}`}>
                  {leftPlayer.status === 'playing'
                    ? t.duelRoom.leftPlayingSub
                    : t.duelRoom.leftReadySub}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Kartu Kanan */}
        <div className={`rounded-2xl border p-4 ${subCardBg}`}>
          <div className="flex items-center justify-between gap-2">
            <span className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>
              {rightPlayer.label}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${rightBadge.cls}`}
            >
              {rightBadge.pulse && (
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" aria-hidden="true" />
              )}
              {rightBadge.text}
            </span>
          </div>
          <p className="mt-1.5 truncate text-base font-extrabold">{rightPlayer.name}</p>

          <div className="mt-4 border-t border-slate-500/15 pt-3">
            {rightPlayer.status === 'finished' ? (
              <>
                <p className={`text-[11px] font-medium ${mutedText}`}>{t.duelRoom.finalScoreLabel}</p>
                <p className="text-3xl font-black text-emerald-500 tabular-nums">
                  {(rightPlayer.score ?? 0).toLocaleString(t.locale)}
                </p>
                <div className={`mt-2 flex items-center gap-3 text-xs tabular-nums ${mutedText}`}>
                  <span>
                    {t.common.correctWord}:{' '}
                    <strong className={darkMode ? 'text-slate-200' : 'text-slate-800'}>
                      {rightPlayer.correct ?? 0}
                    </strong>
                  </span>
                  <span>•</span>
                  <span>
                    {t.common.timeWord}:{' '}
                    <strong className={darkMode ? 'text-slate-200' : 'text-slate-800'}>
                      {formatDurationMs(rightPlayer.timeMs, t)}
                    </strong>
                  </span>
                </div>
              </>
            ) : (
              <div className="py-2">
                <p className={`text-lg font-extrabold ${mutedText}`}>{t.duelRoom.notFinishedYet}</p>
                <p className={`mt-0.5 text-xs ${mutedText}`}>
                  {!rightPlayer.joined
                    ? t.duelRoom.rightWaitingOpenSub
                    : rightPlayer.status === 'playing'
                      ? t.duelRoom.rightPlayingSub
                      : t.duelRoom.rightJoinedIdleSub}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pesan Error */}
      {errorMsg && (
        <p className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-400">
          {errorMsg}
        </p>
      )}

      {/* Tombol Aksi Utama di Lobby */}
      {!showResultScreen && (
        <div className="mt-5">
          <button
            type="button"
            onClick={() => {
              hapticNav();
              void handleStartDuel();
            }}
            disabled={joining}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
          >
            {joining
              ? t.duelRoom.preparingBtn
              : isCreator
                ? t.duelRoom.startCreatorBtn
                : t.duelRoom.startOpponentBtn}
          </button>
          <p className={`mt-2 text-center text-[11px] ${mutedText}`}>{t.duelRoom.asyncHint}</p>
        </div>
      )}
    </div>
  );
}
