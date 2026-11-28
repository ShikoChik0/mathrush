import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { LocalNotifications, type ActionPerformed } from '@capacitor/local-notifications';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { AppLanguage } from './preferencesService';
import { id as idDict } from '../i18n/id';
import { en as enDict } from '../i18n/en';
import { formatI18nTemplate } from '../i18n/errorMapper';

export type NotifTimePreset = 'morning' | 'afternoon' | 'evening';

export interface NotificationSettings {
  enabled: boolean;
  daily: boolean;
  weekly: boolean;
  studyTip: boolean;
  duel: boolean;
  timePreset: NotifTimePreset;
  timezone: string;
  studyTopic: string | null;
}

export interface LocalActivityState {
  lastPlayedAtMs: number | null;
  lastLearnedAtMs: number | null;
  ignoredStreak: number;
  lastScheduledAnchorDay: string | null;
}

export interface NotificationContextData {
  gamesPlayed: number;
  questXp: number;
  recommendedTrickId: string;
  recommendedTrickTitle: string;
}

export interface NotificationDeepLinkTarget {
  tab?: 'home' | 'learn' | 'challenges' | 'leaderboard' | 'profile';
  trickId?: string;
  duelCode?: string;
}

export interface CloudNotificationRecord {
  notif_enabled?: boolean | null;
  notif_daily?: boolean | null;
  notif_weekly?: boolean | null;
  notif_study_tip?: boolean | null;
  notif_duel?: boolean | null;
  notif_time_preset?: string | null;
  notif_timezone?: string | null;
  notif_study_topic?: string | null;
}

export type WebPushStatus =
  | 'native_android'
  | 'ready'
  | 'denied'
  | 'unsupported'
  | 'missing_vapid'
  | 'ios_needs_install';

const SETTINGS_KEY = 'mr_notif_prefs_v1';
const ACTIVITY_KEY = 'mr_notif_activity_v1';
const SOFT_ASK_DISMISSED_KEY = 'mr_notif_soft_ask_dismissed';
const IN_APP_BANNER_DISMISSED_DAY_KEY = 'mr_notif_inapp_banner_day';

const CHANNEL_DAILY = 'mathrush_daily';
const CHANNEL_WEEKLY = 'mathrush_weekly';
const CHANNEL_STUDY = 'mathrush_study_tip';
const CHANNEL_DUEL = 'mathrush_duel';

const NOTIF_ID_DAILY = 1001;
const NOTIF_ID_WEEKLY = 2001;
const NOTIF_ID_STUDY = 3001;

function detectTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta';
  } catch {
    return 'Asia/Jakarta';
  }
}

function getLocalDayKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getPresetHour(preset: NotifTimePreset): number {
  if (preset === 'morning') return 8;
  if (preset === 'afternoon') return 17;
  return 20;
}

export function isInQuietHours(date: Date = new Date()): boolean {
  const totalMins = date.getHours() * 60 + date.getMinutes();
  return totalMins >= 21 * 60 + 30 || totalMins < 7 * 60 + 30;
}

export function getDefaultNotificationSettings(): NotificationSettings {
  return {
    enabled: false,
    daily: true,
    weekly: true,
    studyTip: true,
    duel: true,
    timePreset: 'evening',
    timezone: detectTimezone(),
    studyTopic: null,
  };
}

export function loadNotificationSettings(): NotificationSettings {
  const defaults = getDefaultNotificationSettings();
  if (typeof window === 'undefined') return defaults;

  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<NotificationSettings>;
    const validPreset: NotifTimePreset =
      parsed.timePreset === 'morning' ||
      parsed.timePreset === 'afternoon' ||
      parsed.timePreset === 'evening'
        ? parsed.timePreset
        : 'evening';

    return {
      enabled: Boolean(parsed.enabled),
      daily: parsed.daily !== false,
      weekly: parsed.weekly !== false,
      studyTip: parsed.studyTip !== false,
      duel: parsed.duel !== false,
      timePreset: validPreset,
      timezone:
        typeof parsed.timezone === 'string' && parsed.timezone
          ? parsed.timezone
          : defaults.timezone,
      studyTopic: typeof parsed.studyTopic === 'string' ? parsed.studyTopic : null,
    };
  } catch {
    return defaults;
  }
}

