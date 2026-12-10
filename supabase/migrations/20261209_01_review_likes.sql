-- Tornamesa / Review "Helpful" marks / review manually before execution.
-- Adds public.review_likes. Reads and writes go through the API routes using
-- the service role, so RLS is enabled with NO policies: anon and authenticated
-- clients cannot touch the table directly (fail closed). Visibility of the
-- reviewed content is enforced in the API with canView / mutual follows.
-- Existing tables and data are NOT modified.
BEGIN;

CREATE TABLE IF NOT EXISTS public.review_likes (
  review_id bigint NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
  -- auth.users, not public.profiles: a second FK to profiles would make this a
  -- junction table for PostgREST and break every reviews+profiles embed (PGRST201).
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (review_id, user_id)
);

-- The primary key covers "marks on a review"; this covers "marks by a user".
CREATE INDEX IF NOT EXISTS review_likes_user_id_idx
  ON public.review_likes (user_id);

ALTER TABLE public.review_likes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.review_likes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.review_likes TO service_role;

COMMIT;

-- Read-only verification (run separately after applying):
-- SELECT c.relname, c.relrowsecurity,
--   has_table_privilege('anon', c.oid, 'SELECT') AS anon_select,
--   has_table_privilege('authenticated', c.oid, 'SELECT') AS user_select,
--   has_table_privilege('service_role', c.oid, 'SELECT') AS service_select
-- FROM pg_class AS c
-- WHERE c.oid = 'public.review_likes'::regclass;

-- Manual rollback (do not execute automatically):
-- BEGIN;
-- DROP TABLE IF EXISTS public.review_likes;
-- COMMIT;
