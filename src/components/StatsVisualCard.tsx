import { useMemo, useState } from 'react';
import { BarChart3, CalendarDays } from 'lucide-react';
import {
  getWibDateKey,
  type LocalDailyAttempt,
  type LocalSessionRecord,
} from '../db/localDb';
import type { ConcreteOperation } from '../engine/mathrushEngine';
import { useAppPreferences } from '../i18n/AppPreferencesContext';
import { hapticNav } from '../services/hapticService';

interface StatsVisualCardProps {
  sessions: LocalSessionRecord[];
  dailyAttempts: LocalDailyAttempt[];
}

interface HeatmapCell {
  dateKey: string;
  weekCol: number;
  dayRow: number;
  questions: number;
  sessions: number;
  level: 0 | 1 | 2 | 3 | 4;
}

const BASIC_OPS: Array<{ op: ConcreteOperation; symbol: string }> = [
  { op: 'add', symbol: '+' },
  { op: 'sub', symbol: '−' },
  { op: 'mul', symbol: '×' },
  { op: 'div', symbol: '÷' },
];

export function StatsVisualCard({ sessions, dailyAttempts }: StatsVisualCardProps) {
  const { darkMode, t, formatText } = useAppPreferences();
  const [selectedCell, setSelectedCell] = useState<HeatmapCell | null>(null);

  const cardCls = darkMode
    ? 'bg-slate-900 border-slate-800 shadow-none'
    : 'bg-white border-slate-200/90 shadow-xs';
  const subCardCls = darkMode
    ? 'bg-slate-950/60 border-slate-800'
    : 'bg-slate-50/90 border-slate-200/80';
  const mutedCls = darkMode ? 'text-slate-400' : 'text-slate-500';

  const heatmapCells = useMemo(() => {
    const dayMap = new Map<string, { questions: number; sessions: number }>();

    for (const s of sessions) {
      const key = getWibDateKey(s.playedAt);
      const curr = dayMap.get(key) ?? { questions: 0, sessions: 0 };
      curr.questions += Math.max(1, s.logs.length);
      curr.sessions += 1;
      dayMap.set(key, curr);
    }

    for (const d of dailyAttempts) {
      const curr = dayMap.get(d.challengeDate) ?? { questions: 0, sessions: 0 };
      if (curr.sessions === 0) {
        curr.questions += d.totalQuestions || 15;
        curr.sessions += 1;
        dayMap.set(d.challengeDate, curr);
      }
    }

    const todayKey = getWibDateKey();
    const [y, m, d] = todayKey.split('-').map(Number);
    const todayUtcMs = Date.UTC(y, m - 1, d);
    const cells: HeatmapCell[] = [];

    for (let i = 0; i < 84; i += 1) {
      const dayMs = todayUtcMs - (83 - i) * 86400000;
      const dt = new Date(dayMs);
      const dateKey = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(
        2,
        '0'
      )}-${String(dt.getUTCDate()).padStart(2, '0')}`;
      const stat = dayMap.get(dateKey) ?? { questions: 0, sessions: 0 };
      const q = stat.questions;
      const level: 0 | 1 | 2 | 3 | 4 =
        q === 0 ? 0 : q < 10 ? 1 : q < 25 ? 2 : q < 50 ? 3 : 4;

      cells.push({
        dateKey,
        weekCol: Math.floor(i / 7),
        dayRow: i % 7,
        questions: q,
        sessions: stat.sessions,
        level,
      });
    }

    return cells;
  }, [sessions, dailyAttempts]);

  const opTelemetry = useMemo(() => {
    const map = new Map<
      ConcreteOperation,
      { total: number; correct: number; sumMs: number }
    >();

    for (const s of sessions) {
      for (const l of s.logs) {
        if (l.op !== 'add' && l.op !== 'sub' && l.op !== 'mul' && l.op !== 'div') continue;
        const curr = map.get(l.op) ?? { total: 0, correct: 0, sumMs: 0 };
        curr.total += 1;
        if (l.isCorrect) curr.correct += 1;
        curr.sumMs += l.timeTakenMs;
        map.set(l.op, curr);
      }
    }

    return BASIC_OPS.map(({ op, symbol }) => {
      const entry = map.get(op);
      if (!entry || entry.total === 0) {
        return {
          op,
          symbol,
          label: t.operations[op],
          total: 0,
          accuracyPct: 0,
          avgSec: 0,
        };
      }
      return {
        op,
        symbol,
        label: t.operations[op],
        total: entry.total,
        accuracyPct: Math.round((entry.correct / entry.total) * 100),
        avgSec: entry.sumMs / entry.total / 1000,
      };
    });
  }, [sessions, t.operations]);

  const getCellFill = (level: 0 | 1 | 2 | 3 | 4) => {
    if (darkMode) {
      return ['#1E293B', '#312E81', '#4338CA', '#6366F1', '#10B981'][level];
    }
    return ['#E2E8F0', '#C7D2FE', '#818CF8', '#4F46E5', '#10B981'][level];
  };

  const activeDetailText = selectedCell
    ? selectedCell.questions > 0
      ? formatText(t.statsVisual.dayDetailActive, {
          date: selectedCell.dateKey,
          questions: selectedCell.questions,
          sessions: selectedCell.sessions,
        })
      : formatText(t.statsVisual.dayDetailNone, { date: selectedCell.dateKey })
    : t.statsVisual.tapHint;

  return (
    <section
      data-testid="stats-visual-card"
      className={`rounded-3xl border p-5 sm:p-6 space-y-5 ${cardCls}`}
    >
      <div>
        <h3 className="font-extrabold text-base flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-indigo-500" aria-hidden="true" />
          {t.statsVisual.title}
        </h3>
        <p className={`text-xs mt-0.5 ${mutedCls}`}>{t.statsVisual.subtitle}</p>
      </div>

      {/* 12-Week SVG Activity Heatmap */}
      <div className={`p-4 rounded-2xl border space-y-3 ${subCardCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold flex items-center gap-1.5">
            <CalendarDays className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
            {t.statsVisual.heatmapTitle}
          </span>
          <div className="flex items-center gap-1 text-[10px] font-bold">
            <span className={mutedCls}>{t.statsVisual.less}</span>
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span
                key={lvl}
                className="w-2.5 h-2.5 rounded-[3px] inline-block"
                style={{ backgroundColor: getCellFill(lvl) }}
                aria-hidden="true"
              />
            ))}
            <span className={mutedCls}>{t.statsVisual.more}</span>
          </div>
        </div>

        <svg
          viewBox="0 0 226 132"
          className="w-full max-w-full h-auto block select-none"
          role="img"
          aria-label={t.statsVisual.heatmapAria}
        >
          {heatmapCells.map((cell) => {
            const x = 4 + cell.weekCol * 18.2;
            const y = 4 + cell.dayRow * 18;
            const isSelected = selectedCell?.dateKey === cell.dateKey;
            return (
              <rect
                key={cell.dateKey}
                x={x}
                y={y}
                width={14}
                height={14}
                rx={3.5}
                fill={getCellFill(cell.level)}
                stroke={isSelected ? (darkMode ? '#F8FAFC' : '#312E81') : 'transparent'}
                strokeWidth={isSelected ? 1.5 : 0}
                tabIndex={0}
                role="button"
                aria-label={
                  cell.questions > 0
                    ? formatText(t.statsVisual.dayDetailActive, {
                        date: cell.dateKey,
                        questions: cell.questions,
                        sessions: cell.sessions,
                      })
                    : formatText(t.statsVisual.dayDetailNone, { date: cell.dateKey })
                }
                className="cursor-pointer outline-none"
                onMouseEnter={() => setSelectedCell(cell)}
                onFocus={() => setSelectedCell(cell)}
                onClick={() => {
                  hapticNav();
                  setSelectedCell(cell);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    hapticNav();
                    setSelectedCell(cell);
                  }
                }}
              />
            );
          })}
        </svg>

        <div
          data-testid="heatmap-tooltip"
          className={`text-[11px] font-semibold tabular-nums min-h-4 ${mutedCls}`}
          aria-live="polite"
        >
          {activeDetailText}
        </div>
      </div>

      {/* Per-Operation Accuracy & Speed Bars (+ − × ÷) */}
      <div className="space-y-2.5">
        <div className="text-xs font-extrabold">{t.statsVisual.opPerfTitle}</div>
        <div className="space-y-2.5">
          {opTelemetry.map((row) => {
            const barColor =
              row.total === 0
                ? darkMode
                  ? 'bg-slate-800'
                  : 'bg-slate-200'
                : row.accuracyPct >= 85
                ? 'bg-emerald-500'
                : row.accuracyPct >= 70
                ? 'bg-amber-500'
                : 'bg-rose-500';
            return (
              <div key={row.op} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-lg flex items-center justify-center font-extrabold text-xs shrink-0 ${
                        darkMode
                          ? 'bg-slate-800 text-indigo-300'
                          : 'bg-indigo-50 text-indigo-700'
                      }`}
                    >
                      {row.symbol}
                    </span>
                    <span className="font-bold truncate">{row.label}</span>
                  </div>
                  <div className="shrink-0 tabular-nums font-bold text-[11px]">
                    {row.total > 0 ? (
                      <>
                        <span className="text-emerald-500">{row.accuracyPct}%</span>{' '}
                        <span className={mutedCls}>
                          ·{' '}
                          {formatText(t.statsVisual.opMeta, {
                            avg: row.avgSec.toFixed(2),
                            count: row.total,
                          })}
                        </span>
                      </>
                    ) : (
                      <span className={mutedCls}>{t.statsVisual.opNoData}</span>
                    )}
                  </div>
                </div>
                <div
                  className={`h-2 w-full rounded-full overflow-hidden ${
                    darkMode ? 'bg-slate-800' : 'bg-slate-200'
                  }`}
                >
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                    style={{ width: `${row.total > 0 ? Math.max(4, row.accuracyPct) : 0}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
