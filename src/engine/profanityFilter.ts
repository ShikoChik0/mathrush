const BLOCKED_WORDS = [
    // Indonesian
    'anjing', 'anjir', 'anjay', 'babi', 'monyet', 'bangsat', 'bgst',
    'kontol', 'kntl', 'memek', 'mmk', 'jembut', 'ngentot', 'entot',
    'pepek', 'perek', 'lonte', 'pelacur', 'jablay', 'tolol', 'goblok',
    'goblog', 'bego', 'idiot', 'bajingan', 'keparat', 'kampret', 'asu',
    'jancok', 'jancuk', 'cuk', 'cok', 'pantek', 'pukimak', 'kimak',
    'silit', 'tempik', 'titit', 'peler', 'coli', 'colmek', 'bokep',
    // English
    'fuck', 'fucker', 'fucking', 'fucked', 'motherfucker', 'shit', 'shitty',
    'bullshit', 'bitch', 'bitches', 'ass', 'asshole', 'dumbass', 'jackass',
    'dipshit', 'bastard', 'dick', 'dickhead', 'cock', 'cocksucker', 'pussy',
    'cunt', 'whore', 'slut', 'twat', 'wanker', 'prick', 'retard', 'retarded',
    'faggot', 'fag', 'nigger', 'nigga', 'slutty', 'porn',
];

const BLOCKED_WORDS_REGEX = new RegExp(`\\b(${BLOCKED_WORDS.join('|')})\\b`, 'i');

function normalizeLeetspeak(text: string): string {
    return text
        .toLowerCase()
        .replace(/4|@/g, 'a')
        .replace(/3/g, 'e')
        .replace(/1|!/g, 'i')
        .replace(/0/g, 'o')
        .replace(/5|\$/g, 's')
        .replace(/7/g, 't')
        .replace(/[^a-z]/g, '');
}

export function containsProfanity(input: string): boolean {
    const raw = input.toLowerCase().trim();
    if (!raw) return false;

    const spaceSeparated = raw.replace(/[\s.,!?;:"'()[\]{}_/\\|-]+/g, ' ').trim();
    if (BLOCKED_WORDS_REGEX.test(spaceSeparated)) {
        return true;
    }

    const tokens = raw.split(/[\s.,!?;:"'()[\]{}_/\\|-]+/).filter(Boolean);
    for (const token of tokens) {
        const normalized = normalizeLeetspeak(token);
        if (normalized && BLOCKED_WORDS.includes(normalized)) {
            return true;
        }
    }
    return false;
}

export function validateProfileInput(
    username: string,
    bio: string
): {
    valid: boolean;
    errorCode?: 'USERNAME_TOO_SHORT' | 'PROFANITY_DETECTED';
    errorMessage?: string;
    cleanUsername: string;
    cleanBio: string;
} {
    const cleanUsername = username.trim().slice(0, 20);
    const cleanBio = bio.trim().slice(0, 100);

    if (cleanUsername.length < 3) {
        return {
            valid: false,
            errorCode: 'USERNAME_TOO_SHORT',
            errorMessage: 'Nama pengguna minimal 3 karakter.',
            cleanUsername,
            cleanBio,
        };
    }
    if (containsProfanity(cleanUsername) || containsProfanity(cleanBio)) {
        return {
            valid: false,
            errorCode: 'PROFANITY_DETECTED',
            errorMessage: 'Nama atau Bio mengandung kata yang tidak diizinkan.',
            cleanUsername,
            cleanBio,
        };
    }
    return { valid: true, cleanUsername, cleanBio };
}