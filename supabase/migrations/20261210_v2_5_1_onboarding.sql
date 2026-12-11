-- v2.5.1: Tambah status onboarding lintas perangkat pada user_profiles
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS onboarding_completed boolean NOT NULL DEFAULT false;

-- Tandai seluruh akun lama (yang sudah punya quest_xp, games_played, atau sudah ada sebelum migrasi ini)
-- sebagai sudah menyelesaikan onboarding agar tidak terganggu saat update ke v2.5.1
UPDATE public.user_profiles
SET onboarding_completed = true
WHERE onboarding_completed = false
  AND (
    quest_xp > 0
    OR games_played > 0
    OR updated_at <= now()
  );

NOTIFY pgrst, 'reload schema';
