import { useState } from 'react';
import {
    Sparkles,
    Monitor,
    Moon,
    Sun,
    Languages,
    Volume2,
    VolumeX,
    Smartphone,
    ArrowRight,
} from 'lucide-react';
import { useAppPreferences } from '../i18n/AppPreferencesContext';
import type { AppLanguage, AppTheme } from '../services/preferencesService';
import {
    hapticNav,
    loadHapticLevel,
    previewHapticForLevel,
    saveHapticLevel,
    type HapticLevel,
} from '../services/hapticService';

interface QuickSetupModalProps {
    isOpen: boolean;
    muted: boolean;
    onToggleMuted: () => void;
    onContinueToTour: () => void;
    onSkip: () => void;
}

export function QuickSetupModal({
    isOpen,
    muted,
    onToggleMuted,
    onContinueToTour,
    onSkip,
}: QuickSetupModalProps) {
    const { language, theme, darkMode, t, setLanguage, setTheme } = useAppPreferences();
    const [hapticLevel, setHapticLevel] = useState<HapticLevel>(() => loadHapticLevel());

    if (!isOpen) return null;

    const cardCls = darkMode
        ? 'bg-slate-900 border-slate-800 text-slate-100'
        : 'bg-white border-slate-200 text-slate-900';
    const subCardCls = darkMode
        ? 'bg-slate-950/60 border-slate-800'
        : 'bg-slate-50/90 border-slate-200/80';
    const mutedCls = darkMode ? 'text-slate-400' : 'text-slate-500';
    const inactiveCls = darkMode
        ? 'bg-slate-950/60 border-slate-800 text-slate-300 hover:bg-slate-800'
        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100';

    const langOptions: Array<{ value: AppLanguage; label: string; badge: string }> = [
        { value: 'id', label: t.preferences.languages.id, badge: 'ID' },
        { value: 'en', label: t.preferences.languages.en, badge: 'EN' },
    ];

    const themeOptions: Array<{ value: AppTheme; label: string; icon: typeof Monitor }> = [
        { value: 'system', label: t.preferences.themes.system, icon: Monitor },
        { value: 'light', label: t.preferences.themes.light, icon: Sun },
        { value: 'dark', label: t.preferences.themes.dark, icon: Moon },
    ];

    const hapticOptions: Array<{ value: HapticLevel; label: string }> = [
        { value: 'full', label: t.audioHaptic.hapticLevels.full },
        { value: 'gameplay', label: t.audioHaptic.hapticLevels.gameplay },
        { value: 'off', label: t.audioHaptic.hapticLevels.off },
    ];

    const handleSelectHaptic = (next: HapticLevel) => {
        saveHapticLevel(next);
        setHapticLevel(next);
        previewHapticForLevel(next);
    };

    return (
        <div
            className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label={t.onboarding.quickSetupTitle}
        >
            <div
                className={`w-full max-w-md rounded-3xl border p-5 sm:p-6 space-y-5 shadow-2xl animate-screen-in my-auto ${cardCls}`}
            >
                {/* Header + Tombol Lewati */}
                <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-extrabold text-indigo-500">
                            <Sparkles className="w-3 h-3" aria-hidden="true" />
                            {t.onboarding.quickSetupBadge}
                        </span>
                        <h2 className="text-lg sm:text-xl font-extrabold leading-tight">
                            {t.onboarding.quickSetupTitle}
                        </h2>
                        <p className={`text-xs leading-relaxed ${mutedCls}`}>
                            {t.onboarding.quickSetupSub}
                        </p>
                    </div>
                    <button
                        type="button"
                        data-testid="quick-setup-skip"
                        onClick={() => {
                            hapticNav();
                            onSkip();
                        }}
                        className={`px-2.5 py-1.5 rounded-xl text-xs font-bold shrink-0 cursor-pointer transition ${darkMode
                                ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                            }`}
                    >
                        {t.onboarding.quickSetupSkip}
                    </button>
                </div>

                {/* Bahasa */}
                <div className="space-y-2">
                    <div className={`text-xs font-bold flex items-center gap-1.5 ${mutedCls}`}>
                        <Languages className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t.preferences.languageLabel}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        {langOptions.map((opt) => {
                            const active = language === opt.value;
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => {
                                        hapticNav();
                                        setLanguage(opt.value);
                                    }}
                                    className={`tactile-press py-2.5 px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition ${active
                                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                            : inactiveCls
                                        }`}
                                >
                                    <span
                                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-black tracking-wider ${active
                                                ? 'bg-white/20 text-white'
                                                : darkMode
                                                    ? 'bg-slate-800 text-slate-300'
                                                    : 'bg-slate-200/80 text-slate-700'
                                            }`}
                                    >
                                        {opt.badge}
                                    </span>
                                    <span>{opt.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Tema */}
                <div className="space-y-2">
                    <div className={`text-xs font-bold ${mutedCls}`}>{t.preferences.themeLabel}</div>
                    <div className="grid grid-cols-3 gap-2">
                        {themeOptions.map((opt) => {
                            const Icon = opt.icon;
                            const active = theme === opt.value;
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => {
                                        hapticNav();
                                        setTheme(opt.value);
                                    }}
                                    className={`tactile-press py-2.5 px-2 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition ${active
                                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                            : inactiveCls
                                        }`}
                                >
                                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                    <span className="truncate">{opt.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Suara & Haptic */}
                <div className="space-y-2.5">
                    <div className={`text-xs font-bold ${mutedCls}`}>
                        {t.onboarding.quickSetupAudioLabel}
                    </div>

                    <div
                        className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${subCardCls}`}
                    >
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div
                                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${!muted
                                        ? 'bg-indigo-600 text-white'
                                        : darkMode
                                            ? 'bg-slate-800 text-slate-400'
                                            : 'bg-slate-200 text-slate-500'
                                    }`}
                            >
                                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                            </div>
                            <span className="text-xs font-extrabold truncate">
                                {t.onboarding.quickSetupSound}
                            </span>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={!muted}
                            onClick={() => {
                                hapticNav();
                                onToggleMuted();
                            }}
                            className={`tactile-press px-3 py-1.5 rounded-xl text-xs font-extrabold border shrink-0 cursor-pointer transition ${!muted
                                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                    : inactiveCls
                                }`}
                        >
                            {muted ? t.audioHaptic.soundOff : t.audioHaptic.soundOn}
                        </button>
                    </div>

                    <div className="space-y-1.5">
                        <div className={`text-[11px] font-bold flex items-center gap-1.5 ${mutedCls}`}>
                            <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{t.onboarding.quickSetupHaptic}</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                            {hapticOptions.map((opt) => {
                                const active = hapticLevel === opt.value;
                                return (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => handleSelectHaptic(opt.value)}
                                        className={`tactile-press py-2 px-2 rounded-xl border text-xs font-extrabold cursor-pointer transition ${active
                                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                                : inactiveCls
                                            }`}
                                    >
                                        {opt.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* CTA Lanjut ke Tur */}
                <button
                    type="button"
                    data-testid="quick-setup-continue"
                    onClick={() => {
                        hapticNav();
                        onContinueToTour();
                    }}
                    className="tactile-press w-full py-3.5 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-sm shadow-md shadow-indigo-600/25 border-b-4 border-indigo-800 flex items-center justify-center gap-2 cursor-pointer"
                >
                    <span>{t.onboarding.quickSetupContinue}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
            </div>
        </div>
    );
}
