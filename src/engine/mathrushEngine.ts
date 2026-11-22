export type Difficulty = 'easy' | 'medium' | 'hard' | 'insane';

export type BasicOperation = 'add' | 'sub' | 'mul' | 'div';
export type InsaneOperation = 'div_dec' | 'pow' | 'sqrt' | 'pct' | 'mod';
export type ConcreteOperation = BasicOperation | InsaneOperation;
export type Operation = ConcreteOperation | 'mixed';

export type GameMode = 'ranked_timed' | 'ranked_sprint' | 'zen_practice';

export interface MathQuestion {
    id: string;
    display: string;
    operation: ConcreteOperation;
    a: number;
    b: number;
    difficulty: Difficulty;
    numericAnswer: number;
    expectedInput: string;
    isDecimal: boolean;
    createdAt: number;
}

export interface QuestionLog {
    questionId: string;
    equation: string;
    op: ConcreteOperation;
    a: number;
    b: number;
    numericAnswer: number;
    userInput: string;
    correctAnswer: string;
    timeTakenMs: number;
    pointsEarned: number;
    isCorrect: boolean;
}

export interface SessionSummary {
    rawScore: number;
    finalPureScore: number;
    questXpEarned: number;
    accuracyPct: number;
    totalTimeMs: number;
    avgTimePerQuestionMs: number;
    correctCount: number;
    wrongOrSkippedCount: number;
}

export const DIFFICULTY_CONFIG: Record<
    Difficulty,
    { basePoints: number; targetTimeMs: number; minMs: number; xpPerCorrect: number; label: string }
> = {
    easy: { basePoints: 100, targetTimeMs: 1500, minMs: 80, xpPerCorrect: 5, label: 'Mudah (1x)' },
    medium: { basePoints: 300, targetTimeMs: 2500, minMs: 120, xpPerCorrect: 12, label: 'Sedang (3x)' },
    hard: { basePoints: 800, targetTimeMs: 4000, minMs: 180, xpPerCorrect: 25, label: 'Sulit (8x)' },
    insane: { basePoints: 2000, targetTimeMs: 6000, minMs: 250, xpPerCorrect: 50, label: 'Insane (20x)' },
};

export const SKIP_COOLDOWN_MS = 800;

export const triggerHaptic = (type: 'correct' | 'wrong_skip') => {
    if (typeof window !== 'undefined' && 'vibrate' in navigator) {
        try {
            navigator.vibrate(type === 'correct' ? 15 : [40, 50, 70]);
        } catch {
            // Abaikan pada perangkat tanpa motor vibrasi
        }
    }
};

const randInt = (min: number, max: number): number =>
    Math.floor(Math.random() * (max - min + 1)) + min;

const pickRandom = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

const gcd = (x: number, y: number): number => (y === 0 ? x : gcd(y, x % y));

export const normalizeUserInput = (rawInput: string): string =>
    rawInput.trim().replace(/\./g, ',').replace(/[^0-9,-]/g, '');

