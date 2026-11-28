import { useState } from 'react';
import { CalendarCheck2, Flame, Play, Share2, Image as ImageIcon, Trophy, Clock } from 'lucide-react';
import type { LocalDailyAttempt } from '../db/localDb';
import { useAppPreferences } from '../i18n/AppPreferencesContext';
import { patternToEmojiRows, shareDailyAttemptText } from '../services/dailyChallengeService';
import { hapticNav } from '../services/hapticService';
import { shareScoreCard } from '../services/scoreCardService';

interface DailyChallengeCardProps {
  dateKey: string;
  edition: number;
  attempt: LocalDailyAttempt | null;
  streak: number;
  totalPlayers: number | null;
  countdownText: string;
  playerName: string;
  onPlayDaily: () => void;
  onToast: (msg: string) => void;
}

export function DailyChallengeCard({
  dateKey,
  edition,
  attempt,
  streak,
  totalPlayers,
  countdownText,
  playerName,
  onPlayDaily,
  onToast,
}: DailyChallengeCardProps) {
  const { language, darkMode, t, formatText } = useAppPreferences();
  const [showDetails, setShowDetails] = useState(false);
  const [sharingCard, setSharingCard] = useState(false);

  const mutedCls = darkMode ? 'text-slate-400' : 'text-slate-600';
  const pillCls = darkMode
    ? 'bg-slate-900/90 border-slate-700 text-slate-200'
    : 'bg-white border-indigo-200 text-slate-800';

  const handleShareText = async () => {
    if (!attempt) return;
    hapticNav();
    const res = await shareDailyAttemptText(attempt, language);
    onToast(res === 'shared' ? t.dailyChallenge.sharedToast : t.dailyChallenge.copiedToast);
  };

  const handleShareImageCard = async () => {
    if (!attempt || sharingCard) return;
    hapticNav();
    setSharingCard(true);
    try {
      const outcome = await shareScoreCard({
        variant: 'daily',
        score: attempt.score,
        accuracyPct: Math.round((attempt.correctCount / 15) * 100),
        totalTimeMs: attempt.elapsedMs,
        difficultyLabel: 'Dasar → Insane',
        playerName,
        modeLabel: formatText(t.dailyChallenge.modeLabel, { edition }),
        lang: language,
        dailyEdition: edition,
        dailyDate: attempt.challengeDate,
        dailyPattern: attempt.pattern,
        dailyStreak: Math.max(1, attempt.streak ?? streak ?? 1),
      });
      onToast(outcome === 'shared' ? t.scoreCard.sharedToast : t.scoreCard.downloadedToast);
    } catch {
      onToast(t.scoreCard.failedToast);
    } finally {
      setSharingCard(false);
    }
  };

  return (
    <section
      data-testid="daily-challenge-card"
      className={`stagger-1 rounded-3xl border-2 p-4 sm:p-5 space-y-3.5 transition-colors ${
        attempt
          ? darkMode
            ? 'bg-emerald-950/25 border-emerald-500/40'
            : 'bg-emerald-50/70 border-emerald-300'
          : darkMode
          ? 'bg-gradient-to-br from-indigo-950/70 via-slate-900 to-slate-900 border-indigo-500/50'
          : 'bg-gradient-to-br from-indigo-50 via-white to-violet-50 border-indigo-300 shadow-xs'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${
              attempt ? 'bg-emerald-600 text-white' : 'bg-indigo-600 text-white'
            }`}
          >
            <CalendarCheck2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`text-[11px] font-extrabold uppercase tracking-wider ${
                  attempt ? 'text-emerald-500' : 'text-indigo-500'
                }`}
              >
                {t.dailyChallenge.badge}
              </span>
              <span
                data-testid="daily-status-badge"
                className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                  attempt
                    ? darkMode
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-emerald-100 text-emerald-700'
                    : darkMode
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {attempt ? t.dailyChallenge.statusDone : t.dailyChallenge.statusPending}
              </span>
              {streak > 0 && (
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                    darkMode ? 'bg-orange-500/20 text-orange-300' : 'bg-orange-100 text-orange-700'
                  }`}
                >
                  <Flame className="w-3 h-3" aria-hidden="true" />
                  {formatText(t.dailyChallenge.streakLabel, { streak })}
                </span>
              )}
            </div>

            <h2 className="text-base sm:text-lg font-extrabold mt-0.5">
              {formatText(t.dailyChallenge.title, { edition, date: dateKey })}
            </h2>
            <p className={`text-xs leading-snug ${mutedCls}`}>{t.dailyChallenge.subtitle}</p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-xl border shrink-0 tabular-nums ${pillCls}`}
        >
          <Clock className="w-3 h-3 text-indigo-500" aria-hidden="true" />
          {formatText(t.dailyChallenge.countdown, { time: countdownText })}
        </span>
      </div>

      {/* Action Bar */}
      {!attempt ? (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {totalPlayers !== null && totalPlayers > 0 ? (
            <span className={`text-[11px] font-semibold inline-flex items-center gap-1 ${mutedCls}`}>
              <Trophy className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
              {totalPlayers.toLocaleString(t.locale)} {language === 'en' ? 'players today' : 'peserta hari ini'}
            </span>
          ) : (
            <span />
          )}
          <button
            type="button"
            data-testid="daily-play-btn"
            onClick={() => {
              hapticNav();
              onPlayDaily();
            }}
            className="tactile-press w-full sm:w-auto px-5 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer border-b-4 border-indigo-800 shadow-sm"
          >
            <Play className="w-4 h-4 fill-white" aria-hidden="true" />
            {formatText(t.dailyChallenge.playBtn, { edition })}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="text-xs font-extrabold tabular-nums">
              <span className="text-indigo-500 text-sm mr-2">
                {attempt.score.toLocaleString(t.locale)} {t.play.pointsAbbr}
              </span>
              <span className={mutedCls}>
                {formatText(t.dailyChallenge.statsPill, {
                  correct: attempt.correctCount,
                  sec: (attempt.elapsedMs / 1000).toFixed(1),
                  streak: Math.max(1, attempt.streak ?? streak ?? 1),
                })}
              </span>
            </div>

            <button
              type="button"
              data-testid="daily-view-share-btn"
              onClick={() => {
                hapticNav();
                setShowDetails((v) => !v);
              }}
              className="tactile-press px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
              {t.dailyChallenge.viewShareBtn}
            </button>
          </div>

          {showDetails && (
            <div
              data-testid="daily-share-panel"
              className={`rounded-2xl border p-4 space-y-3 animate-screen-in ${pillCls}`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-extrabold">
                    {formatText(t.dailyChallenge.modalTitle, { edition })}
                  </div>
                  <div className="font-mono text-lg leading-tight tracking-wider" aria-label="Result pattern">
                    {patternToEmojiRows(attempt.pattern).map((row, idx) => (
                      <div key={idx}>{row}</div>
                    ))}
                  </div>
                  {attempt.rank && attempt.totalPlayers ? (
                    <div className={`text-[11px] font-bold text-indigo-500`}>
                      {formatText(t.dailyChallenge.rankLine, {
                        rank: attempt.rank,
                        total: attempt.totalPlayers,
                        pct: attempt.percentile ?? 100,
                      })}
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="daily-share-text-btn"
                    onClick={() => void handleShareText()}
                    className="tactile-press px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                    {t.dailyChallenge.shareTextBtn}
                  </button>
                  <button
                    type="button"
                    data-testid="daily-share-card-btn"
                    disabled={sharingCard}
                    onClick={() => void handleShareImageCard()}
                    className={`tactile-press px-3.5 py-2 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${pillCls}`}
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-indigo-500" aria-hidden="true" />
                    {sharingCard ? t.scoreCard.rendering : t.scoreCard.shareCardBtn}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
