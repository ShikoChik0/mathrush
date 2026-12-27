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
          className={`tactile-press py-3 px-4 rounded-2xl text-xs sm:text-sm font-extrabold border flex items-center justify-center gap-2 cursor-pointer ${subTab === 'coach'
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
              : pillInactive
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
          className={`tactile-press py-3 px-4 rounded-2xl text-xs sm:text-sm font-extrabold border flex items-center justify-center gap-2 cursor-pointer ${subTab === 'tricks'
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
              : pillInactive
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
          <div className={`rounded-3xl border p-5 sm:p-6 space-y-4 ${cardCls}`}>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Sparkles className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-base sm:text-lg">
                  {t.learn.coachHeader}
                </h3>
                <p className={`text-xs ${mutedCls}`}>{report.summaryStatus}</p>
              </div>
            </div>

            {/* Rekomendasi Hari Ini */}
            <div className={`rounded-2xl border p-4 space-y-3 ${subCardCls}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-amber-500 shrink-0" />
                  <span className="text-xs font-extrabold uppercase tracking-wider">
                    {t.learn.recFocusLabel}
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
                  {report.recommendedTrick.categoryLabel}
                </span>
              </div>

              <div>
                <h4 className="font-extrabold text-sm sm:text-base">
                  {report.recommendedTrick.title[language]}
                </h4>
                <p className={`text-xs mt-1 leading-relaxed ${mutedCls}`}>
                  {report.recommendedTrick.description[language]}
                </p>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    hapticNav();
                    onStartTrickDrill(report.recommendedTrick);
                  }}
                  className="tactile-press px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center gap-2 cursor-pointer shadow-xs"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>
                    {formatText(t.learn.drillBtn, { count: 5 })}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    hapticNav();
                    setSubTab('tricks');
                    setSelectedCat('all');
                    setExpandedTrickId(report.recommendedTrick.id);
                  }}
                  className={`tactile-press px-3.5 py-2.5 rounded-xl border text-xs font-extrabold cursor-pointer ${pillInactive}`}
                >
                  {t.learn.viewExplanationBtn}
                </button>
              </div>
            </div>

            {/* Kotak Bank Kesalahan & Latihan Lemah */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Mistake Review Card */}
              <div className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${subCardCls}`}>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-rose-500 font-extrabold text-xs">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{t.learn.mistakesHeader}</span>
                  </div>
                  <p className={`text-xs leading-relaxed ${mutedCls}`}>
                    {mistakes.length === 0
                      ? t.mistakes.bankSubEmpty
                      : formatText(t.mistakes.bankSubCount, { count: mistakes.length })}
                  </p>
                </div>
                {mistakes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      hapticNav();
                      onStartMistakeReview();
                    }}
                    className="tactile-press w-full py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                  >
                    <span>
                      {formatText(t.mistakes.startReviewBtn, { count: mistakes.length })}
                    </span>
                  </button>
                )}
              </div>

              {/* Weak Op Drill Card */}
              <div className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${subCardCls}`}>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-indigo-500 font-extrabold text-xs">
                    <Target className="w-4 h-4 shrink-0" />
                    <span>{t.learn.weakOpHeader}</span>
                  </div>
                  <p className={`text-xs leading-relaxed ${mutedCls}`}>
                    {report.weakestOp
                      ? formatText(t.learn.weakOpSub, { op: report.weakestOp.label })
                      : t.learn.weakOpNone}
                  </p>
                </div>
                {report.weakestOp && (
                  <button
                    type="button"
                    onClick={() => {
                      hapticNav();
                      onPracticeWeakOp(report.weakestOp!.op);
                    }}
                    className="tactile-press w-full py-2.5 px-3 rounded-xl border border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-500 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>
                      {formatText(t.learn.practiceWeakOpBtn, { op: report.weakestOp.label })}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Telemetri & Performa Operasi */}
          <div className={`rounded-3xl border p-5 sm:p-6 space-y-4 ${cardCls}`}>
            <h3 className="font-extrabold text-sm sm:text-base">
              {t.learn.telemetryTitle}
            </h3>

            <div className="space-y-3">
              {report.opStats.map((item) => {
                const pct = Math.min(100, Math.round((item.avgMs / maxOpMs) * 100));
                return (
                  <div key={item.op} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg bg-indigo-500/10 text-indigo-500 flex items-center justify-center font-black">
                          {item.symbol}
                        </span>
                        <span>{item.label}</span>
                      </span>
                      <span className="tabular-nums">
                        {(item.avgMs / 1000).toFixed(2)}s · {item.accuracyPct}% {t.common.correctWord}
                      </span>
                    </div>
                    <div className={`w-full h-2 rounded-full overflow-hidden ${darkMode ? 'bg-slate-800' : 'bg-slate-100'}`}>
                      <div
                        className="h-full bg-indigo-600 rounded-full transition-all duration-500"
                        style={{ width: `${Math.max(10, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 2: PERPUSTAKAAN TRIK HITUNG CEPAT ================= */}
      {subTab === 'tricks' && (
        <div key="sub-tricks" className="space-y-4 animate-screen-in">
          {/* Filter Kategori */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            <button
              type="button"
              onClick={() => {
                hapticNav();
                setSelectedCat('all');
              }}
              className={`tactile-press py-2 px-3.5 rounded-xl text-xs font-extrabold border shrink-0 cursor-pointer ${selectedCat === 'all'
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : pillInactive
                }`}
            >
              {t.learn.catAll} ({MATH_TRICKS.length})
            </button>
            {(Object.keys(TRICK_CATEGORY_META) as TrickCategory[]).map((cat) => {
              const meta = TRICK_CATEGORY_META[cat];
              const count = MATH_TRICKS.filter((item) => item.category === cat).length;
              const active = selectedCat === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    hapticNav();
                    setSelectedCat(cat);
                  }}
                  className={`tactile-press py-2 px-3.5 rounded-xl text-xs font-extrabold border shrink-0 cursor-pointer flex items-center gap-1.5 ${active
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : pillInactive
                    }`}
                >
                  <span>{meta.label[language]}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-md text-[10px] ${active
                        ? 'bg-white/20 text-white'
                        : darkMode
                          ? 'bg-slate-800 text-slate-400'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Daftar Kartu Trik */}
          <div className="space-y-3">
            {filteredTricks.map((trick) => {
              const isExpanded = expandedTrickId === trick.id;
              const catMeta = TRICK_CATEGORY_META[trick.category];
              return (
                <div
                  key={trick.id}
                  id={`trick-card-${trick.id}`}
                  className={`rounded-3xl border transition-all ${cardCls}`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      hapticNav();
                      setExpandedTrickId(isExpanded ? null : trick.id);
                    }}
                    className="w-full text-left p-4 sm:p-5 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 shrink-0">
                          {catMeta.label[language]}
                        </span>
                        <span className={`text-[11px] font-semibold ${mutedCls}`}>
                          ⏱️ {trick.estimatedSec}s
                        </span>
                      </div>
                      <h4 className="font-extrabold text-sm sm:text-base truncate">
                        {trick.title[language]}
                      </h4>
                      <p className={`text-xs line-clamp-1 ${mutedCls}`}>
                        {trick.summary[language]}
                      </p>
                    </div>
                    <div className="w-8 h-8 rounded-xl bg-slate-500/10 flex items-center justify-center shrink-0 text-slate-500">
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </div>
                  </button>

                  {/* Expanded Content */}
                  {isExpanded && (
                    <div className={`px-4 pb-5 sm:px-5 sm:pb-6 pt-1 border-t space-y-4 animate-screen-in ${darkMode ? 'border-slate-800' : 'border-slate-100'}`}>
                      <div className="space-y-2">
                        <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-500">
                          {t.learn.trickStepsTitle}
                        </div>
                        <ol className="space-y-2">
                          {trick.steps[language].map((step, idx) => (
                            <li key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm">
                              <span className="w-5 h-5 rounded-full bg-indigo-600 text-white font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                                {idx + 1}
                              </span>
                              <span className="leading-relaxed">{step}</span>
                            </li>
                          ))}
                        </ol>
                      </div>

                      {/* Contoh Soal & Rumus */}
                      <div className={`rounded-2xl p-3.5 space-y-2 ${subCardCls}`}>
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-500 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{t.learn.trickExampleTitle}</span>
                        </div>
                        <div className="text-xs sm:text-sm font-bold font-mono">
                          {trick.example.question} = <span className="text-indigo-500">{trick.example.answer}</span>
                        </div>
                        <p className={`text-xs leading-relaxed ${mutedCls}`}>
                          {trick.example.explanation[language]}
                        </p>
                      </div>

                      {/* Aksi Mulai Drill Trik */}
                      <div className="pt-1 flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            hapticNav();
                            onStartTrickDrill(trick);
                          }}
                          className="tactile-press px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center gap-2 cursor-pointer shadow-xs"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>
                            {formatText(t.learn.drillBtn, { count: TRICK_DRILL_COUNT })}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