export function saveNotificationSettings(settings: NotificationSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadLocalActivityState(): LocalActivityState {
  const empty: LocalActivityState = {
    lastPlayedAtMs: null,
    lastLearnedAtMs: null,
    ignoredStreak: 0,
    lastScheduledAnchorDay: null,
  };
  if (typeof window === 'undefined') return empty;
  try {
    const raw = window.localStorage.getItem(ACTIVITY_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<LocalActivityState>;
    return {
      lastPlayedAtMs: typeof parsed.lastPlayedAtMs === 'number' ? parsed.lastPlayedAtMs : null,
      lastLearnedAtMs: typeof parsed.lastLearnedAtMs === 'number' ? parsed.lastLearnedAtMs : null,
      ignoredStreak: typeof parsed.ignoredStreak === 'number' ? Math.max(0, parsed.ignoredStreak) : 0,
      lastScheduledAnchorDay:
        typeof parsed.lastScheduledAnchorDay === 'string' ? parsed.lastScheduledAnchorDay : null,
    };
  } catch {
    return empty;
  }
}

function saveLocalActivityState(state: LocalActivityState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACTIVITY_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage issues
  }
}

export function clearNotificationStateOnLogout(): void {
  saveNotificationSettings(getDefaultNotificationSettings());
  if (Capacitor.isNativePlatform()) {
    void LocalNotifications.cancel({
      notifications: [
        { id: NOTIF_ID_DAILY },
        { id: NOTIF_ID_WEEKLY },
        { id: NOTIF_ID_STUDY },
      ],
    }).catch(() => {});
  }
}

export function isSoftAskDismissed(): boolean {
  if (typeof window === 'undefined') return true;
  return window.localStorage.getItem(SOFT_ASK_DISMISSED_KEY) === '1';
}

export function dismissSoftAskPermanently(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(SOFT_ASK_DISMISSED_KEY, '1');
}

export function isPermissionBlocked(): boolean {
  if (Capacitor.isNativePlatform()) return false;
  if (typeof window !== 'undefined' && 'Notification' in window) {
    return Notification.permission === 'denied';
  }
  return false;
}

export function getWebPushStatus(): {
  status: WebPushStatus;
  browserPermission: NotificationPermission | 'unsupported' | 'prompt';
} {
  if (Capacitor.isNativePlatform()) {
    return { status: 'native_android', browserPermission: 'prompt' };
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { status: 'unsupported', browserPermission: 'unsupported' };
  }

  const perm = Notification.permission;
  const isIosBrowser =
    typeof navigator !== 'undefined' &&
    /iphone|ipad|ipod/i.test(navigator.userAgent) &&
    !(window.matchMedia?.('(display-mode: standalone)').matches);

  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return {
      status: isIosBrowser ? 'ios_needs_install' : 'unsupported',
      browserPermission: perm,
    };
  }

  if (perm === 'denied') {
    return { status: 'denied', browserPermission: 'denied' };
  }

  const vapidKey = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim();
  if (!vapidKey) {
    return { status: 'missing_vapid', browserPermission: perm };
  }

  return { status: 'ready', browserPermission: perm };
}

export function shouldShowNotifSoftAsk(
  gamesPlayed: number,
  settings: NotificationSettings
): boolean {
  if (gamesPlayed < 1) return false;
  if (settings.enabled) return false;
  if (isSoftAskDismissed()) return false;
  if (isPermissionBlocked()) return false;

  if (!Capacitor.isNativePlatform()) {
    const pushInfo = getWebPushStatus();
    if (pushInfo.status === 'unsupported' || pushInfo.status === 'ios_needs_install') {
      return false;
    }
  }
  return true;
}

