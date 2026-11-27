import type { Difficulty, Operation } from './mathrushEngine';

/**
 * PRNG deterministik (Mulberry32) agar seed yang sama selalu menghasilkan urutan soal 100% identik
 */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface FriendChallengePayload {
  seed: number;
  difficulty: Difficulty;
  count: number;
  ops: Operation[];
  creatorName: string;
  creatorScore: number;
  creatorAccuracy: number;
  creatorAvgMs: number;
}

const VALID_DIFFS: Difficulty[] = ['easy', 'medium', 'hard', 'insane'];

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const normalized = b64.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeChallengePayload(payload: FriendChallengePayload): string {
  const compact = {
    s: payload.seed,
    d: payload.difficulty,
    n: payload.count,
    o: payload.ops,
    u: payload.creatorName.slice(0, 20),
    p: Math.round(payload.creatorScore),
    a: Math.round(payload.creatorAccuracy * 10) / 10,
    t: Math.round(payload.creatorAvgMs),
  };
  return toBase64Url(JSON.stringify(compact));
}

const PUBLIC_SHARE_ORIGIN = 'https://mathrush.nekos.my.id';

export function buildChallengeShareUrl(payload: FriendChallengePayload): string {
  const code = encodeChallengePayload(payload);
  return `${PUBLIC_SHARE_ORIGIN}/?c=${code}`;
}

export function decodeChallengeCode(rawInput: string): FriendChallengePayload | null {
  try {
    let code = rawInput.trim();
    if (!code) return null;

    // Jika user menempel URL lengkap (https://mathrush.nekos.my.id/?c=...)
    if (code.includes('?c=') || code.includes('&c=')) {
      const url = new URL(code.startsWith('http') ? code : `https://dummy.local/${code}`);
      code = url.searchParams.get('c') ?? '';
    }
    if (!code) return null;

    const parsed = JSON.parse(fromBase64Url(code)) as Record<string, unknown>;
    const seed = Number(parsed.s);
    const difficulty = parsed.d as Difficulty;
    const count = Number(parsed.n);
    const ops: Operation[] = Array.isArray(parsed.o) ? (parsed.o as Operation[]) : ['mixed'];

    if (!Number.isFinite(seed) || !VALID_DIFFS.includes(difficulty) || count < 5 || count > 50) {
      return null;
    }

    return {
      seed: Math.floor(seed),
      difficulty,
      count: Math.floor(count),
      ops: ops.length > 0 ? ops : ['mixed'],
      creatorName: typeof parsed.u === 'string' && parsed.u.trim() ? parsed.u.trim() : 'Teman MathRush',
      creatorScore: Math.max(0, Number(parsed.p) || 0),
      creatorAccuracy: Math.min(100, Math.max(0, Number(parsed.a) || 0)),
      creatorAvgMs: Math.max(100, Number(parsed.t) || 1000),
    };
  } catch {
    return null;
  }
}
