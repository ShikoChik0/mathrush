import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

export type HapticLevel = 'full' | 'gameplay' | 'off';

const HAPTIC_STORAGE_KEY = 'mr_haptic_level_v1';

function isMobileOrNativeDefault(): boolean {
  if (Capacitor.isNativePlatform()) return true;
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if (/android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent)) return true;
  if (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) {
    return true;
  }
  return false;
}

export function getDefaultHapticLevel(): HapticLevel {
  return isMobileOrNativeDefault() ? 'full' : 'off';
}

export function loadHapticLevel(): HapticLevel {
  if (typeof window === 'undefined') return 'off';
  try {
    const raw = window.localStorage.getItem(HAPTIC_STORAGE_KEY);
    if (raw === 'full' || raw === 'gameplay' || raw === 'off') {
      return raw;
    }
  } catch {
    // Ignore storage read issues
  }
  return getDefaultHapticLevel();
}

export function saveHapticLevel(level: HapticLevel): HapticLevel {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(HAPTIC_STORAGE_KEY, level);
    } catch {
      // Ignore storage quota issues
    }
  }
  return level;
}

function vibrateWeb(pattern: number | number[]): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore unsupported or blocked vibration calls
  }
}

export function hapticNav(): void {
  const level = loadHapticLevel();
  if (level !== 'full') return;

  if (Capacitor.isNativePlatform()) {
    void Haptics.selectionChanged().catch(() => {});
    return;
  }
  vibrateWeb(8);
}

export function hapticCorrect(): void {
  const level = loadHapticLevel();
  if (level === 'off') return;

  if (Capacitor.isNativePlatform()) {
    void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
    return;
  }
  vibrateWeb(12);
}

export function hapticWrong(): void {
  const level = loadHapticLevel();
  if (level === 'off') return;

  if (Capacitor.isNativePlatform()) {
    void Haptics.notification({ type: NotificationType.Error }).catch(() => {});
    return;
  }
  vibrateWeb([25, 35, 25]);
}

export function hapticCountdown(isGo: boolean): void {
  const level = loadHapticLevel();
  if (level === 'off') return;

  if (Capacitor.isNativePlatform()) {
    void Haptics.impact({
      style: isGo ? ImpactStyle.Medium : ImpactStyle.Light,
    }).catch(() => {});
    return;
  }
  vibrateWeb(isGo ? 18 : 8);
}

export function hapticSuccess(): void {
  const level = loadHapticLevel();
  if (level === 'off') return;

  if (Capacitor.isNativePlatform()) {
    void Haptics.notification({ type: NotificationType.Success }).catch(() => {});
    return;
  }
  vibrateWeb([15, 40, 25]);
}

export function previewHapticForLevel(level: HapticLevel): void {
  if (level === 'off') return;
  if (level === 'full') {
    hapticNav();
    return;
  }
  hapticCorrect();
}
