import { Link } from 'react-router-dom';
import { Zap, Cloud, CloudOff, User, Brain, BookOpen, Swords, Sparkles } from 'lucide-react';
import type { FriendChallengePayload } from '../engine/seededRng';
import type { DuelRoom } from '../services/duelService';
import { DownloadApkCard } from './DownloadApkCard';

interface WelcomeGateProps {
  darkMode: boolean;
  isOnline: boolean;
  pendingChallenge: FriendChallengePayload | null;
  pendingLiveRoom: DuelRoom | null;
  onLoginGoogle: () => void;
  onContinueGuest: () => void;
}

export function WelcomeGate({
  darkMode,
  isOnline,
  pendingChallenge,
  pendingLiveRoom,
  onLoginGoogle,
  onContinueGuest,
}: WelcomeGateProps) {
  const bgMain = darkMode ? 'bg-slate-950 text-slate-100' : 'bg-[#F8FAFC] text-slate-900';
  const cardCls = darkMode
    ? 'bg-slate-900 border-slate-800'
    : 'bg-white border-slate-200/90 shadow-sm';
  const mutedCls = darkMode ? 'text-slate-400' : 'text-slate-500';

  return (
    <div className={`min-h-screen flex flex-col items-center justify-center px-4 py-10 ${bgMain}`}>
      <div className="w-full max-w-md space-y-5 animate-screen-in">
        {/* Brand Header */}
        <div className="text-center space-y-2.5">
          <div className="w-16 h-16 mx-auto rounded-3xl bg-indigo-600 flex items-center justify-center text-white shadow-lg shadow-indigo-600/30">
            <Zap className="w-9 h-9 fill-white" />
          </div>
          <div className="flex items-center justify-center gap-2">
            <h1
              className="text-3xl font-extrabold tracking-tight text-indigo-600"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              MathRush
            </h1>
            <span
              className={`text-xs font-extrabold px-2 py-0.5 rounded-lg ${darkMode ? 'bg-indigo-500/20 text-indigo-300' : 'bg-indigo-100 text-indigo-700'
                }`}
            >
              ID v2.1
            </span>
          </div>
          <p className={`text-sm leading-relaxed ${mutedCls}`}>
            Latih kecepatan berhitung mental dari dasar hingga level Insane dengan AI Coach & Perpustakaan Trik.
          </p>
        </div>

        {/* Banner Khusus jika datang dari Link Tantangan Teman */}
        {(pendingLiveRoom || pendingChallenge) && (
          <div
            className={`rounded-2xl border-2 p-4 text-center space-y-1 ${darkMode
                ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}
          >
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-600">
              <Swords className="w-4 h-4" aria-hidden="true" /> Tantangan Masuk!
            </div>
            {pendingLiveRoom ? (
              <div className="text-sm font-bold">
                {pendingLiveRoom.creator_name} menantangmu di Room #{pendingLiveRoom.code} (
                {pendingLiveRoom.mode === 'time'
                  ? `${pendingLiveRoom.target_value} Detik`
                  : `${pendingLiveRoom.target_value} Soal`}
                )
              </div>
            ) : pendingChallenge ? (
              <div className="text-sm font-bold">
                {pendingChallenge.creatorName} menantangmu di {pendingChallenge.count} soal (Skor:{' '}
                {pendingChallenge.creatorScore.toLocaleString('id-ID')})
              </div>
            ) : null}
            <div className="text-xs opacity-80">Pilih masuk di bawah untuk langsung menuju lobby duel soal kembar.</div>
          </div>
        )}

        {/* Main Choice Card */}
        <div className={`rounded-3xl border p-6 space-y-4 ${cardCls}`}>
          {/* 3 Feature Highlights */}
          <div className="grid grid-cols-3 gap-2 text-center pb-2">
            {[
              { icon: Brain, label: 'AI Coach', color: 'text-indigo-500' },
              { icon: BookOpen, label: '14+ Trik', color: 'text-emerald-500' },
              { icon: Swords, label: 'Adu Link', color: 'text-amber-500' },
            ].map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.label}
                  className={`p-2.5 rounded-2xl border ${darkMode ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200/70'
                    }`}
                >
                  <Icon className={`w-5 h-5 mx-auto mb-1 ${f.color}`} />
                  <div className="text-[11px] font-bold">{f.label}</div>
                </div>
              );
            })}
          </div>

          {/* Primary: Login Google */}
          <button
            onClick={onLoginGoogle}
            disabled={!isOnline}
            className="tactile-press w-full py-3.5 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-extrabold text-sm shadow-md shadow-indigo-600/25 border-b-4 border-indigo-800 flex items-center justify-center gap-2.5 cursor-pointer"
          >
            {isOnline ? (
              <>
                <Cloud className="w-4 h-4" />
                Masuk dengan Google (Cloud & Top 10)
              </>
            ) : (
              <>
                <CloudOff className="w-4 h-4" />
                Login Google (Butuh Koneksi Internet)
              </>
            )}
          </button>

          <div className="flex items-center gap-3">
            <div className={`h-px flex-1 ${darkMode ? 'bg-slate-800' : 'bg-slate-200'}`} />
            <span className={`text-[11px] font-bold uppercase ${mutedCls}`}>atau</span>
            <div className={`h-px flex-1 ${darkMode ? 'bg-slate-800' : 'bg-slate-200'}`} />
          </div>

          {/* Secondary: Guest Offline */}
          <button
            onClick={onContinueGuest}
            className={`tactile-press w-full py-3.5 px-4 rounded-2xl border-2 font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer ${darkMode
                ? 'bg-slate-950/50 border-slate-700 text-slate-200 hover:border-indigo-500'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-indigo-400 hover:text-indigo-600'
              }`}
          >
            <User className="w-4 h-4" />
            Lanjut sebagai Tamu (100% Offline)
          </button>

          <DownloadApkCard darkMode={darkMode} compact />

          <div
            className={`p-3 rounded-2xl text-[11px] leading-relaxed flex items-start gap-2 ${darkMode ? 'bg-slate-950/70 text-slate-400' : 'bg-indigo-50/60 text-slate-600'
              }`}
          >
            <Sparkles className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
            <span>
              Main sebagai Tamu tetap bisa memakai semua fitur (AI Coach, Trik, Adu Link). Kamu bisa login Google kapan saja nanti tanpa kehilangan progres lokal.
            </span>
          </div>
        </div>

        {/* Footer Legal */}
        <div className={`text-center text-xs space-x-3 ${mutedCls}`}>
          <Link to="/privacy" className="hover:underline">
            Kebijakan Privasi
          </Link>
          <span>·</span>
          <Link to="/terms" className="hover:underline">
            Syarat & Ketentuan
          </Link>
        </div>
      </div>
    </div>
  );
}
