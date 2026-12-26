-- Tornamesa / Review votes (up and down) / review manually before execution.
-- Additive and backward compatible. Existing rows get value = 1 (an up vote),
-- so the code already in production keeps working until the new API ships.
-- Run this BEFORE deploying the code that calls review_vote_summary.
-- No new foreign keys on purpose. A second path between reviews and profiles
-- makes PostgREST see a many-to-many relation and breaks the reviews plus
-- profiles embeds with PGRST201.
-- Verify afterwards with:
--   SELECT * FROM public.review_vote_summary(ARRAY[0]::bigint[], NULL::uuid)
--   It must return zero rows and no error.
-- Manual rollback, only if needed:
--   DROP FUNCTION IF EXISTS public.review_vote_summary(bigint[], uuid)
--   ALTER TABLE public.review_likes DROP COLUMN IF EXISTS value

ALTER TABLE public.review_likes
  ADD COLUMN IF NOT EXISTS value smallint NOT NULL DEFAULT 1
  CONSTRAINT review_likes_value_check CHECK (value IN (-1, 1));

CREATE OR REPLACE FUNCTION public.review_vote_summary(
  p_review_ids bigint[],
  p_viewer uuid DEFAULT NULL
)
RETURNS TABLE (review_id bigint, score integer, my_vote smallint)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    v.review_id,
    COALESCE(SUM(v.value), 0)::integer,
    COALESCE(MAX(v.value) FILTER (WHERE v.user_id = p_viewer), 0)::smallint
  FROM public.review_likes AS v
  WHERE v.review_id = ANY (p_review_ids)
  GROUP BY v.review_id
$$;

REVOKE ALL ON FUNCTION public.review_vote_summary(bigint[], uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.review_vote_summary(bigint[], uuid)
  TO service_role;