export function createMathQuestion(
    difficulty: Difficulty,
    allowedOperations: Operation[] = ['mixed']
): MathQuestion {
    let pool: ConcreteOperation[] = [];

    if (allowedOperations.includes('mixed')) {
        pool =
            difficulty === 'insane'
                ? ['add', 'sub', 'mul', 'div', 'pow', 'sqrt', 'pct', 'mod', 'div_dec']
                : ['add', 'sub', 'mul', 'div'];
    } else {
        pool = allowedOperations.filter((op): op is ConcreteOperation => op !== 'mixed');
        if (pool.length === 0) pool = ['add'];
    }

    const selectedOp = pickRandom(pool);
    let display = '';
    let a = 0;
    let b = 0;
    let numericAnswer = 0;
    let isDecimal = false;

    if (selectedOp === 'pow') {
        const type = randInt(1, 3);
        if (type === 1) {
            a = randInt(11, 32);
            b = 2;
            display = `${a}²`;
        } else if (type === 2) {
            a = randInt(2, 9);
            b = 3;
            display = `${a}³`;
        } else {
            a = randInt(2, 5);
            b = a <= 3 ? randInt(4, 6) : 4;
            display = `${a}^${b}`;
        }
        numericAnswer = Math.pow(a, b);
    } else if (selectedOp === 'sqrt') {
        const ans = randInt(12, 45);
        a = ans * ans;
        b = 0;
        display = `√${a}`;
        numericAnswer = ans;
    } else if (selectedOp === 'pct') {
        a = pickRandom([5, 10, 15, 20, 25, 30, 35, 40, 60, 75, 80, 125, 150]);
        const step = 100 / gcd(a, 100);
        b = step * randInt(2, 25);
        display = `${a}% × ${b}`;
        numericAnswer = Math.round(((a * b) / 100 + 1e-9) * 100) / 100;
    } else if (selectedOp === 'mod') {
        b = randInt(6, 19);
        const rem = randInt(1, b - 1);
        a = b * randInt(5, 15) + rem;
        display = `${a} mod ${b}`;
        numericAnswer = rem;
    } else if (selectedOp === 'div_dec') {
        b = pickRandom([3, 4, 6, 8, 9, 11, 12, 16, 25]);
        let rounded = 0;
        do {
            a = randInt(b + 1, b * 15);
            rounded = Math.round((a / b + 1e-9) * 100) / 100;
        } while (a % b === 0 || Math.round(rounded * 100) % 10 === 0);
        display = `${a} ÷ ${b}`;
        numericAnswer = rounded;
        isDecimal = true;
    } else {
        if (difficulty === 'easy') {
            if (selectedOp === 'add') { a = randInt(2, 20); b = randInt(2, 20); numericAnswer = a + b; display = `${a} + ${b}`; }
            if (selectedOp === 'sub') { a = randInt(10, 30); b = randInt(2, a - 1); numericAnswer = a - b; display = `${a} - ${b}`; }
            if (selectedOp === 'mul') { a = randInt(2, 9); b = randInt(2, 9); numericAnswer = a * b; display = `${a} × ${b}`; }
            if (selectedOp === 'div') { b = randInt(2, 9); numericAnswer = randInt(2, 9); a = b * numericAnswer; display = `${a} ÷ ${b}`; }
        } else if (difficulty === 'medium') {
            if (selectedOp === 'add') { a = randInt(25, 99); b = randInt(15, 89); numericAnswer = a + b; display = `${a} + ${b}`; }
            if (selectedOp === 'sub') { a = randInt(40, 150); b = randInt(15, a - 5); numericAnswer = a - b; display = `${a} - ${b}`; }
            if (selectedOp === 'mul') { a = randInt(11, 19); b = randInt(3, 12); numericAnswer = a * b; display = `${a} × ${b}`; }
            if (selectedOp === 'div') { b = randInt(4, 12); numericAnswer = randInt(6, 16); a = b * numericAnswer; display = `${a} ÷ ${b}`; }
        } else {
            if (selectedOp === 'add') { a = randInt(120, 650); b = randInt(110, 550); numericAnswer = a + b; display = `${a} + ${b}`; }
            if (selectedOp === 'sub') { a = randInt(150, 800); b = randInt(80, 600); numericAnswer = a - b; display = `${a} - ${b}`; }
            if (selectedOp === 'mul') { a = randInt(14, 35); b = randInt(12, 25); numericAnswer = a * b; display = `${a} × ${b}`; }
            if (selectedOp === 'div') { b = randInt(12, 24); numericAnswer = randInt(11, 29); a = b * numericAnswer; display = `${a} ÷ ${b}`; }
        }
    }

    const expectedInput = isDecimal
        ? numericAnswer.toFixed(2).replace('.', ',')
        : numericAnswer.toString().replace('.', ',');

    return {
        id: Math.random().toString(36).substring(2, 9),
        display,
        operation: selectedOp,
        a,
        b,
        difficulty,
        numericAnswer,
        expectedInput,
        isDecimal,
        createdAt: performance.now(),
    };
}

export function calculateQuestionScore(
    difficulty: Difficulty,
    timeTakenMs: number,
    currentStreak: number,
    mode: GameMode
): number {
    if (mode === 'zen_practice') return 0;

    const { basePoints, targetTimeMs, minMs } = DIFFICULTY_CONFIG[difficulty];
    const safeTime = Math.max(minMs, timeTakenMs);
    const speedFactor = Math.pow(targetTimeMs / (targetTimeMs + safeTime), 2);
    const streakMultiplier = 1 + Math.min(currentStreak, 10) * 0.05;

    return Math.max(1, Math.round(basePoints * (speedFactor * 4) * streakMultiplier));
}

