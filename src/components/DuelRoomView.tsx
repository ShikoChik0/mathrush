import { useEffect, useMemo, useState } from 'react';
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

interface DuelRoomViewProps {
  initialRoom: DuelRoom;
  myPlayerId: string;
  myPlayerName: string;
  darkMode?: boolean;
  onStartPlay: (room: DuelRoom) => void;
  onRoomUpdated?: (room: DuelRoom) => void;
  onClose: () => void;
}

const DIFFICULTY_LABELS: Record<string, string> = {
  basic: 'Mudah (1×)',
  easy: 'Mudah (1×)',
  mudah: 'Mudah (1×)',
  medium: 'Sedang (3×)',
  sedang: 'Sedang (3×)',
  hard: 'Sulit (8×)',
  sulit: 'Sulit (8×)',
  insane: 'Insane (20×)',
};

function formatDurationMs(ms: number | null): string {
  if (ms === null || ms < 0) return '-';
  const totalSec = ms / 1000;
  if (totalSec < 60) return `${totalSec.toFixed(1)} dtk`;
  const mins = Math.floor(totalSec / 60);
  const remSec = (totalSec % 60).toFixed(0).padStart(2, '0');
  return `${mins}m ${remSec}d`;
}

function getStatusBadge(status: DuelPlayerStatus, hasPlayer: boolean, darkMode: boolean) {
  if (!hasPlayer) {
    return {
      text: 'Menunggu lawan',
      cls: darkMode
        ? 'bg-slate-800 text-slate-400 border-slate-700'
        : 'bg-slate-100 text-slate-500 border-slate-200',
      pulse: false,
    };
  }
  if (status === 'finished') {
    return {
      text: 'Selesai',
      cls: darkMode
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200',
      pulse: false,
    };
  }
  if (status === 'playing') {
    return {
      text: 'Sedang mengerjakan...',
      cls: darkMode
        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
        : 'bg-amber-50 text-amber-700 border-amber-200',
      pulse: true,
    };
  }
  return {
    text: 'Belum mulai',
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
  darkMode = false,
  onStartPlay,
  onRoomUpdated,
  onClose,
}: DuelRoomViewProps) {
  const [room, setRoom] = useState<DuelRoom>(initialRoom);
  const [copied, setCopied] = useState(false);
  const [joining, setJoining] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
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

  // Perspektif "Saya" vs "Lawan" (jika spectator: Creator di kiri, Opponent di kanan)
  const leftPlayer = isOpponent
    ? {
        label: 'Kamu',
        name: room.opponent_name ?? myPlayerName,
        status: room.opponent_status,
        score: room.opponent_score,
        correct: room.opponent_correct,
        timeMs: room.opponent_time_ms,
        joined: true,
      }
    : {
        label: isCreator ? 'Kamu (Pembuat)' : 'Pembuat Room',
        name: room.creator_name,
        status: room.creator_status,
        score: room.creator_score,
        correct: room.creator_correct,
        timeMs: room.creator_time_ms,
        joined: true,
      };

  const rightPlayer = isOpponent
    ? {
        label: 'Lawan (Pembuat)',
        name: room.creator_name,
        status: room.creator_status,
        score: room.creator_score,
        correct: room.creator_correct,
        timeMs: room.creator_time_ms,
        joined: true,
      }
    : {
        label: isCreator ? 'Lawan' : 'Penantang',
        name: room.opponent_name ?? 'Menunggu Teman...',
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

  // Masuk ke Layar Hasil jika saya sudah selesai, atau jika saya penonton
  const showResultScreen = myStatus === 'finished' || isSpectator;

  const leftScore = leftPlayer.score ?? 0;
  const rightScore = rightPlayer.score ?? 0;
  const leftCorrect = leftPlayer.correct ?? 0;
  const rightCorrect = rightPlayer.correct ?? 0;
  const leftTime = leftPlayer.timeMs ?? Number.MAX_SAFE_INTEGER;
  const rightTime = rightPlayer.timeMs ?? Number.MAX_SAFE_INTEGER;

  // Penentuan pemenang (Skor > Benar > Waktu tercepat)
  const outcome = useMemo<'win' | 'lose' | 'draw' | null>(() => {
    if (!bothFinished) return null;
    if (leftScore !== rightScore) return leftScore > rightScore ? 'win' : 'lose';
    if (leftCorrect !== rightCorrect) return leftCorrect > rightCorrect ? 'win' : 'lose';
    if (leftTime !== rightTime) return leftTime < rightTime ? 'win' : 'lose';
    return 'draw';
  }, [bothFinished, leftScore, rightScore, leftCorrect, rightCorrect, leftTime, rightTime]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMsg('Gagal menyalin link. Salin manual dari kotak di atas.');
    }
  };

  const handleShareNative = async () => {
    const modeDesc =
      room.mode === 'sprint'
        ? `${room.target_value} Soal Sprint`
        : `${room.target_value} Detik Mode Waktu`;
    const diffDesc = DIFFICULTY_LABELS[room.difficulty.toLowerCase()] ?? room.difficulty;

    const shareTitle = 'Tantangan Duel MathRush ⚡';
    const shareText = `Ayo adu hitung cepat di MathRush (${modeDesc} • ${diffDesc})! Soal kita 100% kembar:`;

    // 1. Di dalam APK Android -> Buka Native Share Sheet (WA, Discord, Telegram, dll.)
    if (Capacitor.isNativePlatform()) {
      try {
        await Share.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
          dialogTitle: 'Bagikan Link Duel MathRush',
        });
        return;
      } catch {
        // Abaikan jika user menutup/batal memilih aplikasi di Share Sheet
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
      setErrorMsg(formatDuelError(err, 'Gagal menyegarkan data room. Cek koneksi internet.'));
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
      setErrorMsg(formatDuelError(err, 'Gagal memulai duel.'));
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

  const leftBadge = getStatusBadge(leftPlayer.status, leftPlayer.joined, darkMode);
  const rightBadge = getStatusBadge(rightPlayer.status, rightPlayer.joined, darkMode);

  const modeLabel =
    room.mode === 'sprint'
      ? `Mode Sprint • ${room.target_value} Soal`
      : `Mode Waktu • ${room.target_value} Detik`;
  const diffLabel = DIFFICULTY_LABELS[room.difficulty.toLowerCase()] ?? room.difficulty;

  return (
    <div className={`rounded-2xl border p-5 shadow-sm ${cardBg}`}>
      {/* Header Room */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600/15 px-2.5 py-1 text-xs font-bold text-indigo-400">
              <span className="h-2 w-2 rounded-full bg-indigo-500" aria-hidden="true" />
              Room #{room.code}
            </span>
            <span className={`text-xs font-medium ${mutedText}`}>
              {modeLabel} • {diffLabel}
            </span>
          </div>
          <h2 className="mt-2 text-lg font-extrabold tracking-tight">
            {showResultScreen ? 'Hasil Duel Live (1 vs 1)' : 'Lobby Duel 1 vs 1'}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            disabled={refreshing}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              darkMode
                ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {refreshing ? 'Menyegarkan...' : 'Segarkan'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              darkMode
                ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                : 'border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            Kembali
          </button>
        </div>
      </div>

      {/* Banner Hasil (hanya muncul di Layar Hasil) */}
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
                <span>Lawan Belum Selesai</span>
              </div>
              <p className="mt-1 text-xs opacity-85">
                Biarkan halaman ini terbuka — skor lawan akan langsung muncul otomatis begitu
                mereka selesai mengerjakan!
              </p>
            </>
          ) : isSpectator ? (
            <p className="text-sm font-extrabold">Duel Selesai — Mode Penonton</p>
          ) : outcome === 'win' ? (
            <>
              <p className="text-base font-extrabold">Kamu Menang Duel!</p>
              <p className="mt-0.5 text-xs opacity-85">
                Skor kamu mengungguli {rightPlayer.name} pada paket soal yang 100% kembar.
              </p>
            </>
          ) : outcome === 'lose' ? (
            <>
              <p className="text-base font-extrabold">{rightPlayer.name} Menang!</p>
              <p className="mt-0.5 text-xs opacity-85">
                Tantang balik dengan membuat Room Duel baru di tab Duel.
              </p>
            </>
          ) : (
            <>
              <p className="text-base font-extrabold">Hasil Seri Sempurna!</p>
              <p className="mt-0.5 text-xs opacity-85">
                Skor dan kecepatan kalian sama persis.
              </p>
            </>
          )}
        </div>
      )}

      {/* Kotak Bagikan Link (muncul di Lobby, atau di Hasil jika lawan belum masuk/selesai) */}
      {(!showResultScreen || !bothFinished) && (
        <div className={`mt-4 rounded-xl border p-3.5 ${subCardBg}`}>
          <p className={`text-xs font-semibold ${mutedText}`}>
            Bagikan link duel ini ke WhatsApp / Discord temanmu:
          </p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              readOnly
              aria-label="Link Room Duel"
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
                onClick={() => void handleCopyLink()}
                className="flex-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-indigo-500 active:scale-[0.98] sm:flex-none cursor-pointer"
              >
                {copied ? 'Tersalin!' : 'Salin Link'}
              </button>
              <button
                type="button"
                onClick={() => void handleShareNative()}
                className={`flex-1 rounded-xl border px-3.5 py-2 text-xs font-bold transition sm:flex-none cursor-pointer ${
                  darkMode
                    ? 'border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                }`}
              >
                Bagikan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Kartu Head-to-Head (1 vs 1) */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2" aria-live="polite">
        {/* Kartu Kiri (Kamu / Pembuat) */}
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
                <p className={`text-[11px] font-medium ${mutedText}`}>Skor Akhir</p>
                <p className="text-3xl font-black text-indigo-500 tabular-nums">
                  {(leftPlayer.score ?? 0).toLocaleString('id-ID')}
                </p>
                <div className={`mt-2 flex items-center gap-3 text-xs tabular-nums ${mutedText}`}>
                  <span>
                    Benar:{' '}
                    <strong className={darkMode ? 'text-slate-200' : 'text-slate-800'}>
                      {leftPlayer.correct ?? 0}
                    </strong>
                  </span>
                  <span>•</span>
                  <span>
                    Waktu:{' '}
                    <strong className={darkMode ? 'text-slate-200' : 'text-slate-800'}>
                      {formatDurationMs(leftPlayer.timeMs)}
                    </strong>
                  </span>
                </div>
              </>
            ) : (
              <div className="py-2">
                <p className={`text-lg font-extrabold ${mutedText}`}>Belum selesai</p>
                <p className={`mt-0.5 text-xs ${mutedText}`}>
                  {leftPlayer.status === 'playing'
                    ? 'Sedang mengerjakan soal duel...'
                    : 'Tekan Mulai untuk mengerjakan soal.'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Kartu Kanan (Lawan) */}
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
                <p className={`text-[11px] font-medium ${mutedText}`}>Skor Akhir</p>
                <p className="text-3xl font-black text-emerald-500 tabular-nums">
                  {(rightPlayer.score ?? 0).toLocaleString('id-ID')}
                </p>
                <div className={`mt-2 flex items-center gap-3 text-xs tabular-nums ${mutedText}`}>
                  <span>
                    Benar:{' '}
                    <strong className={darkMode ? 'text-slate-200' : 'text-slate-800'}>
                      {rightPlayer.correct ?? 0}
                    </strong>
                  </span>
                  <span>•</span>
                  <span>
                    Waktu:{' '}
                    <strong className={darkMode ? 'text-slate-200' : 'text-slate-800'}>
                      {formatDurationMs(rightPlayer.timeMs)}
                    </strong>
                  </span>
                </div>
              </>
            ) : (
              <div className="py-2">
                <p className={`text-lg font-extrabold ${mutedText}`}>Belum selesai</p>
                <p className={`mt-0.5 text-xs ${mutedText}`}>
                  {!rightPlayer.joined
                    ? 'Menunggu lawan membuka link duel.'
                    : rightPlayer.status === 'playing'
                      ? 'Lawan sedang mengerjakan soal sekarang...'
                      : 'Lawan sudah masuk, belum memulai soal.'}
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
            onClick={() => void handleStartDuel()}
            disabled={joining}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
          >
            {joining
              ? 'Menyiapkan Soal Kembar...'
              : isCreator
                ? 'Mulai Kerjakan Sekarang'
                : 'Gabung & Mulai Duel Sekarang'}
          </button>
          <p className={`mt-2 text-center text-[11px] ${mutedText}`}>
            Kamu tidak harus menunggu lawan mulai duluan — siapa saja bisa mengerjakan lebih dulu
            dan skor akhir otomatis tersinkron.
          </p>
        </div>
      )}
    </div>
  );
}
