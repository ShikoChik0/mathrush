import { Monitor, Moon, Sun, Languages, Compass } from 'lucide-react';
import { useAppPreferences } from '../i18n/AppPreferencesContext';
import type { AppLanguage, AppTheme } from '../services/preferencesService';
import { hapticNav } from '../services/hapticService';

interface PreferencesCardProps {
  onReplayTour?: () => void;
}

export function PreferencesCard({ onReplayTour }: PreferencesCardProps = {}) {
  const { language, theme, darkMode, t, setLanguage, setTheme } = useAppPreferences();

  const cardCls = darkMode
    ? 'bg-slate-900 border-slate-800 shadow-none'
    : 'bg-white border-slate-200/90 shadow-xs';
  const mutedCls = darkMode ? 'text-slate-400' : 'text-slate-500';
  const inactiveCls = darkMode
    ? 'bg-slate-950/60 border-slate-800 text-slate-300 hover:bg-slate-800'
    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100';

  const themeOptions: Array<{ value: AppTheme; label: string; icon: typeof Monitor }> = [
    { value: 'system', label: t.preferences.themes.system, icon: Monitor },
    { value: 'light', label: t.preferences.themes.light, icon: Sun },
    { value: 'dark', label: t.preferences.themes.dark, icon: Moon },
  ];

  const langOptions: Array<{ value: AppLanguage; label: string; badge: string }> = [
    { value: 'id', label: t.preferences.languages.id, badge: 'ID' },
    { value: 'en', label: t.preferences.languages.en, badge: 'EN' },
  ];

  return (
    <div className={`rounded-3xl border p-5 sm:p-6 space-y-5 ${cardCls}`}>
      <div>
        <h3 className="font-extrabold text-base">{t.preferences.title}</h3>
        <p className={`text-xs mt-0.5 ${mutedCls}`}>{t.preferences.subtitle}</p>
      </div>

      {/* Theme Selector */}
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
                data-testid={`theme-option-${opt.value}`}
                onClick={() => {
                  hapticNav();
                  setTheme(opt.value);
                }}
                className={`tactile-press py-2.5 px-2.5 rounded-xl border text-xs font-extrabold flex flex-col sm:flex-row items-center justify-center gap-1.5 cursor-pointer transition ${active
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : inactiveCls
                  }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Language Selector */}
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
                data-testid={`lang-option-${opt.value}`}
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

      {/* Replay Guided Tour */}
      {onReplayTour && (
        <div
          className={`pt-4 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${darkMode ? 'border-slate-800' : 'border-slate-200/80'
            }`}
        >
          <div>
            <div className="text-xs font-extrabold">{t.onboarding.replayLabel}</div>
            <p className={`text-[11px] mt-0.5 ${mutedCls}`}>{t.onboarding.replayDesc}</p>
          </div>
          <button
            type="button"
            data-testid="preferences-replay-tour"
            onClick={() => {
              hapticNav();
              onReplayTour();
            }}
            className={`tactile-press py-2.5 px-3.5 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-2 shrink-0 cursor-pointer transition ${inactiveCls}`}
          >
            <Compass className="w-4 h-4 text-indigo-500" aria-hidden="true" />
            <span>{t.onboarding.replayBtn}</span>
          </button>
        </div>
      )}
    </div>
  );
}
