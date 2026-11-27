-- =====================================================================
-- MathRush: Room Duel 1 vs 1 Asinkron + Live Score (Supabase Realtime)
-- Jalankan di Supabase Dashboard -> SQL Editor -> New query
-- =====================================================================

-- 1. Tabel Room Duel 1 vs 1
CREATE TABLE IF NOT EXISTS public.duel_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  seed text NOT NULL,
  mode text NOT NULL,           -- 'time' | 'sprint'
  difficulty text NOT NULL,     -- 'easy' | 'medium' | 'hard' | 'insane'
  target_value int NOT NULL,    -- durasi detik (mode time) atau jumlah soal (mode sprint)

  creator_id text NOT NULL,
  creator_name text NOT NULL,
  creator_status text NOT NULL DEFAULT 'waiting', -- 'waiting' | 'playing' | 'finished'
  creator_score int,
  creator_correct int,
  creator_time_ms int,
  creator_finished_at timestamptz,

  opponent_id text,
  opponent_name text,
  opponent_status text NOT NULL DEFAULT 'waiting', -- 'waiting' | 'playing' | 'finished'
  opponent_score int,
  opponent_correct int,
  opponent_time_ms int,
  opponent_finished_at timestamptz,

  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_duel_rooms_creator_created
  ON public.duel_rooms (creator_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_duel_rooms_opponent_created
  ON public.duel_rooms (opponent_id, created_at DESC);

-- Wajib agar Supabase Realtime bisa memfilter UPDATE berdasarkan kolom `code`
ALTER TABLE public.duel_rooms REPLICA IDENTITY FULL;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.duel_rooms;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END;
$$;

-- 2. RLS: Siapa pun yang punya link/kode boleh membaca & membuat room, tapi update skor lewat RPC
ALTER TABLE public.duel_rooms ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read duel rooms" ON public.duel_rooms;
CREATE POLICY "Allow read duel rooms"
  ON public.duel_rooms FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow create duel rooms" ON public.duel_rooms;
CREATE POLICY "Allow create duel rooms"
  ON public.duel_rooms FOR INSERT WITH CHECK (true);

GRANT SELECT, INSERT ON public.duel_rooms TO anon, authenticated;

-- 3. RPC: Mulai / Gabung Room Duel (Otomatis tandai status 'playing')
CREATE OR REPLACE FUNCTION public.join_or_start_duel(
  p_code text,
  p_player_id text,
  p_player_name text
)
RETURNS public.duel_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_room public.duel_rooms;
BEGIN
  SELECT * INTO v_room FROM public.duel_rooms WHERE code = p_code FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Room duel tidak ditemukan';
  END IF;

  IF v_room.creator_id = p_player_id THEN
    IF v_room.creator_status = 'waiting' THEN
      UPDATE public.duel_rooms
      SET creator_status = 'playing', creator_name = p_player_name
      WHERE code = p_code
      RETURNING * INTO v_room;
    END IF;
  ELSIF v_room.opponent_id IS NULL OR v_room.opponent_id = p_player_id THEN
    UPDATE public.duel_rooms
    SET
      opponent_id = p_player_id,
      opponent_name = p_player_name,
      opponent_status = CASE WHEN opponent_status = 'finished' THEN 'finished' ELSE 'playing' END
    WHERE code = p_code
    RETURNING * INTO v_room;
  ELSE
    RAISE EXCEPTION 'Room duel ini sudah penuh (1 vs 1)';
  END IF;

  RETURN v_room;
END;
$$;

-- 4. RPC: Simpan Skor Duel (Sekali submit, tidak bisa diubah lagi)
CREATE OR REPLACE FUNCTION public.submit_duel_result(
  p_code text,
  p_player_id text,
  p_score int,
  p_correct int,
  p_time_ms int
)
RETURNS public.duel_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_room public.duel_rooms;
BEGIN
  IF p_score < 0 OR p_correct < 0 OR p_time_ms < 0 THEN
    RAISE EXCEPTION 'Data skor tidak valid';
  END IF;

  SELECT * INTO v_room FROM public.duel_rooms WHERE code = p_code FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Room duel tidak ditemukan';
  END IF;

  IF v_room.creator_id = p_player_id AND v_room.creator_status <> 'finished' THEN
    UPDATE public.duel_rooms
    SET
      creator_score = p_score,
      creator_correct = p_correct,
      creator_time_ms = p_time_ms,
      creator_status = 'finished',
      creator_finished_at = now()
    WHERE code = p_code
    RETURNING * INTO v_room;

  ELSIF v_room.opponent_id = p_player_id AND v_room.opponent_status <> 'finished' THEN
    UPDATE public.duel_rooms
    SET
      opponent_score = p_score,
      opponent_correct = p_correct,
      opponent_time_ms = p_time_ms,
      opponent_status = 'finished',
      opponent_finished_at = now()
    WHERE code = p_code
    RETURNING * INTO v_room;
  END IF;

  RETURN v_room;
END;
$$;

GRANT EXECUTE ON FUNCTION public.join_or_start_duel(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_duel_result(text, text, int, int, int) TO anon, authenticated;
