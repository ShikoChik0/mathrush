import { Capacitor } from '@capacitor/core';
import { useAppPreferences } from '../i18n/AppPreferencesContext';

const APK_RELEASE_URL = 'https://github.com/ShikoChik0/mathrush/releases/latest';

interface DownloadApkCardProps {
  darkMode?: boolean;
  compact?: boolean;
}

export function DownloadApkCard({ darkMode: darkModeProp, compact = false }: DownloadApkCardProps) {
  const { darkMode: ctxDark, t } = useAppPreferences();
  const darkMode = darkModeProp ?? ctxDark;

  // Jangan pernah tampilkan di dalam APK Android
  if (Capacitor.isNativePlatform()) return null;

  const isAndroidBrowser =
    typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);

  if (compact) {
    return (
      <a
        href={APK_RELEASE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={`mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition active:scale-[0.98] ${
          darkMode
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
            : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
        }`}
      >
        <svg
          aria-hidden="true"
          className="h-4 w-4 shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
        <span>{t.apk.downloadAndroid}</span>
        {isAndroidBrowser && (
          <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white">
            {t.apk.recommended}
          </span>
        )}
      </a>
    );
  }

  return (
    <a
      href={APK_RELEASE_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={`group flex min-h-11 items-center justify-between gap-3 rounded-2xl border p-4 transition active:scale-[0.99] ${
        darkMode
          ? 'border-emerald-500/25 bg-slate-900/80 hover:border-emerald-400/50'
          : 'border-emerald-200/80 bg-white hover:border-emerald-400'
      }`}
    >
      <div className="flex items-center gap-3">
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
            darkMode ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-100 text-emerald-600'
          }`}
        >
          <svg
            aria-hidden="true"
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
            <line x1="12" y1="18" x2="12.01" y2="18" />
          </svg>
        </div>
        <div className="text-left">
          <div className="flex flex-wrap items-center gap-2">
            <p className={`text-sm font-bold ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              {t.apk.installTitle}
            </p>
            {isAndroidBrowser && (
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                {t.apk.nativeApkBadge}
              </span>
            )}
          </div>
          <p className={`text-xs ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
            {t.apk.installSub}
          </p>
        </div>
      </div>

      <span
        className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
          darkMode
            ? 'bg-emerald-500 text-slate-950 group-hover:bg-emerald-400'
            : 'bg-emerald-600 text-white group-hover:bg-emerald-700'
        }`}
      >
        {t.apk.downloadBtn}
      </span>
    </a>
  );
}
