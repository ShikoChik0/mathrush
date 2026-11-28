-- MathRush v2.5.0 — Global Daily Challenge Table, Strict RLS, Indexes & Verified RPCs
-- Execute via `supabase db push` or Supabase SQL Editor (includes ON DELETE CASCADE).

CREATE TABLE IF NOT EXISTS public.daily_challenge_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  challenge_date date NOT NULL,
  score integer NOT NULL CHECK (score >= 0 AND score <= 250000),
  correct_count integer NOT NULL CHECK (correct_count >= 0 AND correct_count <= 15),
  total_questions integer NOT NULL DEFAULT 15 CHECK (total_questions = 15),
  elapsed_ms integer NOT NULL CHECK (elapsed_ms >= 500 AND elapsed_ms <= 3600000),
  pattern text NOT NULL CHECK (pattern ~ '^[GYR]{15}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, challenge_date)
);

-- Ensure cascade FK if initial table was created via MCP without ON DELETE CASCADE
ALTER TABLE public.daily_challenge_attempts
  DROP CONSTRAINT IF EXISTS daily_challenge_attempts_user_id_fkey,
  ADD CONSTRAINT daily_challenge_attempts_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_daily_challenge_date_score
  ON public.daily_challenge_attempts (challenge_date, score DESC, elapsed_ms ASC);

CREATE INDEX IF NOT EXISTS idx_daily_challenge_user_date
  ON public.daily_challenge_attempts (user_id, challenge_date DESC);

ALTER TABLE public.daily_challenge_attempts ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'daily_challenge_attempts'
      AND policyname = 'User bisa lihat daily challenge sendiri'
  ) THEN
    CREATE POLICY "User bisa lihat daily challenge sendiri"
      ON public.daily_challenge_attempts
      FOR SELECT
      TO authenticated
      USING ((select auth.uid()) = user_id);
  END IF;
END
$$;

-- Helper: compute consecutive daily streak for user up to WIB today/yesterday
CREATE OR REPLACE FUNCTION public.compute_daily_challenge_streak(p_uid uuid, p_wib_today date)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_anchor date;
  v_cursor date;
  v_streak integer := 0;
  v_exists boolean;
BEGIN
  SELECT MAX(challenge_date) INTO v_anchor
  FROM public.daily_challenge_attempts
  WHERE user_id = p_uid
    AND challenge_date <= p_wib_today;

  IF v_anchor IS NULL OR v_anchor < (p_wib_today - 1) THEN
    RETURN 0;
  END IF;

  v_cursor := v_anchor;
  LOOP
    SELECT EXISTS (
      SELECT 1 FROM public.daily_challenge_attempts
      WHERE user_id = p_uid AND challenge_date = v_cursor
    ) INTO v_exists;

    EXIT WHEN NOT v_exists OR v_streak >= 3650;
    v_streak := v_streak + 1;
    v_cursor := v_cursor - 1;
  END LOOP;

  RETURN v_streak;
END;
$$;

REVOKE ALL ON FUNCTION public.compute_daily_challenge_streak(uuid, date) FROM PUBLIC, anon, authenticated;