export function shouldShowInAppReminderBanner(settings: NotificationSettings): boolean {
  if (typeof window === 'undefined' || Capacitor.isNativePlatform()) return false;
  if (!settings.enabled || !settings.daily) return false;

  const pushInfo = getWebPushStatus();
  // Show light in-app reminder banner when real background Web Push isn't active
  const needsFallbackBanner =
    pushInfo.status === 'unsupported' ||
    pushInfo.status === 'missing_vapid' ||
    pushInfo.status === 'ios_needs_install';
  if (!needsFallbackBanner) return false;

  const now = new Date();
  if (isInQuietHours(now) || now.getHours() < getPresetHour(settings.timePreset)) {
    return false;
  }

  const todayKey = getLocalDayKey(now.getTime());
  if (window.localStorage.getItem(IN_APP_BANNER_DISMISSED_DAY_KEY) === todayKey) {
    return false;
  }

  const activity = loadLocalActivityState();
  if (activity.lastPlayedAtMs && getLocalDayKey(activity.lastPlayedAtMs) === todayKey) {
    return false;
  }

  return true;
}

export function dismissInAppReminderToday(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(IN_APP_BANNER_DISMISSED_DAY_KEY, getLocalDayKey(Date.now()));
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function getArrayBufferBase64Url(buf: ArrayBuffer | null): string {
  if (!buf) return '';
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function ensureAndroidChannels(lang: AppLanguage): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const dict = lang === 'en' ? enDict : idDict;
  const channels = [
    {
      id: CHANNEL_DAILY,
      name: dict.notifications.channels.dailyName,
      description: dict.notifications.channels.dailyDesc,
      importance: 3 as const,
      vibration: true,
    },
    {
      id: CHANNEL_WEEKLY,
      name: dict.notifications.channels.weeklyName,
      description: dict.notifications.channels.weeklyDesc,
      importance: 3 as const,
      vibration: true,
    },
    {
      id: CHANNEL_STUDY,
      name: dict.notifications.channels.studyName,
      description: dict.notifications.channels.studyDesc,
      importance: 3 as const,
      vibration: true,
    },
    {
      id: CHANNEL_DUEL,
      name: dict.notifications.channels.duelName,
      description: dict.notifications.channels.duelDesc,
      importance: 4 as const,
      vibration: true,
    },
  ];
  for (const ch of channels) {
    await LocalNotifications.createChannel(ch).catch(() => {});
  }
}

function clampOutsideQuietHours(target: Date): Date {
  const d = new Date(target.getTime());
  const mins = d.getHours() * 60 + d.getMinutes();
  if (mins >= 21 * 60 + 30) {
    d.setDate(d.getDate() + 1);
    d.setHours(8, 0, 0, 0);
  } else if (mins < 7 * 60 + 30) {
    d.setHours(8, 0, 0, 0);
  }
  return d;
}

export async function rescheduleAndroidNotifications(
  settings: NotificationSettings,
  lang: AppLanguage,
  context: NotificationContextData
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  await LocalNotifications.cancel({
    notifications: [
      { id: NOTIF_ID_DAILY },
      { id: NOTIF_ID_WEEKLY },
      { id: NOTIF_ID_STUDY },
    ],
  }).catch(() => {});

  if (!settings.enabled) return;

  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;
  } catch {
    return;
  }

  await ensureAndroidChannels(lang);

  const dict = lang === 'en' ? enDict : idDict;
  const activity = loadLocalActivityState();
  const now = new Date();
  const nowMs = now.getTime();
  const todayKey = getLocalDayKey(nowMs);
  const presetHour = getPresetHour(settings.timePreset);
  const toSchedule: Parameters<typeof LocalNotifications.schedule>[0]['notifications'] = [];

  // 1. Weekly Recap (Sundays at preset hour)
  let weeklyDayKey = '';
  if (settings.weekly) {
    const weeklyDate = new Date(nowMs);
    weeklyDate.setHours(presetHour, 0, 0, 0);
    const daysUntilSunday = (7 - weeklyDate.getDay()) % 7;
    weeklyDate.setDate(weeklyDate.getDate() + daysUntilSunday);
    if (weeklyDate.getTime() <= nowMs + 60_000) {
      weeklyDate.setDate(weeklyDate.getDate() + 7);
    }
    const safeWeekly = clampOutsideQuietHours(weeklyDate);
    weeklyDayKey = getLocalDayKey(safeWeekly.getTime());
    toSchedule.push({
      id: NOTIF_ID_WEEKLY,
      channelId: CHANNEL_WEEKLY,
      title: dict.notifications.payloads.weeklyTitle,
      body: formatI18nTemplate(dict.notifications.payloads.weeklyBody, {
        games: context.gamesPlayed.toLocaleString(dict.locale),
        xp: context.questXp.toLocaleString(dict.locale),
      }),
      schedule: { at: safeWeekly, allowWhileIdle: false },
      isExactNotification: false,
      autoCancel: true,
      extra: { tab: 'profile' },
    });
  }

  // 2. Study Tip (Rare: 4 days out, never Sunday, skip if learned within last 24h)
  let studyDayKey = '';
  if (settings.studyTip && context.recommendedTrickId) {
    const learnedWithin24h =
      Boolean(activity.lastLearnedAtMs) && nowMs - activity.lastLearnedAtMs! < 24 * 3600_000;
    const minDaysAhead = learnedWithin24h ? 4 : 4;
    const studyDate = new Date(nowMs);
    studyDate.setDate(studyDate.getDate() + minDaysAhead);
    studyDate.setHours(presetHour, 5, 0, 0);
    if (studyDate.getDay() === 0) {
      studyDate.setDate(studyDate.getDate() + 1);
    }
    const safeStudy = clampOutsideQuietHours(studyDate);
    studyDayKey = getLocalDayKey(safeStudy.getTime());
    toSchedule.push({
      id: NOTIF_ID_STUDY,
      channelId: CHANNEL_STUDY,
      title: formatI18nTemplate(dict.notifications.payloads.studyTitle, {
        trick: context.recommendedTrickTitle,
      }),
      body: dict.notifications.payloads.studyBody,
      schedule: { at: safeStudy, allowWhileIdle: false },
      isExactNotification: false,
      autoCancel: true,
      extra: { tab: 'learn', trickId: context.recommendedTrickId },
    });
  }

  // 3. Daily Reminder (auto-skip today if played today; auto-taper 3d if ignored >= 3x)
  if (settings.daily) {
    const playedToday =
      Boolean(activity.lastPlayedAtMs) && getLocalDayKey(activity.lastPlayedAtMs!) === todayKey;
    const dailyDate = new Date(nowMs);
    dailyDate.setHours(presetHour, 0, 0, 0);

    if (activity.ignoredStreak >= 3) {
      dailyDate.setDate(dailyDate.getDate() + 3);
    } else if (playedToday || dailyDate.getTime() <= nowMs + 60_000) {
      dailyDate.setDate(dailyDate.getDate() + 1);
    }

    // Avoid doubling up with Weekly or Study Tip on the same day
    for (let guard = 0; guard < 3; guard += 1) {
      const candKey = getLocalDayKey(dailyDate.getTime());
      if (candKey === weeklyDayKey || candKey === studyDayKey || dailyDate.getDay() === 0) {
        dailyDate.setDate(dailyDate.getDate() + 1);
      } else {
        break;
      }
    }

    const safeDaily = clampOutsideQuietHours(dailyDate);
    toSchedule.push({
      id: NOTIF_ID_DAILY,
      channelId: CHANNEL_DAILY,
      title: dict.notifications.payloads.dailyTitle,
      body: dict.notifications.payloads.dailyBody,
      schedule: { at: safeDaily, allowWhileIdle: false },
      isExactNotification: false,
      autoCancel: true,
      extra: { tab: 'home' },
    });
  }

  if (toSchedule.length > 0) {
    await LocalNotifications.schedule({ notifications: toSchedule }).catch(() => {});
  }
}

