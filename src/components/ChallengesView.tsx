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
  Copy,
  Share2,
  Clock,
  Flame,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import {
  QUEST_DEFINITIONS,
  type LocalProfile,
  type LocalQuestState,
} from '../db/localDb';
import type { Difficulty } from '../engine/mathrushEngine';
import type { FriendChallengePayload } from '../engine/seededRng';
import {
  buildDuelShareUrl,
  type DuelRoom,
  type DuelRoomMode,
} from '../services/duelService';
import { isSupabaseConfigured } from '../lib/supabase';

interface ChallengesViewProps {
  darkMode: boolean;
  isOnline: boolean;
  initialSubTab?: 'duel' | 'quests';
  profile: LocalProfile;
  myDuelPlayerId: string;
  levelInfo: { level: number; rankTitle: string };
  questStates: Record<string, LocalQuestState>;
  wibCountdowns: { dailyText: string; weeklyText: string };
  pendingChallenge: FriendChallengePayload | null;
  pendingLiveRoom: DuelRoom | null;
  duelRoomHistory: DuelRoom[];
  duelHistoryLoading: boolean;
  isCreatingRoom: boolean;
  isStartingDuel: boolean;
  onDismissPending: () => void;
  onDismissLiveRoom: () => void;
  onClaimQuest: (questId: string, type: 'daily' | 'weekly', xpReward: number) => void;
  onCreateLiveRoom: (mode: DuelRoomMode, difficulty: Difficulty, targetValue: number) => Promise<void>;
  onStartLiveRoom: (room: DuelRoom) => Promise<void>;
  onViewLiveResult: (room: DuelRoom) => void;
  onOpenCodeOrLink: (rawInput: string) => Promise<boolean>;
  onRefreshDuelHistory: () => void;
  onAcceptFriendDuel: (payload: FriendChallengePayload) => void;
  onShowToast: (msg: string) => void;
}

const DIFF_LABELS: Record<Difficulty, string> = {
  easy: 'Mudah (1x)',
  medium: 'Sedang (3x)',
  hard: 'Sulit (8x)',
  insane: 'Insane (20x)',
};

function formatRoomSpec(room: DuelRoom): string {
  const modeText =
    room.mode === 'time' ? `Mode Waktu · ${room.target_value} Detik` : `Mode Sprint · ${room.target_value} Soal`;
  const diffText = DIFF_LABELS[room.difficulty] ?? room.difficulty;
  return `${modeText} · ${diffText}`;
}