-- Submit daily challenge (max 1 attempt per user per WIB date, awards Quest XP once)
CREATE OR REPLACE FUNCTION public.submit_daily_challenge(
  p_challenge_date date,
  p_score integer,
  p_correct_count integer,
  p_elapsed_ms integer,
  p_pattern text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_wib_today date := (NOW() AT TIME ZONE 'Asia/Jakarta')::date;
  v_inserted_id uuid;
  v_bonus_xp integer := 0;
  v_row public.daily_challenge_attempts%ROWTYPE;
  v_total_players integer := 0;
  v_rank integer := 1;
  v_percentile integer := 100;
  v_streak integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Harus login untuk mengirim Tantangan Harian.';
  END IF;

  IF p_challenge_date IS NULL OR p_challenge_date > v_wib_today OR p_challenge_date < (v_wib_today - 30) THEN
    RAISE EXCEPTION 'Tanggal Tantangan Harian tidak valid.';
  END IF;

  IF p_correct_count IS NULL OR p_correct_count < 0 OR p_correct_count > 15 THEN
    RAISE EXCEPTION 'Jumlah jawaban benar harus antara 0 dan 15.';
  END IF;

  IF p_score IS NULL OR p_score < 0 OR p_score > 250000 THEN
    RAISE EXCEPTION 'Skor Tantangan Harian di luar batas wajar.';
  END IF;

  IF p_elapsed_ms IS NULL OR p_elapsed_ms < GREATEST(500, p_correct_count * 120) OR p_elapsed_ms > 3600000 THEN
    RAISE EXCEPTION 'Durasi penyelesaian tidak wajar.';
  END IF;

  IF p_pattern IS NULL OR p_pattern !~ '^[GYR]{15}$' THEN
    RAISE EXCEPTION 'Pattern hasil harus 15 karakter G/Y/R.';
  END IF;

  IF length(replace(p_pattern, 'R', '')) <> p_correct_count THEN
    RAISE EXCEPTION 'Pattern tidak sesuai dengan jumlah jawaban benar.';
  END IF;

  INSERT INTO public.user_profiles (user_id)
  VALUES (v_uid)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.daily_challenge_attempts (
    user_id,
    challenge_date,
    score,
    correct_count,
    total_questions,
    elapsed_ms,
    pattern
  )
  VALUES (
    v_uid,
    p_challenge_date,
    p_score,
    p_correct_count,
    15,
    p_elapsed_ms,
    p_pattern
  )
  ON CONFLICT (user_id, challenge_date) DO NOTHING
  RETURNING id INTO v_inserted_id;

  IF v_inserted_id IS NOT NULL THEN
    v_bonus_xp := 50 + (p_correct_count * 15);
    UPDATE public.user_profiles
    SET
      quest_xp = quest_xp + v_bonus_xp,
      user_level = FLOOR(SQRT((quest_xp + v_bonus_xp) / 120.0)) + 1,
      updated_at = NOW()
    WHERE user_id = v_uid;
  END IF;

  SELECT * INTO v_row
  FROM public.daily_challenge_attempts
  WHERE user_id = v_uid AND challenge_date = p_challenge_date;

  SELECT COUNT(*)::integer INTO v_total_players
  FROM public.daily_challenge_attempts
  WHERE challenge_date = p_challenge_date;

  SELECT (COUNT(*) + 1)::integer INTO v_rank
  FROM public.daily_challenge_attempts d
  WHERE d.challenge_date = p_challenge_date
    AND (
      d.score > v_row.score
      OR (d.score = v_row.score AND d.elapsed_ms < v_row.elapsed_ms)
    );

  IF v_total_players <= 1 THEN
    v_percentile := 100;
  ELSE
    v_percentile := GREATEST(1, LEAST(100, ROUND(((v_total_players - v_rank)::numeric / (v_total_players - 1)) * 100)::integer));
  END IF;

  v_streak := public.compute_daily_challenge_streak(v_uid, v_wib_today);

  RETURN jsonb_build_object(
    'inserted', v_inserted_id IS NOT NULL,
    'challenge_date', v_row.challenge_date,
    'score', v_row.score,
    'correct_count', v_row.correct_count,
    'total_questions', v_row.total_questions,
    'elapsed_ms', v_row.elapsed_ms,
    'pattern', v_row.pattern,
    'bonus_xp', v_bonus_xp,
    'rank', v_rank,
    'total_players', v_total_players,
    'percentile', v_percentile,
    'streak', v_streak
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_daily_challenge(date, integer, integer, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_daily_challenge(date, integer, integer, integer, text) TO authenticated;

-- Fetch user attempt summary + daily rank/percentile + active streak
CREATE OR REPLACE FUNCTION public.get_daily_challenge_summary(p_challenge_date date DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_wib_today date := (NOW() AT TIME ZONE 'Asia/Jakarta')::date;
  v_date date := COALESCE(p_challenge_date, v_wib_today);
  v_row public.daily_challenge_attempts%ROWTYPE;
  v_found boolean := false;
  v_total_players integer := 0;
  v_rank integer := NULL;
  v_percentile integer := NULL;
  v_streak integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('played', false);
  END IF;

  SELECT COUNT(*)::integer INTO v_total_players
  FROM public.daily_challenge_attempts
  WHERE challenge_date = v_date;

  SELECT * INTO v_row
  FROM public.daily_challenge_attempts
  WHERE user_id = v_uid AND challenge_date = v_date;
  v_found := FOUND;

  IF v_found THEN
    SELECT (COUNT(*) + 1)::integer INTO v_rank
    FROM public.daily_challenge_attempts d
    WHERE d.challenge_date = v_date
      AND (
        d.score > v_row.score
        OR (d.score = v_row.score AND d.elapsed_ms < v_row.elapsed_ms)
      );

    IF v_total_players <= 1 THEN
      v_percentile := 100;
    ELSE
      v_percentile := GREATEST(1, LEAST(100, ROUND(((v_total_players - v_rank)::numeric / (v_total_players - 1)) * 100)::integer));
    END IF;
  END IF;

  v_streak := public.compute_daily_challenge_streak(v_uid, v_wib_today);

  IF NOT v_found THEN
    RETURN jsonb_build_object(
      'played', false,
      'challenge_date', v_date,
      'total_players', v_total_players,
      'streak', v_streak
    );
  END IF;

  RETURN jsonb_build_object(
    'played', true,
    'challenge_date', v_row.challenge_date,
    'score', v_row.score,
    'correct_count', v_row.correct_count,
    'total_questions', v_row.total_questions,
    'elapsed_ms', v_row.elapsed_ms,
    'pattern', v_row.pattern,
    'rank', v_rank,
    'total_players', v_total_players,
    'percentile', v_percentile,
    'streak', v_streak
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_daily_challenge_summary(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_daily_challenge_summary(date) TO authenticated;

NOTIFY pgrst, 'reload schema';
