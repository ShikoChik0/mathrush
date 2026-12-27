-- MathRush v2.5.1: Sinkronisasi status tutorial lintas perangkat
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS onboarding_completed boolean NOT NULL DEFAULT false;

-- Tandai akun lama yang sudah pernah main agar tidak terkena tutorial lagi
UPDATE public.user_profiles up
SET onboarding_completed = true
WHERE up.onboarding_completed = false
  AND (
    EXISTS (
      SELECT 1 FROM public.personal_bests pb WHERE pb.user_id = up.user_id
    )
    OR EXISTS (
      SELECT 1 FROM public.daily_challenge_attempts dc WHERE dc.user_id = up.user_id
    )
  );
