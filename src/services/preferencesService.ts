import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

export type AppLanguage = 'id' | 'en';
export type AppTheme = 'system' | 'light' | 'dark';

export interface StoredPreferencesState {
    language: AppLanguage | null;
    theme: AppTheme;
    updatedAt: string | null;
    dirty: boolean;
}

export interface CloudPreferencesRecord {
    preferred_language?: string | null;
    preferred_theme?: string | null;
    preferences_updated_at?: string | null;
}

const STORAGE_KEY = 'mr_preferences_v1';
const LEGACY_DARK_KEY = 'mr_dark';
const INDONESIAN_TIMEZONES = new Set([
    'Asia/Jakarta',
    'Asia/Pontianak',
    'Asia/Makassar',
    'Asia/Jayapura',
    'Asia/Ujung_Pandang',
]);

function isValidLanguage(val: unknown): val is AppLanguage {
    return val === 'id' || val === 'en';
}

function isValidTheme(val: unknown): val is AppTheme {
    return val === 'system' || val === 'light' || val === 'dark';
}

export function detectDeviceLanguage(): AppLanguage {
    if (typeof navigator !== 'undefined') {
        const rawLangs = Array.isArray(navigator.languages) && navigator.languages.length > 0
            ? navigator.languages
            : [navigator.language || ''];
        for (const tag of rawLangs) {
            if (!tag) continue;
            const norm = tag.trim().toLowerCase().replace(/_/g, '-');
            if (
                norm === 'id' ||
                norm.startsWith('id-') ||
                norm === 'in' ||
                norm.startsWith('in-') ||
                norm.endsWith('-id')
            ) {
                return 'id';
            }
        }
    }

    try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (tz && INDONESIAN_TIMEZONES.has(tz)) {
            return 'id';
        }
    } catch {
        // Ignore Intl timezone failures in restricted environments
    }

    return 'en';
}

export function getUrlLanguageOverride(): AppLanguage | null {
    if (typeof window === 'undefined' || Capacitor.isNativePlatform()) {
        return null;
    }
    try {
        const lang = new URLSearchParams(window.location.search).get('lang')?.trim().toLowerCase();
        return isValidLanguage(lang) ? lang : null;
    } catch {
        return null;
    }
}

export function clearUrlLanguageOverride(): void {
    if (typeof window === 'undefined' || Capacitor.isNativePlatform()) return;
    try {
        const url = new URL(window.location.href);
        if (url.searchParams.has('lang')) {
            url.searchParams.delete('lang');
            window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
        }
    } catch {
        // Ignore history mutation issues
    }
}

export function loadStoredPreferences(): StoredPreferencesState {
    if (typeof window === 'undefined') {
        return { language: null, theme: 'system', updatedAt: null, dirty: false };
    }

    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw) as Partial<StoredPreferencesState>;
            return {
                language: isValidLanguage(parsed.language) ? parsed.language : null,
                theme: isValidTheme(parsed.theme) ? parsed.theme : 'system',
                updatedAt: typeof parsed.updatedAt === 'string' && parsed.updatedAt ? parsed.updatedAt : null,
                dirty: Boolean(parsed.dirty),
            };
        }

        // One-time migration only if user previously turned dark mode ON explicitly
        const legacyDark = window.localStorage.getItem(LEGACY_DARK_KEY);
        if (legacyDark === '1') {
            const migrated: StoredPreferencesState = {
                language: null,
                theme: 'dark',
                updatedAt: null,
                dirty: false,
            };
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
            return migrated;
        }
    } catch {
        // Ignore corrupt localStorage payloads
    }

    return { language: null, theme: 'system', updatedAt: null, dirty: false };
}

export function saveStoredPreferences(state: StoredPreferencesState): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
        // Ignore quota errors
    }
}

export function resolveEffectiveLanguage(stored?: StoredPreferencesState): AppLanguage {
    const urlLang = getUrlLanguageOverride();
    if (urlLang) return urlLang;

    const current = stored ?? loadStoredPreferences();
    if (current.language) return current.language;

    return detectDeviceLanguage();
}

export function resolveSystemPrefersDark(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return false;
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function resolveDarkMode(theme: AppTheme, systemPrefersDark: boolean = resolveSystemPrefersDark()): boolean {
    if (theme === 'dark') return true;
    if (theme === 'light') return false;
    return systemPrefersDark;
}

export function subscribeSystemThemeChange(listener: (prefersDark: boolean) => void): () => void {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return () => {};
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (event: MediaQueryListEvent) => listener(event.matches);

    if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', handler);
        return () => mq.removeEventListener('change', handler);
    }
    mq.addListener(handler);
    return () => mq.removeListener(handler);
}

export function applyPreferencesToDom(language: AppLanguage, isDark: boolean): void {
    if (typeof document === 'undefined') return;

    const root = document.documentElement;
    root.lang = language;
    root.classList.toggle('dark', isDark);
    root.style.colorScheme = isDark ? 'dark' : 'light';

    let metaTheme = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
    if (!metaTheme) {
        metaTheme = document.createElement('meta');
        metaTheme.name = 'theme-color';
        document.head.appendChild(metaTheme);
    }
    metaTheme.content = isDark ? '#020617' : '#4F46E5';

    if (Capacitor.isNativePlatform()) {
        void StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light }).catch(() => {});
        void StatusBar.setBackgroundColor({ color: isDark ? '#020617' : '#FFFFFF' }).catch(() => {});
    }
}