export async function showAndroidDuelNotification(
  roomCode: string,
  title: string,
  body: string,
  lang: AppLanguage
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const settings = loadNotificationSettings();
  if (!settings.enabled || !settings.duel) return;

  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;
    await ensureAndroidChannels(lang);

    let hash = 0;
    for (let i = 0; i < roomCode.length; i += 1) {
      hash = (hash * 31 + roomCode.charCodeAt(i)) | 0;
    }
    const notifId = 40000 + (Math.abs(hash) % 50000);

    await LocalNotifications.schedule({
      notifications: [
        {
          id: notifId,
          channelId: CHANNEL_DUEL,
          title,
          body,
          schedule: { at: new Date(Date.now() + 250), allowWhileIdle: false },
          isExactNotification: false,
          autoCancel: true,
          extra: { tab: 'challenges', duelCode: roomCode },
        },
      ],
    });
  } catch {
    // Non-blocking notification failure
  }
}

export async function registerAndroidNotificationActionListener(
  onNavigate: (target: NotificationDeepLinkTarget) => void
): Promise<(() => void) | null> {
  if (!Capacitor.isNativePlatform()) return null;

  try {
    const handle: PluginListenerHandle = await LocalNotifications.addListener(
      'localNotificationActionPerformed',
      (event: ActionPerformed) => {
        const activity = loadLocalActivityState();
        saveLocalActivityState({ ...activity, ignoredStreak: 0 });
        void recordUserActivity('opened');

        const extra = (event.notification?.extra ?? {}) as Record<string, unknown>;
        const rawTab = typeof extra.tab === 'string' ? extra.tab : undefined;
        const trickId = typeof extra.trickId === 'string' ? extra.trickId : undefined;
        const duelCode = typeof extra.duelCode === 'string' ? extra.duelCode : undefined;

        const mappedTab =
          rawTab === 'learn'
            ? 'learn'
            : rawTab === 'duel' || rawTab === 'challenges'
            ? 'challenges'
            : rawTab === 'profile'
            ? 'profile'
            : rawTab === 'top10' || rawTab === 'leaderboard'
            ? 'leaderboard'
            : 'home';

        onNavigate({ tab: mappedTab, trickId, duelCode });
      }
    );

    return () => {
      void handle.remove().catch(() => {});
    };
  } catch {
    return null;
  }
}

