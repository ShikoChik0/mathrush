import { Capacitor } from '@capacitor/core';
import { APP_VERSION } from '../config/appVersion';

const UPDATE_CACHE_KEY = 'mr_apk_update_cache_v1';
const DISMISSED_VERSION_KEY = 'mr_apk_update_dismissed_v1';
const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
const LATEST_RELEASE_API = 'https://api.github.com/repos/shikochik0/mathrush/releases/latest';
const FALLBACK_RELEASES_URL = 'https://github.com/shikochik0/mathrush/releases/latest';

export interface ApkUpdateInfo {
  hasUpdate: boolean;
  latestVersion: string;
  releaseUrl: string;
  notesSummary: string;
}

interface CachedReleaseData {
  checkedAtMs: number;
  latestVersion: string;
  releaseUrl: string;
  notesSummary: string;
}

export function compareSemver(latestRaw: string, currentRaw: string): number {
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => parseInt(n, 10) || 0);

  const a = parse(latestRaw);
  const b = parse(currentRaw);
  const len = Math.max(a.length, b.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

function summarizeReleaseBody(raw?: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  const cleaned = raw
    .replace(/[#*_`>]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > 110 ? `${cleaned.slice(0, 107)}...` : cleaned;
}

export function isApkUpdateDismissed(version: string): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(DISMISSED_VERSION_KEY) === version;
}

export function dismissApkUpdateVersion(version: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(DISMISSED_VERSION_KEY, version);
}

export async function checkAndroidApkUpdate(): Promise<ApkUpdateInfo | null> {
  if (!Capacitor.isNativePlatform() || typeof navigator === 'undefined' || !navigator.onLine) {
    return null;
  }

  try {
    const rawCache = window.localStorage.getItem(UPDATE_CACHE_KEY);
    if (rawCache) {
      const parsed = JSON.parse(rawCache) as CachedReleaseData;
      if (
        parsed?.latestVersion &&
        Date.now() - parsed.checkedAtMs < CHECK_INTERVAL_MS
      ) {
        const hasUpdate = compareSemver(parsed.latestVersion, APP_VERSION) > 0;
        return {
          hasUpdate: hasUpdate && !isApkUpdateDismissed(parsed.latestVersion),
          latestVersion: parsed.latestVersion,
          releaseUrl: parsed.releaseUrl || FALLBACK_RELEASES_URL,
          notesSummary: parsed.notesSummary || '',
        };
      }
    }
  } catch {
    // Ignore malformed cache
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(LATEST_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    window.clearTimeout(timer);

    if (!res.ok) return null;
    const json = (await res.json()) as Record<string, unknown>;
    const rawTag = typeof json.tag_name === 'string' ? json.tag_name : '';
    const latestVersion = rawTag.replace(/^v/i, '').trim();
    if (!latestVersion) return null;

    const releaseUrl =
      typeof json.html_url === 'string' && json.html_url.startsWith('https://')
        ? json.html_url
        : FALLBACK_RELEASES_URL;
    const notesSummary = summarizeReleaseBody(json.body);

    const cachePayload: CachedReleaseData = {
      checkedAtMs: Date.now(),
      latestVersion,
      releaseUrl,
      notesSummary,
    };
    window.localStorage.setItem(UPDATE_CACHE_KEY, JSON.stringify(cachePayload));

    const hasUpdate = compareSemver(latestVersion, APP_VERSION) > 0;
    return {
      hasUpdate: hasUpdate && !isApkUpdateDismissed(latestVersion),
      latestVersion,
      releaseUrl,
      notesSummary,
    };
  } catch {
    return null;
  }
}
