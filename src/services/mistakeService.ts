import { MATH_TRICKS } from '../data/trickLibrary';
import { localDb, type LocalMistakeRecord } from '../db/localDb';
import type { ConcreteOperation, Difficulty, MathQuestion, QuestionLog } from '../engine/mathrushEngine';

const MAX_MISTAKE_BANK = 30;

export function buildMistakeKey(op: ConcreteOperation, equation: string): string {
  return `${op}_${equation.trim()}`;
}

export function findBestTrickIdForMistake(
  op: ConcreteOperation,
  a: number,
  b: number
): string | null {
  if (op === 'add') return 'add_left_to_right';
  if (op === 'sub') return 'sub_round_bridge';
  if (op === 'mul') {
    if (a === 5 || b === 5) return 'mul_by_5';
    if (a === 9 || b === 9) return 'mul_by_9';
    if ((a === 11 && b >= 10 && b <= 99) || (b === 11 && a >= 10 && a <= 99)) {
      return 'mul_by_11';
    }
    if (a >= 11 && a <= 19 && b >= 11 && b <= 19) return 'mul_teens';
    const diff = Math.abs(a - b);
    if (diff > 0 && diff <= 6 && diff % 2 === 0) return 'diff_of_squares';
    return 'mul_teens';
  }
  if (op === 'div') {
    if (b === 5) return 'div_by_5';
    if (b === 25) return 'div_by_25_insane';
    return 'div_by_5';
  }
  if (op === 'div_dec') {
    return b === 25 ? 'div_by_25_insane' : 'div_dec_patterns';
  }
  if (op === 'pow') {
    return b === 2 && a % 10 === 5 ? 'square_ends_5' : 'square_ends_5';
  }
  if (op === 'sqrt') return 'sqrt_4digit';
  if (op === 'pct') return 'pct_blocks';
  if (op === 'mod') return 'mod_fast_multiple';

  const fallback = MATH_TRICKS.find((t) => t.relatedOps.includes(op));
  return fallback?.id ?? null;
}

export async function recordMistakesFromLogs(
  logs: QuestionLog[],
  difficulty: Difficulty
): Promise<void> {
  const wrongLogs = logs.filter((l) => !l.isCorrect);
  if (wrongLogs.length === 0) return;

  const now = Date.now();
  for (let i = 0; i < wrongLogs.length; i += 1) {
    const log = wrongLogs[i];
    const questionKey = buildMistakeKey(log.op, log.equation);
    const existing = await localDb.mistakes.where('questionKey').equals(questionKey).first();
    const trickId = findBestTrickIdForMistake(log.op, log.a, log.b);
    const isDecimal = log.op === 'div_dec' || log.correctAnswer.includes(',');

    await localDb.mistakes.put({
      ...(existing?.id !== undefined ? { id: existing.id } : {}),
      questionKey,
      questionText: log.equation,
      answer: log.correctAnswer,
      a: log.a,
      b: log.b,
      numericAnswer: log.numericAnswer,
      isDecimal,
      userAnswer: log.userInput,
      op: log.op,
      difficulty,
      trickId,
      createdAt: now + i,
      wrongCount: (existing?.wrongCount ?? 0) + 1,
    });
  }

  const total = await localDb.mistakes.count();
  if (total > MAX_MISTAKE_BANK) {
    const oldest = await localDb.mistakes
      .orderBy('createdAt')
      .limit(total - MAX_MISTAKE_BANK)
      .toArray();
    const idsToDelete = oldest
      .map((item) => item.id)
      .filter((id): id is number => id !== undefined);
    if (idsToDelete.length > 0) {
      await localDb.mistakes.bulkDelete(idsToDelete);
    }
  }
}

export async function markMistakeSolved(
  equation: string,
  op: ConcreteOperation
): Promise<boolean> {
  const key = buildMistakeKey(op, equation);
  const existing = await localDb.mistakes.where('questionKey').equals(key).first();
  if (!existing || existing.id === undefined) return false;
  await localDb.mistakes.delete(existing.id);
  return true;
}

export function buildMistakeReviewQuestions(
  mistakes: LocalMistakeRecord[]
): MathQuestion[] {
  return mistakes.map((m, idx) => ({
    id: `mr_${m.id ?? idx}_${Date.now()}`,
    display: m.questionText,
    operation: m.op,
    a: m.a,
    b: m.b,
    difficulty: m.difficulty,
    numericAnswer: m.numericAnswer,
    expectedInput: m.answer,
    isDecimal: m.isDecimal,
    createdAt: performance.now(),
    trickId: m.trickId,
  }));
}