async function subscribeWebPushOnBrowser(playerId?: string | null): Promise<{
  subscribed: boolean;
  permission: NotificationPermission;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { subscribed: false, permission: 'denied' };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') {
    return { subscribed: false, permission };
  }

  const pushInfo = getWebPushStatus();
  const vapidKey = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim();
  if (pushInfo.status !== 'ready' || !vapidKey) {
    return { subscribed: false, permission };
  }

  try {
    const reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
    ]);
    if (!reg || !('pushManager' in reg)) {
      return { subscribed: false, permission };
    }

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });
    }

    const endpoint = sub.endpoint;
    const p256dh = getArrayBufferBase64Url(sub.getKey('p256dh'));
    const auth = getArrayBufferBase64Url(sub.getKey('auth'));

    if (isSupabaseConfigured && supabase && navigator.onLine && endpoint && p256dh && auth) {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData?.session?.user) {
        await supabase.rpc('upsert_push_subscription', {
          p_endpoint: endpoint,
          p_p256dh: p256dh,
          p_auth: auth,
          p_platform: 'web',
          p_player_id: playerId ?? sessionData.session.user.id,
          p_user_agent: navigator.userAgent.slice(0, 300),
        });
      }
    }

    return { subscribed: true, permission };
  } catch {
    return { subscribed: false, permission };
  }
}

