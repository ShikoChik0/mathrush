import { supabase } from '../lib/supabase';
import type { Difficulty } from '../engine/mathrushEngine';
import { translateErrorMessage } from '../i18n/errorMapper';
import { resolveEffectiveLanguage, type AppLanguage } from './preferencesService';

export type DuelPlayerStatus = 'waiting' | 'playing' | 'finished';
export type DuelRoomMode = 'time' | 'sprint';

export interface DuelRoom {
  id: string;
  code: string;
  seed: string;
  mode: DuelRoomMode;
  difficulty: Difficulty;
  target_value: number;
  creator_id: string;
  creator_name: string;
  creator_status: DuelPlayerStatus;
  creator_score: number | null;
  creator_correct: number | null;
  creator_time_ms: number | null;
  creator_finished_at: string | null;
  opponent_id: string | null;
  opponent_name: string | null;
  opponent_status: DuelPlayerStatus;
  opponent_score: number | null;
  opponent_correct: number | null;
  opponent_time_ms: number | null;
  opponent_finished_at: string | null;
  created_at: string;
}

const PUBLIC_WEB_URL = 'https://mathrush.nekos.my.id';
const GUEST_DUEL_ID_KEY = 'mathrush_duel_guest_id';

function requireSupabase() {
  if (!supabase) {
    throw new Error(
      translateErrorMessage('Konfigurasi Supabase belum aktif.', resolveEffectiveLanguage())
    );
  }
  return supabase;
}

/**
 * Mengekstrak pesan error asli baik dari Error JS maupun PostgrestError Supabase
 * dan menerjemahkannya sesuai bahasa aktif aplikasi.
 */
export function formatDuelError(err: unknown, fallback: string, language?: AppLanguage): string {
  const lang = language ?? resolveEffectiveLanguage();
  if (err instanceof Error && err.message) {
    return translateErrorMessage(err.message, lang);
  }
  if (
    err &&
    typeof err === 'object' &&
    'message' in err &&
    typeof (err as { message: unknown }).message === 'string' &&
    (err as { message: string }).message.trim()
  ) {
    return translateErrorMessage((err as { message: string }).message, lang);
  }
  return fallback;
}

export function getDuelPlayerId(authUserId?: string | null): string {
  if (authUserId) return authUserId;
  let guestId = localStorage.getItem(GUEST_DUEL_ID_KEY);
  if (!guestId) {
    guestId = `guest_${crypto.randomUUID().slice(0, 12)}`;
    localStorage.setItem(GUEST_DUEL_ID_KEY, guestId);
  }
  return guestId;
}

function generateShortCode(length = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}

/**
 * Mengubah seed string dari database menjadi integer 32-bit deterministik untuk Mulberry32.
 */
export function seedToNumeric(seed: string): number {
  const trimmed = seed.trim();
  if (/^\d+$/.test(trimmed)) {
    const parsed = Number(trimmed);
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      return parsed >>> 0;
    }
  }
  let hash = 2166136261;
  for (let i = 0; i < trimmed.length; i++) {
    hash ^= trimmed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) || 1;
}

export function buildDuelShareUrl(code: string): string {
  return `${PUBLIC_WEB_URL}/?c=${encodeURIComponent(code.toUpperCase())}`;
}

/**
 * Mengekstrak kode room pendek (4-12 karakter alfanumerik) dari link atau input teks.
 * Mengembalikan null jika input lebih cocok untuk format kode tantangan base64 lama.
 */
export function extractDuelRoomCode(rawInput: string): string | null {
  try {
    let candidate = rawInput.trim();
    if (!candidate) return null;

    if (candidate.includes('?c=') || candidate.includes('&c=')) {
      const url = new URL(candidate.startsWith('http') ? candidate : `https://dummy.local/${candidate}`);
      candidate = (url.searchParams.get('c') ?? '').trim();
    }

    if (/^[A-Za-z0-9]{4,12}$/.test(candidate)) {
      return candidate.toUpperCase();
    }
    return null;
  } catch {
    return null;
  }
}

// 1. Buat Room Duel DULU (belum perlu main)
export async function createDuelRoom(params: {
  mode: DuelRoomMode;
  difficulty: Difficulty;
  targetValue: number;
  creatorId: string;
  creatorName: string;
}): Promise<DuelRoom> {
  const client = requireSupabase();

  for (let attempt = 0; attempt < 3; attempt++) {
    const code = generateShortCode(6);
    const seed = String(Math.floor(Math.random() * 2147483640) + 1);

    const { data, error } = await client
      .from('duel_rooms')
      .insert({
        code,
        seed,
        mode: params.mode,
        difficulty: params.difficulty,
        target_value: params.targetValue,
        creator_id: params.creatorId,
        creator_name: params.creatorName,
      })
      .select()
      .single();

    if (!error) return data as DuelRoom;
    if (error.code !== '23505') throw error;
  }

  throw new Error('Gagal membuat kode room unik, coba lagi.');
}

// 2. Ambil Detail Room dari kode `?c=...`
export async function getDuelRoom(code: string): Promise<DuelRoom | null> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('duel_rooms')
    .select('*')
    .eq('code', code.toUpperCase())
    .maybeSingle();

  if (error) throw error;
  return data as DuelRoom | null;
}

// 3. Tandai Mulai / Gabung Room
export async function joinOrStartDuel(
  code: string,
  playerId: string,
  playerName: string
): Promise<DuelRoom> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('join_or_start_duel', {
    p_code: code.toUpperCase(),
    p_player_id: playerId,
    p_player_name: playerName,
  });

  if (error) throw error;
  return data as DuelRoom;
}

// 4. Submit Skor Setelah Selesai
export async function submitDuelResult(params: {
  code: string;
  playerId: string;
  score: number;
  correct: number;
  timeMs: number;
}): Promise<DuelRoom> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('submit_duel_result', {
    p_code: params.code.toUpperCase(),
    p_player_id: params.playerId,
    p_score: Math.max(0, Math.round(params.score)),
    p_correct: Math.max(0, Math.round(params.correct)),
    p_time_ms: Math.max(0, Math.round(params.timeMs)),
  });

  if (error) throw error;
  return data as DuelRoom;
}

// 5. Ambil Riwayat Duel Terbaru milik pemain
export async function listMyDuelRooms(playerId: string, limit = 10): Promise<DuelRoom[]> {
  if (!supabase || !navigator.onLine) return [];
  const safeId = playerId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return [];

  const { data, error } = await supabase
    .from('duel_rooms')
    .select('*')
    .or(`creator_id.eq.${safeId},opponent_id.eq.${safeId}`)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error || !data) return [];
  return data as DuelRoom[];
}

export async function getMyDuelRooms(playerId: string): Promise<DuelRoom[]> {
  const client = requireSupabase();
  const safeId = playerId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return [];

  const { data, error } = await client
    .from('duel_rooms')
    .select('*')
    .or(`creator_id.eq.${safeId},opponent_id.eq.${safeId}`)
    .order('created_at', { ascending: false })
    .limit(10);

  if (error) throw error;
  return (data ?? []) as DuelRoom[];
}

// 6. Subscribe Realtime agar status & skor lawan langsung muncul tanpa refresh
export function subscribeDuelRoom(
  code: string,
  onUpdate: (room: DuelRoom) => void
): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  const normalizedCode = code.toUpperCase();

  const channel = client
    .channel(`duel-room-${normalizedCode}-${Math.random().toString(36).slice(2, 7)}`)
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'duel_rooms',
        filter: `code=eq.${normalizedCode}`,
      },
      (payload) => {
        onUpdate(payload.new as DuelRoom);
      }
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
