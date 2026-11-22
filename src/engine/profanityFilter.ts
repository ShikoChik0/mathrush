const BLOCKED_WORDS = [
    'anjing', 'anjir', 'anjay', 'babi', 'monyet', 'bangsat', 'bgst',
    'kontol', 'kntl', 'memek', 'mmk', 'jembut', 'ngentot', 'entot',
    'pepek', 'perek', 'lonte', 'pelacur', 'jablay', 'tolol', 'goblok',
    'goblog', 'bego', 'idiot', 'bajingan', 'keparat', 'kampret', 'asu',
    'jancok', 'jancuk', 'cuk', 'cok', 'pantek', 'pukimak', 'kimak',
    'silit', 'tempik', 'fuck', 'shit', 'bitch', 'asshole', 'dick', 'pussy',
];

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
    const normalized = normalizeLeetspeak(input);
    const words = input.toLowerCase().split(/\s+/);
    for (const bad of BLOCKED_WORDS) {
        if (words.includes(bad) || normalized.includes(bad)) return true;
    }
    return false;
}

export function validateProfileInput(
    username: string,
    bio: string
): { valid: boolean; errorMessage?: string; cleanUsername: string; cleanBio: string } {
    const cleanUsername = username.trim().slice(0, 20);
    const cleanBio = bio.trim().slice(0, 100);

    if (cleanUsername.length < 3) {
        return { valid: false, errorMessage: 'Nama pengguna minimal 3 karakter.', cleanUsername, cleanBio };
    }
    if (containsProfanity(cleanUsername) || containsProfanity(cleanBio)) {
        return { valid: false, errorMessage: 'Nama atau Bio mengandung kata yang tidak diizinkan.', cleanUsername, cleanBio };
    }
    return { valid: true, cleanUsername, cleanBio };
}