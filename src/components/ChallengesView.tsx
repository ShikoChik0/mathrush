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
} from 'lucide-react';
import {
  QUEST_DEFINITIONS,
  type LocalProfile,
  type LocalQuestState,
} from '../db/localDb';
import type { Difficulty } from '../engine/mathrushEngine';
import {
  decodeChallengeCode,
  type FriendChallengePayload,
} from '../engine/seededRng';

interface ChallengesViewProps {
  darkMode: boolean;
  initialSubTab?: 'duel' | 'quests';
  profile: LocalProfile;
  levelInfo: { level: number; rankTitle: string };
  questStates: Record<string, LocalQuestState>;
  wibCountdowns: { dailyText: string; weeklyText: string };
  pendingChallenge: FriendChallengePayload | null;
  onDismissPending: () => void;
  onClaimQuest: (questId: string, type: 'daily' | 'weekly', xpReward: number) => void;
  onCreateFriendDuel: (difficulty: Difficulty, count: number) => void;
  onAcceptFriendDuel: (payload: FriendChallengePayload) => void;
}

const DIFF_LABELS: Record<Difficulty, string> = {
  easy: 'Mudah (1x)',
  medium: 'Sedang (3x)',
  hard: 'Sulit (8x)',
  insane: 'Insane (20x)',
};