export async function unsubscribeWebPush(): Promise<void> {
  if (typeof window === 'undefined' || Capacitor.isNativePlatform()) return;
  if (!('serviceWorker' in navigator)) return;

  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager?.getSubscription();
    if (!sub) return;

    const endpoint = sub.endpoint;
    await sub.unsubscribe().catch(() => {});

    if (isSupabaseConfigured && supabase && navigator.onLine && endpoint) {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData?.session?.user) {
        const { error } = await supabase.rpc('delete_push_subscription', {
          p_endpoint: endpoint,
        });
        if (error) {
          // Fallback to RLS-scoped delete if RPC isn't present yet
          await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);
        }
      }
    }
  } catch {
    // Non-blocking cleanup
  }
}

export async function syncNotificationPrefsToCloud(settings: NotificationSettings): Promise<void> {
  if (!isSupabaseConfigured || !supabase || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return;
  }
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user) return;

    await supabase.rpc('update_notification_preferences', {
      p_notif_enabled: settings.enabled,
      p_notif_daily: settings.daily,
      p_notif_weekly: settings.weekly,
      p_notif_study_tip: settings.studyTip,
      p_notif_duel: settings.duel,
      p_notif_time_preset: settings.timePreset,
      p_notif_timezone: settings.timezone,
      p_notif_study_topic: settings.studyTopic,
    });
  } catch {
    // Non-blocking cloud sync
  }
}

export async function enableNotificationsWithPermission(
  currentSettings: NotificationSettings,
  lang: AppLanguage,
  context: NotificationContextData,
  playerId?: string | null
): Promise<{ ok: boolean; denied: boolean; settings: NotificationSettings }> {
  const updatedBase: NotificationSettings = {
    ...currentSettings,
    timezone: detectTimezone(),
    studyTopic: context.recommendedTrickId || currentSettings.studyTopic,
  };

  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.requestPermissions();
      if (perm.display !== 'granted') {
        const deniedSettings = { ...updatedBase, enabled: false };
        saveNotificationSettings(deniedSettings);
        return { ok: false, denied: true, settings: deniedSettings };
      }
      const nextSettings = { ...updatedBase, enabled: true };
      saveNotificationSettings(nextSettings);
      await rescheduleAndroidNotifications(nextSettings, lang, context);
      void syncNotificationPrefsToCloud(nextSettings);
      return { ok: true, denied: false, settings: nextSettings };
    } catch {
      return { ok: false, denied: false, settings: updatedBase };
    }
  }

  const pushInfo = getWebPushStatus();
  if (pushInfo.status === 'denied') {
    const deniedSettings = { ...updatedBase, enabled: false };
    saveNotificationSettings(deniedSettings);
    return { ok: false, denied: true, settings: deniedSettings };
  }

  if (pushInfo.status === 'ready') {
    const res = await subscribeWebPushOnBrowser(playerId);
    if (res.permission === 'denied') {
      const deniedSettings = { ...updatedBase, enabled: false };
      saveNotificationSettings(deniedSettings);
      return { ok: false, denied: true, settings: deniedSettings };
    }
  }

  const nextSettings = { ...updatedBase, enabled: true };
  saveNotificationSettings(nextSettings);
  void syncNotificationPrefsToCloud(nextSettings);
  return { ok: true, denied: false, settings: nextSettings };
}

export async function disableNotifications(
  currentSettings: NotificationSettings
): Promise<NotificationSettings> {
  const nextSettings: NotificationSettings = {
    ...currentSettings,
    enabled: false,
  };
  saveNotificationSettings(nextSettings);

  if (Capacitor.isNativePlatform()) {
    await LocalNotifications.cancel({
      notifications: [
        { id: NOTIF_ID_DAILY },
        { id: NOTIF_ID_WEEKLY },
        { id: NOTIF_ID_STUDY },
      ],
    }).catch(() => {});
  } else {
    await unsubscribeWebPush();
  }

  void syncNotificationPrefsToCloud(nextSettings);
  return nextSettings;
}