export function ChallengesView({
  darkMode,
  isOnline,
  initialSubTab = 'duel',
  profile,
  myDuelPlayerId,
  levelInfo,
  questStates,
  wibCountdowns,
  pendingChallenge,
  pendingLiveRoom,
  duelRoomHistory,
  duelHistoryLoading,
  isCreatingRoom,
  isStartingDuel,
  onDismissPending,
  onDismissLiveRoom,
  onClaimQuest,
  onCreateLiveRoom,
  onStartLiveRoom,
  onViewLiveResult,
  onOpenCodeOrLink,
  onRefreshDuelHistory,
  onAcceptFriendDuel,
  onShowToast,
}: ChallengesViewProps) {
  const [subTab, setSubTab] = useState<'duel' | 'quests'>(initialSubTab);
  const [duelMode, setDuelMode] = useState<DuelRoomMode>('sprint');
  const [duelDiff, setDuelDiff] = useState<Difficulty>('medium');
  const [duelSprintCount, setDuelSprintCount] = useState<number>(10);
  const [duelTimeSec, setDuelTimeSec] = useState<number>(60);
  const [pasteInput, setPasteInput] = useState<string>('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [isOpeningPaste, setIsOpeningPaste] = useState<boolean>(false);

  useEffect(() => {
    if (pendingChallenge || pendingLiveRoom) setSubTab('duel');
  }, [pendingChallenge, pendingLiveRoom]);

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

  const handleJoinFromPaste = async () => {
    if (!pasteInput.trim()) {
      setPasteError('Masukkan link atau kode room duel terlebih dahulu.');
      return;
    }
    setPasteError(null);
    setIsOpeningPaste(true);
    try {
      const ok = await onOpenCodeOrLink(pasteInput);
      if (ok) {
        setPasteInput('');
      } else {
        setPasteError('Link atau kode room tidak valid / tidak ditemukan.');
      }
    } finally {
      setIsOpeningPaste(false);
    }
  };

  const handleCopyRoomLink = async (roomCode: string) => {
    const url = buildDuelShareUrl(roomCode);
    try {
      await navigator.clipboard.writeText(url);
      onShowToast('Link Room Duel disalin! Kirim ke temanmu sekarang.');
    } catch {
      onShowToast('Gagal menyalin otomatis — salin manual dari kotak link.');
    }
  };

  const handleShareRoomLink = async (room: DuelRoom) => {
    const url = buildDuelShareUrl(room.code);
    const text = `Ayo adu cepat hitung di MathRush (${formatRoomSpec(room)})! Buka room ${room.code}:`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `Duel MathRush #${room.code}`, text, url });
        return;
      } catch {
        // User membatalkan native share
      }
    }
    await handleCopyRoomLink(room.code);
  };

  const canUseLiveDuel = isOnline && isSupabaseConfigured;

  // Hitung role & status lobby untuk room aktif
  const renderLiveLobbyCard = (room: DuelRoom) => {
    const isCreator = room.creator_id === myDuelPlayerId;
    const isOpponent = room.opponent_id === myDuelPlayerId;
    const isFullThirdParty = !isCreator && !isOpponent && Boolean(room.opponent_id);
    const myStatus = isCreator ? room.creator_status : isOpponent ? room.opponent_status : 'waiting';
    const roomUrl = buildDuelShareUrl(room.code);

    return (
      <div
        className={`rounded-3xl border-2 p-5 sm:p-6 space-y-4 ${
          darkMode
            ? 'bg-indigo-500/10 border-indigo-500/50'
            : 'bg-indigo-50/80 border-indigo-300 shadow-sm'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-indigo-500">
                <Swords className="w-4 h-4" aria-hidden="true" /> Room Duel 1 vs 1
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-lg text-xs font-mono font-extrabold ${
                  darkMode ? 'bg-slate-800 text-indigo-300' : 'bg-white text-indigo-700 border border-indigo-200'
                }`}
              >
                #{room.code}
              </span>
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold mt-1">
              {isCreator
                ? 'Room Duel Siap Dimainkan!'
                : `${room.creator_name} menantangmu berduel!`}
            </h3>
            <p className={`text-xs mt-1 ${mutedCls}`}>
              <strong>{formatRoomSpec(room)}</strong> · Urutan soal 100% kembar dan skor lawan terupdate otomatis.
            </p>
          </div>
          <button
            type="button"
            onClick={onDismissLiveRoom}
            aria-label="Tutup kartu room duel"
            className={`p-2 rounded-xl border cursor-pointer ${pillInactive}`}
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Share Link Room */}
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            readOnly
            aria-label="Link Room Duel"
            value={roomUrl}
            onClick={(e) => (e.target as HTMLInputElement).select()}
            className={`flex-1 px-3.5 py-2.5 rounded-xl border text-xs font-mono ${cardCls}`}
          />
          <button
            type="button"
            onClick={() => void handleCopyRoomLink(room.code)}
            className="tactile-press px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Copy className="w-4 h-4" aria-hidden="true" /> Salin Link
          </button>
          <button
            type="button"
            onClick={() => void handleShareRoomLink(room)}
            className={`tactile-press px-4 py-2.5 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer ${cardCls}`}
          >
            <Share2 className="w-4 h-4" aria-hidden="true" /> Bagikan
          </button>
        </div>

        {/* Status 2 Pemain Live */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" aria-live="polite">
          <div className={`p-3.5 rounded-2xl border ${cardCls}`}>
            <div className={`text-[11px] font-bold ${mutedCls}`}>
              Pembuat Room {isCreator ? '(Kamu)' : ''}
            </div>
            <div className="font-extrabold text-sm truncate mt-0.5">{room.creator_name}</div>
            <div className="mt-1.5 text-xs font-semibold flex items-center gap-1.5">
              {room.creator_status === 'finished' ? (
                <span className="text-emerald-500 flex items-center gap-1 tabular-nums">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Selesai · {(room.creator_score ?? 0).toLocaleString('id-ID')} pts
                </span>
              ) : room.creator_status === 'playing' ? (
                <span className="text-amber-500 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" aria-hidden="true" />
                  Sedang mengerjakan...
                </span>
              ) : (
                <span className={mutedCls}>Belum mulai mengerjakan</span>
              )}
            </div>
          </div>

          <div className={`p-3.5 rounded-2xl border ${cardCls}`}>
            <div className={`text-[11px] font-bold ${mutedCls}`}>
              Lawan {isOpponent ? '(Kamu)' : ''}
            </div>
            <div className="font-extrabold text-sm truncate mt-0.5">
              {room.opponent_name ?? 'Menunggu Teman...'}
            </div>
            <div className="mt-1.5 text-xs font-semibold flex items-center gap-1.5">
              {room.opponent_status === 'finished' ? (
                <span className="text-emerald-500 flex items-center gap-1 tabular-nums">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Selesai · {(room.opponent_score ?? 0).toLocaleString('id-ID')} pts
                </span>
              ) : room.opponent_status === 'playing' ? (
                <span className="text-amber-500 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" aria-hidden="true" />
                  Sedang mengerjakan...
                </span>
              ) : (
                <span className={mutedCls}>Menunggu teman buka link...</span>
              )}
            </div>
          </div>
        </div>

        {/* Tombol Aksi Utama */}
        {isFullThirdParty ? (
          <div
            className={`p-3.5 rounded-2xl border text-xs font-bold text-center ${
              darkMode ? 'bg-rose-500/10 border-rose-500/30 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            Room duel 1 vs 1 ini sudah diisi oleh {room.creator_name} dan {room.opponent_name}. Buat room baru di bawah untuk bermain!
          </div>
        ) : myStatus === 'finished' ? (
          <button
            type="button"
            onClick={() => onViewLiveResult(room)}
            className="tactile-press w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer border-b-4 border-emerald-800"
          >
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Lihat Hasil Live Duel
          </button>
        ) : (
          <button
            type="button"
            disabled={isStartingDuel || !canUseLiveDuel}
            onClick={() => void onStartLiveRoom(room)}
            className="tactile-press w-full py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer border-b-4 border-amber-700"
          >
            <Play className="w-4 h-4 fill-slate-950" aria-hidden="true" />
            {isStartingDuel
              ? 'Mempersiapkan Room...'
              : isCreator
              ? 'Mulai Kerjakan Sekarang'
              : 'Mulai Duel Sekarang'}
          </button>
        )}
      </div>
    );
  };

  return (
    <div key="screen-challenges" className="space-y-4 animate-screen-in">
      {/* Sub-Tab Switcher: Adu Link Teman | Misi Harian & Mingguan */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setSubTab('duel')}
          className={`tactile-press py-3 px-4 rounded-2xl text-xs sm:text-sm font-extrabold border flex items-center justify-center gap-2 cursor-pointer ${
            subTab === 'duel' ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : pillInactive
          }`}
        >
          <Swords className="w-4 h-4" aria-hidden="true" /> Adu Link Teman
        </button>
        <button
          type="button"
          onClick={() => setSubTab('quests')}
          className={`relative tactile-press py-3 px-4 rounded-2xl text-xs sm:text-sm font-extrabold border flex items-center justify-center gap-2 cursor-pointer ${
            subTab === 'quests' ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : pillInactive
          }`}
        >
          <Award className="w-4 h-4" aria-hidden="true" /> Misi (XP)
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
          {/* Kartu Lobby Room Duel Live */}
          {pendingLiveRoom && renderLiveLobbyCard(pendingLiveRoom)}

          {/* Fallback: Kartu Tantangan Lama (Format Base64 Ghost Challenge) */}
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
                    <Swords className="w-4 h-4" aria-hidden="true" /> Tantangan Masuk untuk Kamu!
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
                  type="button"
                  onClick={onDismissPending}
                  aria-label="Tutup tantangan masuk"
                  className={`p-2 rounded-xl border cursor-pointer ${pillInactive}`}
                >
                  <X className="w-4 h-4" aria-hidden="true" />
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
                type="button"
                onClick={() => onAcceptFriendDuel(pendingChallenge)}
                className="tactile-press w-full py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer border-b-4 border-amber-700"
              >
                <Play className="w-4 h-4 fill-slate-950" aria-hidden="true" /> Terima Tantangan & Kalahkan Skornya!
              </button>
            </div>
          )}

          {/* Buat Room Duel Baru (Bisa Kirim Link Duluan & Skor Live!) */}
          <div className={`rounded-3xl border p-5 sm:p-6 space-y-5 ${cardCls}`}>
            <div>
              <h2 className="text-xl font-extrabold flex items-center gap-2">
                <Users className="w-5 h-5 text-indigo-500" aria-hidden="true" /> Buat Room Duel 1 vs 1 (Live)
              </h2>
              <p className={`text-xs mt-1 leading-relaxed ${mutedCls}`}>
                Buat room &amp; kirim link ke WhatsApp atau Discord temanmu terlebih dahulu. Kalian bebas mulai duluan atau barengan—soal dijamin <strong>100% kembar</strong> dan skor lawan muncul otomatis secara <em>real-time</em>!
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <div className={`text-xs font-bold mb-2 ${mutedCls}`}>1. Pilih Mode Duel:</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDuelMode('sprint')}
                    className={`tactile-press py-2.5 px-3 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1.5 cursor-pointer ${
                      duelMode === 'sprint' ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : pillInactive
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5" aria-hidden="true" /> Mode Sprint (Jumlah Soal)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDuelMode('time')}
                    className={`tactile-press py-2.5 px-3 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1.5 cursor-pointer ${
                      duelMode === 'time' ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : pillInactive
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" /> Mode Waktu (Durasi)
                  </button>
                </div>
              </div>

              <div>
                <div className={`text-xs font-bold mb-2 ${mutedCls}`}>
                  {duelMode === 'sprint' ? '2. Pilih Jumlah Soal Kembar:' : '2. Pilih Durasi Duel:'}
                </div>
                {duelMode === 'sprint' ? (
                  <div className="flex flex-wrap gap-2">
                    {[10, 15, 25].map((cnt) => (
                      <button
                        type="button"
                        key={cnt}
                        onClick={() => setDuelSprintCount(cnt)}
                        className={`tactile-press px-4 py-2 rounded-xl text-xs font-extrabold border tabular-nums cursor-pointer ${
                          duelSprintCount === cnt ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : pillInactive
                        }`}
                      >
                        {cnt} Soal
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {[30, 60, 120].map((sec) => (
                      <button
                        type="button"
                        key={sec}
                        onClick={() => setDuelTimeSec(sec)}
                        className={`tactile-press px-4 py-2 rounded-xl text-xs font-extrabold border tabular-nums cursor-pointer ${
                          duelTimeSec === sec ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : pillInactive
                        }`}
                      >
                        {sec} Detik
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className={`text-xs font-bold mb-2 ${mutedCls}`}>3. Pilih Tingkat Kesulitan:</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['easy', 'medium', 'hard', 'insane'] as Difficulty[]).map((d) => (
                    <button
                      type="button"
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
            </div>

            {!canUseLiveDuel && (
              <div
                className={`p-3 rounded-2xl text-xs font-semibold ${
                  darkMode ? 'bg-amber-500/10 text-amber-300' : 'bg-amber-50 text-amber-800'
                }`}
              >
                {!isSupabaseConfigured
                  ? 'Konfigurasi Supabase belum aktif di .env.'
                  : 'Mode Offline aktif — hubungkan internet untuk membuat Room Duel Live.'}
              </div>
            )}

            <button
              type="button"
              disabled={!canUseLiveDuel || isCreatingRoom}
              onClick={() =>
                void onCreateLiveRoom(
                  duelMode,
                  duelDiff,
                  duelMode === 'sprint' ? duelSprintCount : duelTimeSec
                )
              }
              className="tactile-press w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer border-b-4 border-indigo-800 shadow-md shadow-indigo-600/20"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              {isCreatingRoom
                ? 'Membuat Room Duel...'
                : `Buat Room & Dapatkan Link (${
                    duelMode === 'sprint' ? `${duelSprintCount} Soal` : `${duelTimeSec} Detik`
                  })`}
            </button>

            <div className={`text-[11px] text-center ${mutedCls}`}>
              Fair Play: Skor Room Duel dihitung adil untuk Head-to-Head, namun tidak dikirim ke Top 10 Global.
            </div>
          </div>

          {/* Tempel Link / Kode Room dari Teman */}
          <div className={`rounded-3xl border p-5 sm:p-6 space-y-3 ${cardCls}`}>
            <h3 className="font-extrabold text-sm flex items-center gap-2">
              <Link2 className="w-4 h-4 text-indigo-500" aria-hidden="true" /> Punya Link / Kode Room dari Teman?
            </h3>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                aria-label="Link atau kode room duel"
                value={pasteInput}
                onChange={(e) => {
                  setPasteInput(e.target.value);
                  if (pasteError) setPasteError(null);
                }}
                placeholder="Tempel link https://mathrush.nekos.my.id/?c=... atau kode 6 huruf"
                className={`flex-1 px-4 py-2.5 rounded-xl border text-xs sm:text-sm outline-none ${cardCls}`}
              />
              <button
                type="button"
                disabled={isOpeningPaste}
                onClick={() => void handleJoinFromPaste()}
                className="tactile-press px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-extrabold shrink-0 cursor-pointer disabled:opacity-50"
              >
                {isOpeningPaste ? 'Memuat...' : 'Buka Duel'}
              </button>
            </div>
            {pasteError && <div className="text-xs font-bold text-rose-500">{pasteError}</div>}
          </div>

          {/* Riwayat Room Duel Aktif & Selesai */}
          {canUseLiveDuel && (
            <div className={`rounded-3xl border p-5 sm:p-6 space-y-3 ${cardCls}`}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-extrabold text-sm">Riwayat Room Duel Terbaru</h3>
                  <p className={`text-[11px] ${mutedCls}`}>
                    Cek status atau hasil akhir room duel yang pernah kamu buat atau ikuti.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onRefreshDuelHistory}
                  disabled={duelHistoryLoading}
                  className={`tactile-press px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${pillInactive}`}
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${duelHistoryLoading ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Segarkan
                </button>
              </div>

              {duelHistoryLoading && duelRoomHistory.length === 0 ? (
                <div className={`py-5 text-center text-xs ${mutedCls}`}>Memuat riwayat room duel...</div>
              ) : duelRoomHistory.length === 0 ? (
                <div className={`py-5 text-center text-xs ${mutedCls}`}>
                  Belum ada riwayat Room Duel. Buat room pertama kamu di atas!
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
                      ? room.opponent_name ?? 'Menunggu Teman'
                      : room.creator_name;

                    let badgeText = 'Belum Selesai';
                    let badgeCls = darkMode
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'bg-amber-100 text-amber-800';

                    if (myStatus !== 'finished') {
                      badgeText = 'Belum Kamu Mulai';
                      badgeCls = darkMode
                        ? 'bg-indigo-500/20 text-indigo-300'
                        : 'bg-indigo-100 text-indigo-700';
                    } else if (oppStatus === 'finished' && myScore !== null && oppScore !== null) {
                      if (myScore > oppScore) {
                        badgeText = `Menang (${myScore.toLocaleString('id-ID')} vs ${oppScore.toLocaleString('id-ID')})`;
                        badgeCls = darkMode
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-emerald-100 text-emerald-700';
                      } else if (myScore < oppScore) {
                        badgeText = `Kalah (${myScore.toLocaleString('id-ID')} vs ${oppScore.toLocaleString('id-ID')})`;
                        badgeCls = darkMode
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-rose-100 text-rose-700';
                      } else {
                        badgeText = `Seri (${myScore.toLocaleString('id-ID')})`;
                        badgeCls = darkMode
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-amber-100 text-amber-800';
                      }
                    } else {
                      badgeText =
                        oppStatus === 'playing'
                          ? `Lawan Sedang Main · Skor Kamu ${myScore?.toLocaleString('id-ID') ?? 0}`
                          : `Lawan Belum Selesai · Skor Kamu ${myScore?.toLocaleString('id-ID') ?? 0}`;
                    }

                    return (
                      <button
                        type="button"
                        key={room.id}
                        onClick={() => {
                          if (myStatus === 'finished') {
                            onViewLiveResult(room);
                          } else {
                            void onOpenCodeOrLink(room.code);
                          }
                        }}
                        className={`tactile-press w-full p-3.5 rounded-2xl border text-left flex flex-wrap items-center justify-between gap-2 cursor-pointer ${subCardCls}`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold">
                            <span className="font-mono text-indigo-500">#{room.code}</span>
                            <span className="truncate">vs {oppName}</span>
                          </div>
                          <div className={`text-[11px] mt-0.5 ${mutedCls}`}>{formatRoomSpec(room)}</div>
                        </div>
                        <span className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold tabular-nums ${badgeCls}`}>
                          {badgeText}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================= SUB-TAB 2: MISI HARIAN & MINGGUAN ================= */}
      {subTab === 'quests' && (
        <div key="sub-quests" className={`rounded-3xl border p-5 sm:p-6 animate-screen-in ${cardCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-xl font-extrabold flex items-center gap-2">
                <Award className="w-5 h-5 text-indigo-500" aria-hidden="true" /> Misi & Level XP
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
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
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
                              type="button"
                              onClick={() => onClaimQuest(q.id, q.type, q.xpReward)}
                              disabled={profile.clockTampered}
                              className="tactile-press px-4 py-2 rounded-xl text-xs font-extrabold bg-amber-500 hover:bg-amber-600 text-slate-950 shrink-0 cursor-pointer disabled:opacity-50 shadow-xs"
                            >
                              Klaim +{q.xpReward} XP
                            </button>
                          ) : (
                            <ChevronRight className={`w-4 h-4 shrink-0 ${mutedCls}`} aria-hidden="true" />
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
