import { useState } from 'react';
import { Bell, BellOff, Clock, ShieldCheck, AlertCircle } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { useAppPreferences } from '../i18n/AppPreferencesContext';
import { hapticNav } from '../services/hapticService';
import {
  disableNotifications,
  enableNotificationsWithPermission,
  getWebPushStatus,
  updateAndApplyNotificationSettings,
  type NotificationSettings,
  type NotifTimePreset,
} from '../services/notificationService';

interface NotificationsCardProps {
  settings: NotificationSettings;
  gamesPlayed: number;
  questXp: number;
  recommendedTrickId: string;
  recommendedTrickTitle: string;
  playerId?: string | null;
  isLoggedIn: boolean;
  onSettingsChange: (next: NotificationSettings) => void;
  onToast?: (msg: string) => void;
}

export function NotificationsCard({
  settings,
  gamesPlayed,
  questXp,
  recommendedTrickId,
  recommendedTrickTitle,
  playerId,
  isLoggedIn,
  onSettingsChange,
  onToast,
}: NotificationsCardProps) {
  const { language, darkMode, t } = useAppPreferences();
  const [busy, setBusy] = useState(false);

  const pushInfo = getWebPushStatus();
  const isNative = Capacitor.isNativePlatform();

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

  const contextData = {
    gamesPlayed,
    questXp,
    recommendedTrickId,
    recommendedTrickTitle,
  };

  const handleToggleMaster = async () => {
    if (busy) return;
    hapticNav();
    setBusy(true);
    try {
      if (!settings.enabled) {
        const res = await enableNotificationsWithPermission(
          settings,
          language,
          contextData,
          playerId
        );
        onSettingsChange(res.settings);
        if (res.denied) {
          onToast?.(t.notifications.softAskBlockedToast);
        } else if (res.ok) {
          onToast?.(t.notifications.softAskEnabledToast);
        }
      } else {
        const next = await disableNotifications(settings);
        onSettingsChange(next);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCategory = async (
    key: 'daily' | 'weekly' | 'studyTip' | 'duel'
  ) => {
    if (!settings.enabled) return;
    hapticNav();
    const updated = await updateAndApplyNotificationSettings(
      { ...settings, [key]: !settings[key] },
      language,
      contextData
    );
    onSettingsChange(updated);
  };

  const handleSelectPreset = async (preset: NotifTimePreset) => {
    if (!settings.enabled) return;
    hapticNav();
    const updated = await updateAndApplyNotificationSettings(
      { ...settings, timePreset: preset },
      language,
      contextData
    );
    onSettingsChange(updated);
  };

  const categories: Array<{
    key: 'daily' | 'weekly' | 'studyTip' | 'duel';
    label: string;
    desc: string;
  }> = [
    {
      key: 'daily',
      label: t.notifications.dailyLabel,
      desc: t.notifications.dailyDesc,
    },
    {
      key: 'weekly',
      label: t.notifications.weeklyLabel,
      desc: t.notifications.weeklyDesc,
    },
    {
      key: 'studyTip',
      label: t.notifications.studyLabel,
      desc: t.notifications.studyDesc,
    },
    {
      key: 'duel',
      label: t.notifications.duelLabel,
      desc: t.notifications.duelDesc,
    },
  ];

  const presets: Array<{ value: NotifTimePreset; label: string }> = [
    { value: 'morning', label: t.notifications.presets.morning },
    { value: 'afternoon', label: t.notifications.presets.afternoon },
    { value: 'evening', label: t.notifications.presets.evening },
  ];

  return (
    <div
      className={`rounded-3xl border p-5 sm:p-6 space-y-5 ${cardCls}`}
      data-testid="notifications-card"
    >
      <div>
        <h3 className="font-extrabold text-base">{t.notifications.title}</h3>
        <p className={`text-xs mt-0.5 ${mutedCls}`}>{t.notifications.subtitle}</p>
      </div>

      {/* Master Toggle */}
      <div className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${subCardCls}`}>
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              settings.enabled
                ? 'bg-indigo-600 text-white'
                : darkMode
                ? 'bg-slate-800 text-slate-400'
                : 'bg-slate-200 text-slate-500'
            }`}
          >
            {settings.enabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold">{t.notifications.masterLabel}</div>
            <div className={`text-[11px] truncate ${mutedCls}`}>{t.notifications.masterDesc}</div>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.enabled}
          disabled={busy}
          data-testid="notif-master-toggle"
          onClick={() => void handleToggleMaster()}
          className={`tactile-press px-3.5 py-2 rounded-xl text-xs font-extrabold border shrink-0 cursor-pointer disabled:opacity-60 transition ${
            settings.enabled
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
              : inactiveCls
          }`}
        >
          {settings.enabled ? t.audioHaptic.soundOn : t.audioHaptic.soundOff}
        </button>
      </div>

      {/* Permission / Platform Status Hints */}
      {pushInfo.status === 'denied' && (
        <div
          className={`p-3 rounded-2xl border text-xs font-semibold flex items-start gap-2 ${
            darkMode
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{t.notifications.statusBlocked}</span>
        </div>
      )}

      {settings.enabled && pushInfo.status === 'ios_needs_install' && (
        <div
          className={`p-3 rounded-2xl border text-xs font-semibold ${
            darkMode
              ? 'bg-sky-500/10 border-sky-500/30 text-sky-300'
              : 'bg-sky-50 border-sky-200 text-sky-800'
          }`}
        >
          {t.notifications.statusIosPwa}
        </div>
      )}

      {settings.enabled &&
        (pushInfo.status === 'unsupported' || pushInfo.status === 'missing_vapid') && (
          <div
            className={`p-3 rounded-2xl border text-xs font-semibold ${
              darkMode
                ? 'bg-sky-500/10 border-sky-500/30 text-sky-300'
                : 'bg-sky-50 border-sky-200 text-sky-800'
            }`}
          >
            {t.notifications.statusFallbackBanner}
          </div>
        )}

      {settings.enabled && !isNative && pushInfo.status === 'ready' && !isLoggedIn && (
        <div
          className={`p-3 rounded-2xl border text-xs font-semibold ${
            darkMode
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
              : 'bg-amber-50 border-amber-200 text-amber-800'
          }`}
        >
          {t.notifications.statusLoginForCloudPush}
        </div>
      )}

      {/* 4 Independent Categories */}
      <div className={`space-y-2 ${!settings.enabled ? 'opacity-50' : ''}`}>
        <div className={`text-xs font-bold ${mutedCls}`}>{t.notifications.categoriesLabel}</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {categories.map((cat) => {
            const active = settings[cat.key];
            return (
              <button
                key={cat.key}
                type="button"
                role="switch"
                aria-checked={active}
                disabled={!settings.enabled}
                data-testid={`notif-cat-${cat.key}`}
                onClick={() => void handleToggleCategory(cat.key)}
                className={`tactile-press p-3 rounded-2xl border text-left flex items-center justify-between gap-2.5 cursor-pointer disabled:cursor-not-allowed transition ${subCardCls}`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-extrabold">{cat.label}</div>
                  <div className={`text-[11px] leading-snug ${mutedCls}`}>{cat.desc}</div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold shrink-0 ${
                    active && settings.enabled
                      ? 'bg-indigo-600 text-white'
                      : darkMode
                      ? 'bg-slate-800 text-slate-400'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {active ? t.audioHaptic.soundOn : t.audioHaptic.soundOff}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Reminder Time Presets */}
      <div className={`space-y-2 ${!settings.enabled ? 'opacity-50' : ''}`}>
        <div className={`text-xs font-bold flex items-center gap-1.5 ${mutedCls}`}>
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t.notifications.timePresetLabel}</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {presets.map((p) => {
            const active = settings.timePreset === p.value;
            return (
              <button
                key={p.value}
                type="button"
                aria-pressed={active}
                disabled={!settings.enabled}
                data-testid={`notif-preset-${p.value}`}
                onClick={() => void handleSelectPreset(p.value)}
                className={`tactile-press py-2 px-2 rounded-xl border text-[11px] sm:text-xs font-extrabold cursor-pointer disabled:cursor-not-allowed transition ${
                  active
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : inactiveCls
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Anti-Spam Footnote */}
      <div className={`flex items-center gap-1.5 text-[11px] ${mutedCls}`}>
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
        <span>{t.notifications.antiSpamNote}</span>
      </div>
    </div>
  );
}
