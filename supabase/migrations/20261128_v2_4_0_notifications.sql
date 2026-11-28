-- MathRush v2.4.0 — Notification Preferences, Activity Tracking, Web Push Subscriptions & Hourly Cron
-- Execute in Supabase SQL Editor or via `supabase db push`

-- 1. Extend public.user_profiles with notification preferences & telemetry timestamps
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS notif_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS notif_daily boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notif_weekly boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notif_study_tip boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notif_duel boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notif_time_preset text NOT NULL DEFAULT 'evening'
    CHECK (notif_time_preset IN ('morning', 'afternoon', 'evening')),
  ADD COLUMN IF NOT EXISTS notif_timezone text NOT NULL DEFAULT 'Asia/Jakarta',
  ADD COLUMN IF NOT EXISTS notif_study_topic text,
  ADD COLUMN IF NOT EXISTS last_played_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_learned_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_daily_notif_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_weekly_notif_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_study_notif_at timestamptz,
  ADD COLUMN IF NOT EXISTS ignored_notif_streak integer NOT NULL DEFAULT 0;

-- 2. Web Push Subscriptions table with strict RLS
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  player_id text,
  endpoint text UNIQUE NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  platform text NOT NULL DEFAULT 'web' CHECK (platform IN ('web', 'android_fcm')),
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id
  ON public.push_subscriptions (user_id);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_player_id
  ON public.push_subscriptions (player_id)
  WHERE player_id IS NOT NULL;

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'push_subscriptions'
      AND policyname = 'User kelola push subscription sendiri'
  ) THEN
    CREATE POLICY "User kelola push subscription sendiri"
      ON public.push_subscriptions
      FOR ALL
      TO authenticated
      USING ((select auth.uid()) = user_id)
      WITH CHECK ((select auth.uid()) = user_id);
  END IF;
END
$$;

