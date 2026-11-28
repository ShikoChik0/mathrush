import { useState } from 'react';
import { Volume2, VolumeX, Smartphone } from 'lucide-react';
import { useAppPreferences } from '../i18n/AppPreferencesContext';
import {
  hapticNav,
  loadHapticLevel,
  previewHapticForLevel,
  saveHapticLevel,
  type HapticLevel,
} from '../services/hapticService';

interface AudioHapticCardProps {
  muted: boolean;
  onToggleMuted: () => void;
}

export function AudioHapticCard({ muted, onToggleMuted }: AudioHapticCardProps) {
  const { darkMode, t } = useAppPreferences();
  const [hapticLevel, setHapticLevel] = useState<HapticLevel>(() => loadHapticLevel());

  const cardCls = darkMode
    ? 'bg-slate-900 border-slate-800 shadow-none'
    : 'bg-white border-slate-200/90 shadow-xs';
  const subCardCls = darkMode
    ? 'bg-slate-950/60 border-slate-800'
    : 'bg-slate-50/90 border-slate-200/80';
  const mutedCls = darkMode ? 'text-slate-400' : 'text-slate-500';
  const inactiveCls = darkMode
    ? 'bg-slate-950/60 border-slate-800 text-slate-300 hover:bg-slate-800'
    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100';

  const handleSelectHaptic = (next: HapticLevel) => {
    saveHapticLevel(next);
    setHapticLevel(next);
    previewHapticForLevel(next);
  };

  const hapticOptions: Array<{ value: HapticLevel; label: string }> = [
    { value: 'full', label: t.audioHaptic.hapticLevels.full },
    { value: 'gameplay', label: t.audioHaptic.hapticLevels.gameplay },
    { value: 'off', label: t.audioHaptic.hapticLevels.off },
  ];

  return (
    <div className={`rounded-3xl border p-5 sm:p-6 space-y-5 ${cardCls}`} data-testid="audio-haptic-card">
      <div>
        <h3 className="font-extrabold text-base">{t.audioHaptic.title}</h3>
        <p className={`text-xs mt-0.5 ${mutedCls}`}>{t.audioHaptic.subtitle}</p>
      </div>

      {/* Sound FX Toggle */}
      <div className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${subCardCls}`}>
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              !muted
                ? 'bg-indigo-600 text-white'
                : darkMode
                ? 'bg-slate-800 text-slate-400'
                : 'bg-slate-200 text-slate-500'
            }`}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold">{t.audioHaptic.soundLabel}</div>
            <div className={`text-[11px] truncate ${mutedCls}`}>{t.audioHaptic.soundDesc}</div>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={!muted}
          data-testid="sound-toggle-btn"
          onClick={() => {
            hapticNav();
            onToggleMuted();
          }}
          className={`tactile-press px-3.5 py-2 rounded-xl text-xs font-extrabold border shrink-0 cursor-pointer transition ${
            !muted
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
              : inactiveCls
          }`}
        >
          {muted ? t.audioHaptic.soundOff : t.audioHaptic.soundOn}
        </button>
      </div>

      {/* 3-Level Haptic Selector */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className={`text-xs font-bold flex items-center gap-1.5 ${mutedCls}`}>
            <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.audioHaptic.hapticLabel}</span>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {hapticOptions.map((opt) => {
            const active = hapticLevel === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                data-testid={`haptic-option-${opt.value}`}
                onClick={() => handleSelectHaptic(opt.value)}
                className={`tactile-press py-2.5 px-2.5 rounded-xl border text-xs font-extrabold cursor-pointer transition ${
                  active
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : inactiveCls
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <p className={`text-[11px] ${mutedCls}`}>{t.audioHaptic.hapticDesc}</p>
      </div>
    </div>
  );
}