export function ChallengesView({
  darkMode,
  initialSubTab = 'duel',
  profile,
  levelInfo,
  questStates,
  wibCountdowns,
  pendingChallenge,
  onDismissPending,
  onClaimQuest,
  onCreateFriendDuel,
  onAcceptFriendDuel,
}: ChallengesViewProps) {
  const [subTab, setSubTab] = useState<'duel' | 'quests'>(initialSubTab);

  useEffect(() => {
    if (pendingChallenge) setSubTab('duel');
  }, [pendingChallenge]);
  const [duelDiff, setDuelDiff] = useState<Difficulty>('medium');
  const [duelCount, setDuelCount] = useState<number>(10);
  const [pasteInput, setPasteInput] = useState<string>('');
  const [pasteError, setPasteError] = useState<string | null>(null);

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

  const claimableCount = QUEST_DEFINITIONS.filter((q) => {
    const st = questStates[q.id];
    return (st?.progress ?? 0) >= q.target && !st?.claimedLocal;
  }).length;

  const handleJoinFromPaste = () => {
    const decoded = decodeChallengeCode(pasteInput);
    if (!decoded) {
      setPasteError('Link atau kode tantangan tidak valid. Pastikan kamu menyalin link secara utuh.');
      return;
    }
    setPasteError(null);
    setPasteInput('');
    onAcceptFriendDuel(decoded);
  };

  return (
    <div key="screen-challenges" className="space-y-4 animate-screen-in">
      {/* Sub-Tab Switcher: Adu Link Teman | Misi Harian & Mingguan */}
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => setSubTab('duel')}
          className={`tactile-press py-3 px-4 rounded-2xl text-xs sm:text-sm font-extrabold border flex items-center justify-center gap-2 cursor-pointer ${
            subTab === 'duel' ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : pillInactive
          }`}
        >
          <Swords className="w-4 h-4" /> Adu Link Teman
        </button>
        <button
          onClick={() => setSubTab('quests')}
          className={`relative tactile-press py-3 px-4 rounded-2xl text-xs sm:text-sm font-extrabold border flex items-center justify-center gap-2 cursor-pointer ${
            subTab === 'quests' ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : pillInactive
          }`}
        >
          <Award className="w-4 h-4" /> Misi (XP)
          {claimableCount > 0 && (
            <span className="w-5 h-5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center animate-pulse">
              {claimableCount}
            </span>
          )}
        </button>
      </div>

      {/* ================= SUB-TAB 1: ADU LINK TEMAN (SOAL KEMBAR) ================= */}
      {subTab === 'duel' && (
        <div key="sub-duel" className="space-y-4 animate-screen-in">
          {/* Kartu Tantangan Masuk dari URL ?c=... */}
          {pendingChallenge && (
            <div
              className={`rounded-3xl border-2 p-5 sm:p-6 space-y-4 ${
                darkMode
                  ? 'bg-amber-500/10 border-amber-500/50'
                  : 'bg-amber-50/90 border-amber-300 shadow-sm'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-600">
                    <Swords className="w-4 h-4" /> Tantangan Masuk untuk Kamu!
                  </div>
                  <h3 className="text-lg sm:text-xl font-extrabold mt-1">
                    {pendingChallenge.creatorName} menantangmu berduel!
                  </h3>
                  <p className={`text-xs mt-1 ${mutedCls}`}>
                    Kamu akan mengerjakan <strong>{pendingChallenge.count} soal kembar</strong> yang 100% sama persis di level{' '}
                    <strong>{DIFF_LABELS[pendingChallenge.difficulty]}</strong>.
                  </p>
                </div>
                <button
                  onClick={onDismissPending}
                  className={`p-1.5 rounded-xl border cursor-pointer ${pillInactive}`}
                  title="Tutup"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className={`p-3 rounded-2xl border text-center ${cardCls}`}>
                  <div className="text-base font-extrabold text-indigo-500 tabular-nums">
                    {pendingChallenge.creatorScore.toLocaleString('id-ID')}
                  </div>
                  <div className={`text-[11px] ${mutedCls}`}>Skor Target</div>
                </div>
                <div className={`p-3 rounded-2xl border text-center ${cardCls}`}>
                  <div className="text-base font-extrabold tabular-nums">
                    {pendingChallenge.creatorAccuracy}%
                  </div>
                  <div className={`text-[11px] ${mutedCls}`}>Akurasi Lawan</div>
                </div>
                <div className={`p-3 rounded-2xl border text-center ${cardCls}`}>
                  <div className="text-base font-extrabold tabular-nums">
                    {(pendingChallenge.creatorAvgMs / 1000).toFixed(2)}d
                  </div>
                  <div className={`text-[11px] ${mutedCls}`}>Rata-rata Lawan</div>
                </div>
              </div>

              <button
                onClick={() => onAcceptFriendDuel(pendingChallenge)}
                className="tactile-press w-full py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer border-b-4 border-amber-700"
              >
                <Play className="w-4 h-4 fill-slate-950" /> Terima Tantangan & Kalahkan Skornya!
              </button>
            </div>
          )}

          {/* Buat Tantangan Link Baru */}
          <div className={`rounded-3xl border p-5 sm:p-6 space-y-5 ${cardCls}`}>
            <div>
              <h2 className="text-xl font-extrabold flex items-center gap-2">
                <Users className="w-5 h-5 text-indigo-500" /> Buat Tantangan Soal Kembar
              </h2>
              <p className={`text-xs mt-1 leading-relaxed ${mutedCls}`}>
                Mainkan paket soal di bawah terlebih dahulu. Setelah selesai, MathRush otomatis membuat{' '}
                <strong>Link Tantangan</strong> berisi soal yang 100% sama persis untuk kamu kirim ke WhatsApp atau Discord temanmu!
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <div className={`text-xs font-bold mb-2 ${mutedCls}`}>1. Pilih Tingkat Kesulitan:</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['easy', 'medium', 'hard', 'insane'] as Difficulty[]).map((d) => (
                    <button
                      key={d}
                      onClick={() => setDuelDiff(d)}
                      className={`tactile-press py-2.5 px-3 rounded-xl text-xs font-extrabold border cursor-pointer ${
                        duelDiff === d ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : pillInactive
                      }`}
                    >
                      {DIFF_LABELS[d]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className={`text-xs font-bold mb-2 ${mutedCls}`}>2. Pilih Jumlah Soal Kembar:</div>
                <div className="flex flex-wrap gap-2">
                  {[10, 15, 25].map((cnt) => (
                    <button
                      key={cnt}
                      onClick={() => setDuelCount(cnt)}
                      className={`tactile-press px-4 py-2 rounded-xl text-xs font-extrabold border tabular-nums cursor-pointer ${
                        duelCount === cnt ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : pillInactive
                      }`}
                    >
                      {cnt} Soal
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              onClick={() => onCreateFriendDuel(duelDiff, duelCount)}
              className="tactile-press w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer border-b-4 border-indigo-800 shadow-md shadow-indigo-600/20"
            >
              <Sparkles className="w-4 h-4" /> Mainkan & Buat Link Tantangan ({duelCount} Soal)
            </button>

            <div className={`text-[11px] text-center ${mutedCls}`}>
              Fair Play: Skor Adu Link dihitung adil untuk duel, namun tidak dikirim ke Top 10 Global.
            </div>
          </div>

          {/* Tempel Link Tantangan dari Teman */}
          <div className={`rounded-3xl border p-5 sm:p-6 space-y-3 ${cardCls}`}>
            <h3 className="font-extrabold text-sm flex items-center gap-2">
              <Link2 className="w-4 h-4 text-indigo-500" /> Punya Link / Kode Tantangan dari Teman?
            </h3>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={pasteInput}
                onChange={(e) => {
                  setPasteInput(e.target.value);
                  if (pasteError) setPasteError(null);
                }}
                placeholder="Tempel link https://mathrush.nekos.my.id/?c=... di sini"
                className={`flex-1 px-4 py-2.5 rounded-xl border text-xs sm:text-sm outline-none ${cardCls}`}
              />
              <button
                onClick={handleJoinFromPaste}
                className="tactile-press px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-extrabold shrink-0 cursor-pointer"
              >
                Buka Duel
              </button>
            </div>
            {pasteError && <div className="text-xs font-bold text-rose-500">{pasteError}</div>}
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 2: MISI HARIAN & MINGGUAN ================= */}
      {subTab === 'quests' && (
        <div key="sub-quests" className={`rounded-3xl border p-5 sm:p-6 animate-screen-in ${cardCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-xl font-extrabold flex items-center gap-2">
                <Award className="w-5 h-5 text-indigo-500" /> Misi & Level XP
              </h2>
              <p className={`text-xs mt-0.5 ${mutedCls}`}>
                Selesaikan misi rutin di Mode Ranked untuk menaikkan Level akunmu.
              </p>
            </div>
            <div
              className={`px-3.5 py-2 rounded-2xl border text-xs font-extrabold tabular-nums ${
                darkMode
                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                  : 'bg-amber-50 border-amber-200 text-amber-700'
              }`}
            >
              Lv.{levelInfo.level} · {profile.questXp.toLocaleString('id-ID')} XP
            </div>
          </div>

          {profile.clockTampered && (
            <div
              className={`p-3.5 rounded-2xl mb-5 text-xs font-bold flex items-center gap-2 ${
                darkMode ? 'bg-rose-500/20 text-rose-300' : 'bg-rose-100 text-rose-700'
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
                    className={`text-xs font-bold px-2.5 py-1 rounded-full tabular-nums ${
                      darkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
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
                              Progres: {progress.toLocaleString('id-ID')} / {q.target.toLocaleString('id-ID')} · Hadiah +
                              {q.xpReward} XP
                            </div>
                          </div>
                          {claimed ? (
                            <span
                              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 ${
                                darkMode ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-100 text-emerald-700'
                              }`}
                            >
                              Selesai ✓
                            </span>
                          ) : ready ? (
                            <button
                              onClick={() => onClaimQuest(q.id, q.type, q.xpReward)}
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
                          className={`h-2 w-full rounded-full mt-3 overflow-hidden ${
                            darkMode ? 'bg-slate-800' : 'bg-slate-200'
                          }`}
                        >
                          <div
                            className={`h-full rounded-full transition-all duration-500 ease-out ${
                              claimed ? 'bg-emerald-500' : 'bg-indigo-600'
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