export function checkAutoSubmit(
    question: MathQuestion,
    rawUserInput: string,
    currentStreak: number,
    mode: GameMode,
    nowMs: number = performance.now()
): { isCorrect: boolean; log?: QuestionLog } {
    const cleanInput = normalizeUserInput(rawUserInput);

    if (cleanInput === question.expectedInput) {
        const rawTimeMs = Math.round(nowMs - question.createdAt);
        const { minMs } = DIFFICULTY_CONFIG[question.difficulty];
        // Pastikan minimal sesuai batas wajar agar tidak gagal validasi jika terjadi pembulatan clock browser
        const timeTakenMs = Math.max(minMs, rawTimeMs);
        const pointsEarned = calculateQuestionScore(question.difficulty, timeTakenMs, currentStreak, mode);

        triggerHaptic('correct');

        return {
            isCorrect: true,
            log: {
                questionId: question.id,
                equation: question.display,
                op: question.operation,
                a: question.a,
                b: question.b,
                numericAnswer: question.numericAnswer,
                userInput: cleanInput,
                correctAnswer: question.expectedInput,
                timeTakenMs,
                pointsEarned,
                isCorrect: true,
            },
        };
    }

    return { isCorrect: false };
}

export function handleSkipAsWrong(
    question: MathQuestion,
    rawUserInput: string,
    nowMs: number = performance.now()
): QuestionLog {
    const timeTakenMs = Math.max(1, Math.round(nowMs - question.createdAt));
    const cleanInput = normalizeUserInput(rawUserInput);

    triggerHaptic('wrong_skip');

    return {
        questionId: question.id,
        equation: question.display,
        op: question.operation,
        a: question.a,
        b: question.b,
        numericAnswer: question.numericAnswer,
        userInput: cleanInput.length > 0 ? `${cleanInput} (LEWATI)` : 'LEWATI',
        correctAnswer: question.expectedInput,
        timeTakenMs,
        pointsEarned: 0,
        isCorrect: false,
    };
}

export function summarizeGameSession(
    logs: QuestionLog[],
    difficulty: Difficulty,
    mode: GameMode
): SessionSummary {
    const totalQuestions = logs.length;
    if (totalQuestions === 0) {
        return {
            rawScore: 0,
            finalPureScore: 0,
            questXpEarned: 0,
            accuracyPct: 0,
            totalTimeMs: 0,
            avgTimePerQuestionMs: 0,
            correctCount: 0,
            wrongOrSkippedCount: 0,
        };
    }

    const correctCount = logs.filter((l) => l.isCorrect).length;
    const wrongOrSkippedCount = totalQuestions - correctCount;
    const accuracyPct = Math.round((correctCount / totalQuestions) * 1000) / 10;
    const rawScore = logs.reduce((sum, l) => sum + l.pointsEarned, 0);
    const totalTimeMs = logs.reduce((sum, l) => sum + l.timeTakenMs, 0);
    const avgTimePerQuestionMs = Math.round(totalTimeMs / totalQuestions);

    const accuracyMultiplier = accuracyPct < 75 ? Math.pow(accuracyPct / 100, 2) : 1;
    const finalPureScore = mode === 'zen_practice' ? 0 : Math.round(rawScore * accuracyMultiplier);
    const questXpEarned = mode === 'zen_practice' ? 0 : correctCount * DIFFICULTY_CONFIG[difficulty].xpPerCorrect;

    return {
        rawScore,
        finalPureScore,
        questXpEarned,
        accuracyPct,
        totalTimeMs,
        avgTimePerQuestionMs,
        correctCount,
        wrongOrSkippedCount,
    };
}

export function calculateUserLevel(totalQuestXp: number): {
    level: number;
    currentLevelXp: number;
    nextLevelXp: number;
    rankTitle: string;
} {
    const level = Math.floor(Math.sqrt(totalQuestXp / 120)) + 1;
    const currentLevelStartXp = Math.pow(level - 1, 2) * 120;
    const nextLevelStartXp = Math.pow(level, 2) * 120;

    let rankTitle = 'Pemula Kilat';
    if (level >= 50) rankTitle = 'Grandmaster MathRush';
    else if (level >= 30) rankTitle = 'Kalkulator Hidup';
    else if (level >= 15) rankTitle = 'Ahli Mentalist';
    else if (level >= 5) rankTitle = 'Penghitung Cepat';

    return {
        level,
        currentLevelXp: totalQuestXp - currentLevelStartXp,
        nextLevelXp: nextLevelStartXp - currentLevelStartXp,
        rankTitle,
    };
}