-- 3. SECURITY DEFINER RPCs
CREATE OR REPLACE FUNCTION public.upsert_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_platform text DEFAULT 'web',
  p_player_id text DEFAULT NULL,
  p_user_agent text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_sub_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_endpoint IS NULL OR LENGTH(TRIM(p_endpoint)) < 10 THEN
    RAISE EXCEPTION 'Invalid push endpoint';
  END IF;

  IF p_p256dh IS NULL OR LENGTH(TRIM(p_p256dh)) = 0 OR p_auth IS NULL OR LENGTH(TRIM(p_auth)) = 0 THEN
    RAISE EXCEPTION 'Invalid push encryption keys';
  END IF;

  IF p_platform NOT IN ('web', 'android_fcm') THEN
    RAISE EXCEPTION 'Invalid push platform';
  END IF;

  INSERT INTO public.push_subscriptions (
    user_id, player_id, endpoint, p256dh, auth, platform, user_agent, created_at, updated_at
  )
  VALUES (
    v_uid,
    COALESCE(NULLIF(TRIM(p_player_id), ''), v_uid::text),
    TRIM(p_endpoint),
    TRIM(p_p256dh),
    TRIM(p_auth),
    p_platform,
    LEFT(COALESCE(p_user_agent, ''), 500),
    now(),
    now()
  )
  ON CONFLICT (endpoint) DO UPDATE
  SET
    user_id = EXCLUDED.user_id,
    player_id = EXCLUDED.player_id,
    p256dh = EXCLUDED.p256dh,
    auth = EXCLUDED.auth,
    platform = EXCLUDED.platform,
    user_agent = EXCLUDED.user_agent,
    updated_at = now()
  RETURNING id INTO v_sub_id;

  RETURN v_sub_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_push_subscription(p_endpoint text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  DELETE FROM public.push_subscriptions
  WHERE user_id = v_uid
    AND endpoint = TRIM(p_endpoint);
END;
$$;

CREATE OR REPLACE FUNCTION public.update_notification_preferences(
  p_notif_enabled boolean DEFAULT NULL,
  p_notif_daily boolean DEFAULT NULL,
  p_notif_weekly boolean DEFAULT NULL,
  p_notif_study_tip boolean DEFAULT NULL,
  p_notif_duel boolean DEFAULT NULL,
  p_notif_time_preset text DEFAULT NULL,
  p_notif_timezone text DEFAULT NULL,
  p_notif_study_topic text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_result jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_notif_time_preset IS NOT NULL AND p_notif_time_preset NOT IN ('morning', 'afternoon', 'evening') THEN
    RAISE EXCEPTION 'Invalid notif_time_preset';
  END IF;

  INSERT INTO public.user_profiles (user_id)
  VALUES (v_uid)
  ON CONFLICT (user_id) DO NOTHING;

  UPDATE public.user_profiles up
  SET
    notif_enabled = COALESCE(p_notif_enabled, up.notif_enabled),
    notif_daily = COALESCE(p_notif_daily, up.notif_daily),
    notif_weekly = COALESCE(p_notif_weekly, up.notif_weekly),
    notif_study_tip = COALESCE(p_notif_study_tip, up.notif_study_tip),
    notif_duel = COALESCE(p_notif_duel, up.notif_duel),
    notif_time_preset = COALESCE(p_notif_time_preset, up.notif_time_preset),
    notif_timezone = COALESCE(NULLIF(TRIM(p_notif_timezone), ''), up.notif_timezone),
    notif_study_topic = COALESCE(NULLIF(TRIM(p_notif_study_topic), ''), up.notif_study_topic),
    updated_at = now()
  WHERE up.user_id = v_uid
  RETURNING jsonb_build_object(
    'notif_enabled', up.notif_enabled,
    'notif_daily', up.notif_daily,
    'notif_weekly', up.notif_weekly,
    'notif_study_tip', up.notif_study_tip,
    'notif_duel', up.notif_duel,
    'notif_time_preset', up.notif_time_preset,
    'notif_timezone', up.notif_timezone,
    'notif_study_topic', up.notif_study_topic
  ) INTO v_result;

  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.touch_user_activity(
  p_activity text,
  p_study_topic text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_activity NOT IN ('played', 'learned', 'opened') THEN
    RAISE EXCEPTION 'Invalid activity type';
  END IF;

  UPDATE public.user_profiles up
  SET
    last_played_at = CASE WHEN p_activity = 'played' THEN now() ELSE up.last_played_at END,
    last_learned_at = CASE WHEN p_activity = 'learned' THEN now() ELSE up.last_learned_at END,
    ignored_notif_streak = 0,
    notif_study_topic = COALESCE(NULLIF(TRIM(p_study_topic), ''), up.notif_study_topic),
    updated_at = now()
  WHERE up.user_id = v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_push_subscription(text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_push_subscription(text, text, text, text, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.delete_push_subscription(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_push_subscription(text) TO authenticated;

REVOKE ALL ON FUNCTION public.update_notification_preferences(boolean, boolean, boolean, boolean, boolean, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_notification_preferences(boolean, boolean, boolean, boolean, boolean, text, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.touch_user_activity(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.touch_user_activity(text, text) TO authenticated;

-- 4. Hourly pg_cron schedule for send-scheduled-notifications
-- Replace <PROJECT_REF> and store secret in Supabase Vault before running:
--   CREATE EXTENSION IF NOT EXISTS pg_cron;
--   CREATE EXTENSION IF NOT EXISTS pg_net;
--   SELECT vault.create_secret('<YOUR_CRON_SECRET>', 'mathrush_cron_secret');
--
--   SELECT cron.schedule(
--     'mathrush-hourly-notifications',
--     '0 * * * *',
--     $$
--     SELECT net.http_post(
--       url := 'https://<PROJECT_REF>.supabase.co/functions/v1/send-scheduled-notifications',
--       headers := jsonb_build_object(
--         'Content-Type', 'application/json',
--         'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'mathrush_cron_secret' LIMIT 1)
--       ),
--       body := '{}'::jsonb
--     );
--     $$
--   );
--
-- Required Edge Function Secrets (`supabase secrets set`):
--   VAPID_PUBLIC_KEY=...
--   VAPID_PRIVATE_KEY=...
--   VAPID_SUBJECT=mailto:admin@mathrush.nekos.my.id
--   CRON_SECRET=<same random token stored in Vault>

NOTIFY pgrst, 'reload schema';
