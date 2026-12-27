import { useEffect, useState, useMemo } from 'react';
import {
  Brain,
  BookOpen,
  Sparkles,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  Zap,
  Play,
  ChevronDown,
  ChevronUp,
  Target,
  CheckCircle2,
  Lightbulb,
  Compass,
} from 'lucide-react';
import type { LocalMistakeRecord, LocalSessionRecord } from '../db/localDb';
import type { ConcreteOperation } from '../engine/mathrushEngine';
import { generateCoachReport } from '../engine/aiCoach';
import {
  MATH_TRICKS,
  TRICK_CATEGORY_META,
  type MathTrick,
  type TrickCategory,
} from '../data/trickLibrary';
import { useAppPreferences } from '../i18n/AppPreferencesContext';
import { hapticNav } from '../services/hapticService';

interface LearnViewProps {
  darkMode: boolean;
  sessions: LocalSessionRecord[];
  mistakes: LocalMistakeRecord[];
  initialTrickId?: string | null;
  onConsumeInitialTrick?: () => void;
  onStartTrickDrill: (trick: MathTrick) => void;
  onStartMistakeReview: () => void;
  onPracticeWeakOp: (op: ConcreteOperation) => void;
  onGoToArena: () => void;
  onReplayTour?: () => void;
}

export function LearnView({
  darkMode: darkModeProp,
  sessions,
  mistakes,
  initialTrickId,
  onConsumeInitialTrick,
  onStartTrickDrill,
  onStartMistakeReview,
  onPracticeWeakOp,
  onGoToArena,
  onReplayTour,
}: LearnViewProps) {
  const { language, darkMode: ctxDark, t, formatText } = useAppPreferences();
  const darkMode = darkModeProp ?? ctxDark;

  const [subTab, setSubTab] = useState<'coach' | 'tricks'>(() =>
    initialTrickId ? 'tricks' : 'coach'
  );
  const [selectedCat, setSelectedCat] = useState<'all' | TrickCategory>('all');
  const [expandedTrickId, setExpandedTrickId] = useState<string | null>(() =>
    initialTrickId && MATH_TRICKS.some((item) => item.id === initialTrickId)
      ? initialTrickId
      : MATH_TRICKS[0]?.id ?? null
  );

  useEffect(() => {
    if (!initialTrickId) return;
    if (!MATH_TRICKS.some((item) => item.id === initialTrickId)) {
      onConsumeInitialTrick?.();
      return;
    }
    setSubTab('tricks');
    setSelectedCat('all');
    setExpandedTrickId(initialTrickId);
    const timer = window.setTimeout(() => {
      document
        .getElementById(`trick-card-${initialTrickId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      onConsumeInitialTrick?.();
    }, 90);
    return () => window.clearTimeout(timer);
  }, [initialTrickId, onConsumeInitialTrick]);

  const report = useMemo(() => generateCoachReport(sessions, language), [sessions, language]);

  const filteredTricks = useMemo(
    () =>
      selectedCat === 'all'
        ? MATH_TRICKS
        : MATH_TRICKS.filter((trick) => trick.category === selectedCat),
    [selectedCat]
  );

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

  const maxOpMs = useMemo(
    () => Math.max(1000, ...report.opStats.map((o) => o.avgMs)),
    [report.opStats]
  );

  return (
    <div key="screen-learn" className="space-y-4 animate-screen-in">
      {/* Sub-Tab Switcher: AI Coach | Perpustakaan Trik */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            hapticNav();
            setSubTab('coach');
          }}
          className={`tactile-press py-3 px-4 rounded-2xl text-xs sm:text-sm font-extrabold border flex items-center justify-center gap-2 cursor-pointer ${subTab === 'coach' ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : pillInactive
            }`}
        >
          <Brain className="w-4 h-4" /> {t.learn.tabCoach}
        </button>
        <button
          type="button"
          onClick={() => {
            hapticNav();
            setSubTab('tricks');
          }}
          className={`tactile-press py-3 px-4 rounded-2xl text-xs sm:text-sm font-extrabold border flex items-center justify-center gap-2 cursor-pointer ${subTab === 'tricks' ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : pillInactive
            }`}
        >
          <BookOpen className="w-4 h-4" />{' '}
          {formatText(t.learn.tabTricks, { count: MATH_TRICKS.length })}
        </button>
      </div>

      {/* ================= SUB-TAB 1: SMART TELEMETRY AI COACH ================= */}
      {subTab === 'coach' && (
        <div key="sub-coach" className="space-y-4 animate-screen-in">
          {/* Kartu Ringkas Ulangi Tur Panduan */}
          {onReplayTour && (
            <div
              className={`rounded-2xl border p-3.5 sm:p-4 flex items-center justify-between gap-3 ${darkMode
                  ? 'bg-indigo-500/10 border-indigo-500/30'
                  : 'bg-indigo-50/70 border-indigo-200/90'
                }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Compass className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-extrabold truncate">
                    {t.onboarding.learnBannerTitle}
                  </div>
                  <p className={`text-[11px] leading-snug ${mutedCls}`}>
                    {t.onboarding.learnBannerSub}
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-testid="learn-replay-tour"
                onClick={() => {
                  hapticNav();
                  onReplayTour();
                }}
                className="tactile-press px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shrink-0 cursor-pointer"
              >
                {t.onboarding.learnBannerBtn}
              </button>
            </div>
          )}

          {/* Diagnosis Hero Card */}
          <div className={`rounded-3xl border p-5 sm:p-6 ${cardCls}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Brain className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-500">
                      {t.learn.coachBadge}
                    </span>
                    {report.speedTrendPct !== null && (
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-extrabold px-2 py-0.5 rounded-full ${report.speedTrendPct >= 0
                          ? darkMode
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-emerald-100 text-emerald-700'
                          : darkMode
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-rose-100 text-rose-700'
                          }`}
                      >
                        {report.speedTrendPct >= 0 ? (
                          <TrendingUp className="w-3 h-3" />
                        ) : (
                          <TrendingDown className="w-3 h-3" />
                        )}
                        {report.speedTrendPct >= 0
                          ? formatText(t.learn.trendFaster, { pct: report.speedTrendPct })
                          : formatText(t.learn.trendSlower, { pct: report.speedTrendPct })}
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg sm:text-xl font-extrabold mt-1">{report.headline}</h2>
                  <p className={`text-xs sm:text-sm mt-1.5 leading-relaxed ${mutedCls}`}>
                    {report.summaryText}
                  </p>
                </div>
              </div>
            </div>

            {!report.hasEnoughData ? (
              <div className="mt-5 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    hapticNav();
                    onGoToArena();
                  }}
                  className="tactile-press px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center gap-2 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-white" /> {t.learn.playOneGame}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    hapticNav();
                    setSubTab('tricks');
                  }}
                  className={`tactile-press px-4 py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${pillInactive}`}
                >
                  {t.learn.learnBasicTricks}
                </button>
              </div>
            ) : (
              <>
                {/* 3 Metric Pills */}
                <div className="grid grid-cols-3 gap-2.5 mt-5">
                  <div className={`p-3 rounded-2xl border text-center ${subCardCls}`}>
                    <div className="text-base sm:text-lg font-extrabold tabular-nums">
                      {(report.overallAvgMs / 1000).toFixed(2)}
                      {t.common.secCompact}
                    </div>
                    <div className={`text-[11px] ${mutedCls}`}>{t.learn.avgSpeed}</div>
                  </div>
                  <div className={`p-3 rounded-2xl border text-center ${subCardCls}`}>
                    <div className="text-base sm:text-lg font-extrabold tabular-nums">
                      {report.overallAccuracyPct}%
                    </div>
                    <div className={`text-[11px] ${mutedCls}`}>
                      {formatText(t.learn.accuracyWithCount, { count: report.totalAnalyzedQuestions })}
                    </div>
                  </div>
                  <div className={`p-3 rounded-2xl border text-center ${subCardCls}`}>
                    <div className="text-base sm:text-lg font-extrabold tabular-nums">
                      {report.totalAnalyzedGames}
                    </div>
                    <div className={`text-[11px] ${mutedCls}`}>{t.learn.sessionsAnalyzed}</div>
                  </div>
                </div>

                {/* Tombol Aksi Langsung untuk Operasi Terlemah */}
                {report.weakestOp && (
                  <div
                    className={`mt-4 p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${darkMode
                      ? 'bg-rose-500/10 border-rose-500/30'
                      : 'bg-rose-50/80 border-rose-200'
                      }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-extrabold">
                          {formatText(t.learn.weakPriority, { op: report.weakestOp.label })}
                        </div>
                        <div className={`text-[11px] mt-0.5 tabular-nums ${mutedCls}`}>
                          {formatText(t.learn.weakDetail, {
                            avg: (report.weakestOp.avgMs / 1000).toFixed(2),
                            acc: report.weakestOp.accuracyPct,
                            count: report.weakestOp.total,
                          })}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        hapticNav();
                        onPracticeWeakOp(report.weakestOp!.op);
                      }}
                      className="tactile-press px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Target className="w-3.5 h-3.5" /> {t.learn.practiceInZen}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Bank Kesalahan (Mistake Review) */}
          <div
            data-testid="learn-mistake-bank"
            className={`rounded-3xl border p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${cardCls}`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${mistakes.length > 0
                  ? 'bg-rose-500 text-white'
                  : darkMode
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-emerald-100 text-emerald-700'
                  }`}
              >
                <Target className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm sm:text-base">{t.mistakes.bankTitle}</h3>
                <p className={`text-xs mt-0.5 leading-relaxed ${mutedCls}`}>
                  {mistakes.length > 0
                    ? formatText(t.mistakes.bankSubCount, { count: mistakes.length })
                    : t.mistakes.bankSubEmpty}
                </p>
              </div>
            </div>
            {mistakes.length > 0 && (
              <button
                type="button"
                data-testid="learn-start-mistake-review"
                onClick={() => {
                  hapticNav();
                  onStartMistakeReview();
                }}
                className="tactile-press px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer border-b-4 border-rose-800"
              >
                <Play className="w-3.5 h-3.5 fill-white" aria-hidden="true" />
                {formatText(t.mistakes.startReviewBtn, { count: mistakes.length })}
              </button>
            )}
          </div>

          {/* Radar Kecepatan Per Operasi */}
          {report.hasEnoughData && report.opStats.length > 0 && (
            <div className={`rounded-3xl border p-5 sm:p-6 ${cardCls}`}>
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-extrabold text-sm">{t.learn.speedMapTitle}</h3>
                <span className={`text-[11px] font-medium ${mutedCls}`}>{t.learn.sortedSlowest}</span>
              </div>
              <div className="space-y-3">
                {report.opStats.map((st) => {
                  const isWeak = report.weakestOp?.op === st.op;
                  const isStrong = report.strengthOp?.op === st.op && report.opStats.length > 1;
                  const widthPct = Math.max(12, Math.min(100, (st.avgMs / maxOpMs) * 100));
                  return (
                    <div key={st.op} className="space-y-1">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <div className="flex items-center gap-2 font-bold">
                          <span>{st.label}</span>
                          {isWeak && (
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${darkMode ? 'bg-rose-500/20 text-rose-300' : 'bg-rose-100 text-rose-700'
                                }`}
                            >
                              {t.learn.needsPractice}
                            </span>
                          )}
                          {isStrong && (
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${darkMode
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-emerald-100 text-emerald-700'
                                }`}
                            >
                              {t.learn.strongest}
                            </span>
                          )}
                        </div>
                        <div className={`tabular-nums font-semibold ${mutedCls}`}>
                          {(st.avgMs / 1000).toFixed(2)}
                          {t.common.secCompact} · {st.accuracyPct}% ({st.total}x)
                        </div>
                      </div>
                      <div
                        className={`h-2 w-full rounded-full overflow-hidden ${darkMode ? 'bg-slate-800' : 'bg-slate-200'
                          }`}
                      >
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${isWeak ? 'bg-rose-500' : isStrong ? 'bg-emerald-500' : 'bg-indigo-500'
                            }`}
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Rekomendasi Trik dari AI Coach */}
          <div className={`rounded-3xl border p-5 sm:p-6 ${cardCls}`}>
            <div className="flex items-center justify-between mb-3.5">
              <h3 className="font-extrabold text-sm flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" /> {t.learn.recommendedTitle}
              </h3>
              <button
                type="button"
                onClick={() => {
                  hapticNav();
                  setSubTab('tricks');
                }}
                className="text-xs font-bold text-indigo-500 hover:underline cursor-pointer"
              >
                {t.common.viewAll}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {report.recommendedTricks.map((trick) => {
                const cat = TRICK_CATEGORY_META[trick.category];
                return (
                  <div
                    key={trick.id}
                    className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${subCardCls}`}
                  >
                    <div>
                      <span
                        className={`inline-block text-[10px] font-extrabold px-2 py-0.5 rounded-full mb-2 ${darkMode ? cat.darkBadge : cat.lightBadge
                          }`}
                      >
                        {cat.label[language]} · {trick.speedGain[language]}
                      </span>
                      <div className="font-extrabold text-sm leading-snug">
                        {trick.title[language]}
                      </div>
                      <p className={`text-xs mt-1 leading-relaxed ${mutedCls}`}>
                        {trick.tagline[language]}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        hapticNav();
                        onStartTrickDrill(trick);
                      }}
                      className="tactile-press w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5 fill-white" /> {t.learn.practice5Q}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Tips Cepat */}
            <div
              className={`mt-4 pt-4 border-t space-y-2 ${darkMode ? 'border-slate-800' : 'border-slate-200/80'
                }`}
            >
              {report.dailyTips.map((tip, i) => (
                <div key={i} className={`flex items-start gap-2 text-xs leading-relaxed ${mutedCls}`}>
                  <Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <span>{tip}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 2: PERPUSTAKAAN TRIK (4 KATEGORI) ================= */}
      {subTab === 'tricks' && (
        <div key="sub-tricks" className="space-y-4 animate-screen-in">
          <div className={`rounded-3xl border p-5 sm:p-6 ${cardCls}`}>
            <div className="mb-4">
              <h2 className="text-xl font-extrabold flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-indigo-500" /> {t.learn.libraryTitle}
              </h2>
              <p className={`text-xs mt-0.5 ${mutedCls}`}>{t.learn.librarySub}</p>
            </div>

            {/* Filter Kategori */}
            <div className="flex flex-wrap gap-2 mb-5">
              <button
                type="button"
                onClick={() => {
                  hapticNav();
                  setSelectedCat('all');
                }}
                className={`tactile-press px-3.5 py-2 rounded-xl text-xs font-extrabold border cursor-pointer ${selectedCat === 'all' ? 'bg-indigo-600 text-white border-indigo-600' : pillInactive
                  }`}
              >
                {formatText(t.learn.allCategories, { count: MATH_TRICKS.length })}
              </button>
              {(['dasar', 'menengah', 'lanjutan', 'insane'] as TrickCategory[]).map((catKey) => {
                const meta = TRICK_CATEGORY_META[catKey];
                const count = MATH_TRICKS.filter((item) => item.category === catKey).length;
                return (
                  <button
                    type="button"
                    key={catKey}
                    onClick={() => {
                      hapticNav();
                      setSelectedCat(catKey);
                    }}
                    className={`tactile-press px-3.5 py-2 rounded-xl text-xs font-extrabold border cursor-pointer ${selectedCat === catKey
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : pillInactive
                      }`}
                  >
                    {meta.label[language]} ({count})
                  </button>
                );
              })}
            </div>

            {/* Daftar Kartu Trik Interaktif */}
            <div className="space-y-3">
              {filteredTricks.map((trick) => {
                const cat = TRICK_CATEGORY_META[trick.category];
                const isOpen = expandedTrickId === trick.id;
                const answerText =
                  typeof trick.example.answer === 'string'
                    ? trick.example.answer
                    : trick.example.answer[language];
                return (
                  <div
                    key={trick.id}
                    id={`trick-card-${trick.id}`}
                    className={`rounded-2xl border transition-all overflow-hidden ${subCardCls} ${isOpen ? (darkMode ? 'border-indigo-500/50' : 'border-indigo-300') : ''
                      }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        hapticNav();
                        setExpandedTrickId(isOpen ? null : trick.id);
                      }}
                      className="w-full p-4 text-left flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span
                            className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${darkMode ? cat.darkBadge : cat.lightBadge
                              }`}
                          >
                            {cat.label[language]} · {cat.sub[language]}
                          </span>
                          <span className={`text-[11px] font-bold ${mutedCls}`}>
                            ⚡ {trick.speedGain[language]}
                          </span>
                        </div>
                        <div className="font-extrabold text-sm sm:text-base">
                          {trick.title[language]}
                        </div>
                        <div className={`text-xs mt-0.5 ${mutedCls}`}>{trick.tagline[language]}</div>
                      </div>
                      {isOpen ? (
                        <ChevronUp className={`w-5 h-5 shrink-0 ${mutedCls}`} />
                      ) : (
                        <ChevronDown className={`w-5 h-5 shrink-0 ${mutedCls}`} />
                      )}
                    </button>

                    {isOpen && (
                      <div
                        className={`px-4 pb-4 pt-2 border-t space-y-4 animate-screen-in ${darkMode ? 'border-slate-800' : 'border-slate-200/80'
                          }`}
                      >
                        {/* Langkah-langkah */}
                        <ol className="space-y-2">
                          {trick.steps.map((step, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-2.5 text-xs sm:text-sm leading-relaxed"
                            >
                              <span className="w-5 h-5 rounded-lg bg-indigo-600 text-white text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                                {idx + 1}
                              </span>
                              <span>{step[language]}</span>
                            </li>
                          ))}
                        </ol>

                        {/* Kotak Contoh Visual */}
                        <div
                          className={`p-3.5 rounded-2xl border ${darkMode
                            ? 'bg-indigo-500/10 border-indigo-500/30'
                            : 'bg-indigo-50/80 border-indigo-200'
                            }`}
                        >
                          <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-500 mb-1">
                            {t.learn.exampleTitle}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-sm font-extrabold tabular-nums">
                              {trick.example.problem}{' '}
                              <span className={`font-semibold ${mutedCls}`}>
                                → {trick.example.breakdown[language]}
                              </span>
                            </div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500 text-white text-xs font-extrabold tabular-nums">
                              <CheckCircle2 className="w-3.5 h-3.5" /> = {answerText}
                            </span>
                          </div>
                        </div>

                        {/* CTA Praktik 5 Soal */}
                        <button
                          type="button"
                          onClick={() => {
                            hapticNav();
                            onStartTrickDrill(trick);
                          }}
                          className="tactile-press w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer border-b-4 border-indigo-800"
                        >
                          <Play className="w-4 h-4 fill-white" /> {t.learn.practiceThisTrick}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