export async function updateAndApplyNotificationSettings(
  nextSettings: NotificationSettings,
  lang: AppLanguage,
  context: NotificationContextData
): Promise<NotificationSettings> {
  const normalized: NotificationSettings = {
    ...nextSettings,
    timezone: detectTimezone(),
    studyTopic: context.recommendedTrickId || nextSettings.studyTopic,
  };
  saveNotificationSettings(normalized);

  if (Capacitor.isNativePlatform()) {
    await rescheduleAndroidNotifications(normalized, lang, context);
  }
  void syncNotificationPrefsToCloud(normalized);
  return normalized;
}

export function reconcileNotificationPrefsFromCloud(
  cloudProfile: CloudNotificationRecord | null | undefined
): NotificationSettings {
  const local = loadNotificationSettings();
  if (!cloudProfile) return local;

  const hasCloudField = typeof cloudProfile.notif_enabled === 'boolean';
  if (!hasCloudField) return local;

  const validPreset: NotifTimePreset =
    cloudProfile.notif_time_preset === 'morning' ||
    cloudProfile.notif_time_preset === 'afternoon' ||
    cloudProfile.notif_time_preset === 'evening'
      ? cloudProfile.notif_time_preset
      : local.timePreset;

  const merged: NotificationSettings = {
    enabled: Boolean(cloudProfile.notif_enabled),
    daily: cloudProfile.notif_daily ?? local.daily,
    weekly: cloudProfile.notif_weekly ?? local.weekly,
    studyTip: cloudProfile.notif_study_tip ?? local.studyTip,
    duel: cloudProfile.notif_duel ?? local.duel,
    timePreset: validPreset,
    timezone: detectTimezone(),
    studyTopic:
      typeof cloudProfile.notif_study_topic === 'string' && cloudProfile.notif_study_topic
        ? cloudProfile.notif_study_topic
        : local.studyTopic,
  };
  saveNotificationSettings(merged);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mathrush:notifications-updated'));
  }
  return merged;
}

export async function ensureWebPushSyncedIfEnabled(playerId?: string | null): Promise<void> {
  if (Capacitor.isNativePlatform()) return;
  const settings = loadNotificationSettings();
  if (!settings.enabled) return;
  const pushInfo = getWebPushStatus();
  if (pushInfo.status === 'ready' && pushInfo.browserPermission === 'granted') {
    await subscribeWebPushOnBrowser(playerId);
  }
}

export async function recordUserActivity(
  activity: 'played' | 'learned' | 'opened',
  studyTopic?: string
): Promise<void> {
  const nowMs = Date.now();
  const prev = loadLocalActivityState();
  const next: LocalActivityState = {
    ...prev,
    lastPlayedAtMs: activity === 'played' ? nowMs : prev.lastPlayedAtMs,
    lastLearnedAtMs: activity === 'learned' ? nowMs : prev.lastLearnedAtMs,
    ignoredStreak: 0,
  };
  saveLocalActivityState(next);

  if (studyTopic) {
    const settings = loadNotificationSettings();
    if (settings.studyTopic !== studyTopic) {
      saveNotificationSettings({ ...settings, studyTopic });
    }
  }

  if (!isSupabaseConfigured || !supabase || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return;
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user) return;
    await supabase.rpc('touch_user_activity', {
      p_activity: activity,
      p_study_topic: studyTopic ?? null,
    });
  } catch {
    // Non-blocking activity telemetry
  }
}

export function triggerLiveDuelPushNotification(
  roomCode: string,
  finisherPlayerId: string,
  finisherName: string
): void {
  if (!isSupabaseConfigured || !supabase || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return;
  }
  void supabase.functions
    .invoke('send-duel-notification', {
      body: { roomCode, finisherPlayerId, finisherName },
    })
    .catch(() => {});
}