export function saveUserPreferenceChange(
    patch: { language?: AppLanguage; theme?: AppTheme }
): { stored: StoredPreferencesState; language: AppLanguage; theme: AppTheme } {
    if (patch.language) {
        clearUrlLanguageOverride();
    }
    const prev = loadStoredPreferences();
    const resolvedLanguage = patch.language ?? prev.language ?? resolveEffectiveLanguage(prev);
    const resolvedTheme = patch.theme ?? prev.theme;
    const next: StoredPreferencesState = {
        language: resolvedLanguage,
        theme: resolvedTheme,
        updatedAt: new Date().toISOString(),
        dirty: true,
    };
    saveStoredPreferences(next);
    return { stored: next, language: resolvedLanguage, theme: resolvedTheme };
}

export function clearPreferencesDirtyOnLogout(): void {
    const prev = loadStoredPreferences();
    saveStoredPreferences({
        language: prev.language,
        theme: prev.theme,
        updatedAt: null,
        dirty: false,
    });
}

export async function pushPreferencesToCloud(
    language: AppLanguage,
    theme: AppTheme,
    updatedAt: string
): Promise<{ ok: boolean; language: AppLanguage; theme: AppTheme; updatedAt: string }> {
    if (!isSupabaseConfigured || !supabase || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        return { ok: false, language, theme, updatedAt };
    }

    try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (!sessionData?.session?.user) {
            return { ok: false, language, theme, updatedAt };
        }

        const { data, error } = await supabase.rpc('update_user_preferences', {
            p_language: language,
            p_theme: theme,
            p_updated_at: updatedAt,
        });

        if (error) {
            return { ok: false, language, theme, updatedAt };
        }

        const row = (Array.isArray(data) ? data[0] : data) as CloudPreferencesRecord | null;
        const finalLang = isValidLanguage(row?.preferred_language) ? row.preferred_language : language;
        const finalTheme = isValidTheme(row?.preferred_theme) ? row.preferred_theme : theme;
        const finalUpdatedAt = row?.preferences_updated_at || updatedAt;

        saveStoredPreferences({
            language: finalLang,
            theme: finalTheme,
            updatedAt: finalUpdatedAt,
            dirty: false,
        });

        return { ok: true, language: finalLang, theme: finalTheme, updatedAt: finalUpdatedAt };
    } catch {
        return { ok: false, language, theme, updatedAt };
    }
}

export async function reconcilePreferencesWithCloud(
    cloudProfile: CloudPreferencesRecord | null | undefined
): Promise<{ language: AppLanguage; theme: AppTheme; changed: boolean }> {
    const local = loadStoredPreferences();
    const fallbackLanguage = resolveEffectiveLanguage(local);

    const cloudLang = isValidLanguage(cloudProfile?.preferred_language) ? cloudProfile!.preferred_language : null;
    const cloudTheme = isValidTheme(cloudProfile?.preferred_theme) ? cloudProfile!.preferred_theme : null;
    const cloudUpdatedAt = typeof cloudProfile?.preferences_updated_at === 'string' && cloudProfile.preferences_updated_at
        ? cloudProfile.preferences_updated_at
        : null;

    const parseTime = (iso: string | null): number => {
        if (!iso) return 0;
        const ms = Date.parse(iso);
        return Number.isFinite(ms) ? ms : 0;
    };

    const localMs = parseTime(local.updatedAt);
    const cloudMs = parseTime(cloudUpdatedAt);

    if (local.dirty) {
        if (!cloudUpdatedAt || (localMs > 0 && localMs >= cloudMs)) {
            const pushLang = local.language ?? fallbackLanguage;
            const pushTheme = local.theme;
            const pushTs = local.updatedAt ?? new Date().toISOString();
            const pushed = await pushPreferencesToCloud(pushLang, pushTheme, pushTs);
            const changed = pushed.language !== fallbackLanguage || pushed.theme !== local.theme;
            if (changed && typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('mathrush:preferences-updated'));
            }
            return {
                language: pushed.language,
                theme: pushed.theme,
                changed,
            };
        }

        const nextLang = cloudLang ?? fallbackLanguage;
        const nextTheme = cloudTheme ?? local.theme;
        saveStoredPreferences({
            language: nextLang,
            theme: nextTheme,
            updatedAt: cloudUpdatedAt,
            dirty: false,
        });
        const changed = nextLang !== fallbackLanguage || nextTheme !== local.theme;
        if (changed && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('mathrush:preferences-updated'));
        }
        return {
            language: nextLang,
            theme: nextTheme,
            changed,
        };
    }

    if (cloudUpdatedAt && (cloudLang || cloudTheme)) {
        const nextLang = cloudLang ?? fallbackLanguage;
        const nextTheme = cloudTheme ?? local.theme;
        const changed = nextLang !== fallbackLanguage || nextTheme !== local.theme;
        saveStoredPreferences({
            language: nextLang,
            theme: nextTheme,
            updatedAt: cloudUpdatedAt,
            dirty: false,
        });
        if (changed && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('mathrush:preferences-updated'));
        }
        return { language: nextLang, theme: nextTheme, changed };
    }

    return { language: fallbackLanguage, theme: local.theme, changed: false };
}
