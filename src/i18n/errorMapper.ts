import type { AppLanguage } from '../services/preferencesService';

export function formatI18nTemplate(
  template: string,
  vars?: Record<string, string | number>
): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_match, key: string) =>
    vars[key] !== undefined ? String(vars[key]) : `{${key}}`
  );
}

const RPC_ERROR_PATTERNS: Array<{
  pattern: RegExp;
  id: string | ((m: RegExpMatchArray) => string);
  en: string | ((m: RegExpMatchArray) => string);
}> = [
  {
    pattern: /Harus login untuk klaim misi ke Cloud/i,
    id: 'Harus login untuk klaim misi ke Cloud.',
    en: 'Please sign in to claim quests to Cloud.',
  },
  {
    pattern: /ID Misi tidak dikenal/i,
    id: 'ID Misi tidak dikenal.',
    en: 'Unknown quest ID.',
  },
  {
    pattern: /Tipe misi harus daily atau weekly/i,
    id: 'Tipe misi harus daily atau weekly.',
    en: 'Quest type must be daily or weekly.',
  },
  {
    pattern: /Tidak ada sesi aktif/i,
    id: 'Tidak ada sesi aktif.',
    en: 'No active session found.',
  },
  {
    pattern: /Room duel tidak ditemukan/i,
    id: 'Room duel tidak ditemukan.',
    en: 'Duel room not found.',
  },
  {
    pattern: /Room duel ini sudah penuh/i,
    id: 'Room duel ini sudah penuh (1 vs 1).',
    en: 'This duel room is already full (1v1).',
  },
  {
    pattern: /Data skor tidak valid/i,
    id: 'Data skor tidak valid.',
    en: 'Invalid score payload.',
  },
  {
    pattern: /Harus login untuk mengirim skor/i,
    id: 'Harus login untuk mengirim skor.',
    en: 'Please sign in to submit Ranked scores.',
  },
  {
    pattern: /Kesulitan tidak valid/i,
    id: 'Kesulitan tidak valid.',
    en: 'Invalid difficulty level.',
  },
  {
    pattern: /Mode tidak valid untuk Leaderboard/i,
    id: 'Mode tidak valid untuk Leaderboard.',
    en: 'Mode is not eligible for the Leaderboard.',
  },
  {
    pattern: /Log sesi tidak valid/i,
    id: 'Log sesi tidak valid.',
    en: 'Invalid session logs.',
  },
  {
    pattern: /Anomali waktu terdeteksi/i,
    id: 'Anomali waktu terdeteksi.',
    en: 'Timing anomaly detected.',
  },
  {
    pattern: /Kecepatan menjawab di bawah batas wajar\s*\(<\s*(\d+)ms\)/i,
    id: (m) => `Kecepatan menjawab di bawah batas wajar (< ${m[1]}ms).`,
    en: (m) => `Response speed below allowed human threshold (< ${m[1]}ms).`,
  },
  {
    pattern: /Manipulasi jawaban matematika terdeteksi/i,
    id: 'Manipulasi jawaban matematika terdeteksi.',
    en: 'Answer verification failed.',
  },
  {
    pattern: /Total durasi melebihi batas mode waktu/i,
    id: 'Total durasi melebihi batas mode waktu.',
    en: 'Total duration exceeded the timed mode limit.',
  },
  {
    pattern: /Jumlah soal tidak sesuai mode Sprint/i,
    id: 'Jumlah soal tidak sesuai mode Sprint.',
    en: 'Question count does not match Sprint target.',
  },
  {
    pattern: /Harus login terlebih dahulu/i,
    id: 'Harus login terlebih dahulu.',
    en: 'Please sign in first.',
  },
  {
    pattern: /Nama pengguna harus 3-20 karakter/i,
    id: 'Nama pengguna harus 3–20 karakter.',
    en: 'Display name must be 3–20 characters.',
  },
  {
    pattern: /Invalid preferred_language|Invalid preferred_theme/i,
    id: 'Preferensi bahasa atau tema tidak valid.',
    en: 'Invalid language or theme preference.',
  },
  {
    pattern: /^Unauthorized$/i,
    id: 'Sesi tidak sah. Silakan masuk ulang.',
    en: 'Unauthorized session. Please sign in again.',
  },
  {
    pattern: /Konfigurasi Supabase belum aktif|Supabase tidak aktif/i,
    id: 'Konfigurasi Supabase belum aktif.',
    en: 'Supabase configuration is not active.',
  },
  {
    pattern: /Gagal membuat kode room unik/i,
    id: 'Gagal membuat kode room unik, coba lagi.',
    en: 'Failed to generate a unique room code. Please try again.',
  },
  {
    pattern: /Failed to fetch|NetworkError|Load failed|network/i,
    id: 'Koneksi jaringan bermasalah. Periksa internet kamu.',
    en: 'Network connection error. Please check your internet.',
  },
];

export function translateErrorMessage(rawMessage: string, language: AppLanguage): string {
  const trimmed = rawMessage.trim();
  if (!trimmed) return rawMessage;

  for (const entry of RPC_ERROR_PATTERNS) {
    const match = trimmed.match(entry.pattern);
    if (match) {
      const target = language === 'en' ? entry.en : entry.id;
      return typeof target === 'function' ? target(match) : target;
    }
  }

  return trimmed;
}
