import { supabase } from '../lib/supabase';

const ONBOARDING_STORAGE_KEY = 'mathrush_onboarding_completed_v1';

export function isOnboardingCompletedLocally(): boolean {
    try {
        return localStorage.getItem(ONBOARDING_STORAGE_KEY) === 'true';
    } catch {
        return false;
    }
}

export function setOnboardingCompletedLocally(completed: boolean): void {
    try {
        if (completed) {
            localStorage.setItem(ONBOARDING_STORAGE_KEY, 'true');
        } else {
            localStorage.removeItem(ONBOARDING_STORAGE_KEY);
        }
    } catch {
        // Abaikan jika storage dibatasi browser
    }
}

export async function fetchCloudOnboardingStatus(userId: string): Promise<boolean | null> {
    if (!supabase || !userId) return null;

    try {
        const { data, error } = await supabase
            .from('user_profiles')
            .select('onboarding_completed')
            .eq('user_id', userId)
            .maybeSingle();

        if (error || !data) return null;
        return Boolean(data.onboarding_completed);
    } catch {
        return null;
    }
}

export async function markOnboardingCompletedCloud(userId: string): Promise<void> {
    if (!supabase || !userId) return;

    try {
        await supabase
            .from('user_profiles')
            .update({ onboarding_completed: true })
            .eq('user_id', userId);
    } catch {
        // Offline-first: gagal sync tidak boleh mengganggu UX
    }
}

/**
 * Menentukan apakah user sudah melewati onboarding/tutorial:
 * 1. Jika perangkat lokal sudah menandai selesai -> true (ikut sync ke cloud jika login)
 * 2. Jika perangkat lama (v2.5.0) sudah punya riwayat main di Dexie -> true
 * 3. Jika login di perangkat baru -> cek status dari Supabase user_profiles
 */
export async function resolveOnboardingStatus(params: {
    userId?: string | null;
    hasLocalHistory: boolean;
}): Promise<boolean> {
    const { userId, hasLocalHistory } = params;

    if (isOnboardingCompletedLocally()) {
        if (userId) {
            void markOnboardingCompletedCloud(userId);
        }
        return true;
    }

    if (hasLocalHistory) {
        setOnboardingCompletedLocally(true);
        if (userId) {
            void markOnboardingCompletedCloud(userId);
        }
        return true;
    }

    if (userId) {
        const cloudDone = await fetchCloudOnboardingStatus(userId);
        if (cloudDone === true) {
            setOnboardingCompletedLocally(true);
            return true;
        }
        if (cloudDone === false) {
            return false;
        }
    }

    return false;
}

/**
 * Dipanggil saat user menyelesaikan tur ATAU menekan tombol Lewati.
 */
export async function completeOnboarding(userId?: string | null): Promise<void> {
    setOnboardingCompletedLocally(true);
    if (userId) {
        await markOnboardingCompletedCloud(userId);
    }
}
