-- Local catalog search: every word of the query must appear in "title artist",
-- ignoring case, accents and punctuation, so "radiohead ok computer" and
-- "beyonce lemonade" find saved albums without asking Spotify.
--
-- Additive: two helper functions, one RPC and one index. No table is rewritten
-- and no column is added.
--
-- Preflight:
--   1. pg_trgm must live in the `extensions` schema (Supabase default). Check:
--        select extname, extnamespace::regnamespace from pg_extension
--        where extname = 'pg_trgm';
--      If it lives elsewhere, change the `extensions.` prefixes below.
--   2. lower() must handle non-ASCII letters (needs a UTF-8 locale other than
--      plain "C"). Check: select lower('КИНО ÉÑ') ;  -- expect: кино éñ
--
-- Rollback:
--   drop function if exists public.search_albums_local(text[], integer);
--   drop index if exists public.albums_search_norm_trgm_idx;
--   drop function if exists public.album_search_norm(text);
-- (pg_trgm is left installed.)
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

-- Mirrors normalizeText() in src/lib/searchText.mjs, step by step: lower case,
-- accents stripped (NFD, then combining marks removed), letters that do not
-- decompose folded by hand (ø->o, ß->ss, ...), apostrophes dropped ("Don't" ->
-- "dont"), "&" read as "and", other ASCII punctuation turned into spaces and
-- whitespace collapsed. Built only from IMMUTABLE built-ins, so it can back an index.
CREATE OR REPLACE FUNCTION public.album_search_norm(txt text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT btrim(regexp_replace(
    regexp_replace(
      replace(replace(replace(replace(replace(replace(replace(
        translate(
          normalize(
            regexp_replace(normalize(lower(coalesce(txt, '')), NFD), '[\u0300-\u036f]', '', 'g'),
            NFC),
          'øłđðıħŧ', 'olddiht'),
        'ß', 'ss'), 'æ', 'ae'), 'œ', 'oe'), 'þ', 'th'),
        '''', ''), U&'\2019', ''), '&', ' and '),
      '[!-/:-@\[-`{-~]', ' ', 'g'),
    '\s+', ' ', 'g'))
$$;

CREATE INDEX IF NOT EXISTS albums_search_norm_trgm_idx
  ON public.albums
  USING gin (public.album_search_norm(coalesce(title, '') || ' ' || coalesce(artist, '')) extensions.gin_trgm_ops);

-- Returns candidates in relevance order; the app applies its own scoring on top.
-- The WHERE clause is built per token (never as an array operator) so the
-- trigram index can be used. Tokens are normalised again here and quoted with
-- %L, so the function is safe even if called with raw text.
CREATE OR REPLACE FUNCTION public.search_albums_local(p_tokens text[], p_limit integer DEFAULT 80)
RETURNS TABLE (
  spotify_id text,
  title text,
  artist text,
  cover_url text,
  release_date text
)
LANGUAGE plpgsql
STABLE
SET search_path = public, extensions
AS $$
DECLARE
  v_expr text := 'public.album_search_norm(coalesce(a.title, '''') || '' '' || coalesce(a.artist, ''''))';
  v_where text := '';
  v_tok text;
  v_raw text;
  v_n integer := 0;
  v_all text := '';
BEGIN
  FOREACH v_raw IN ARRAY coalesce(p_tokens, ARRAY[]::text[]) LOOP
    v_tok := public.album_search_norm(v_raw);
    -- A lone ASCII letter or digit matches almost everything; a lone CJK
    -- character is meaningful, so only ASCII singles are skipped.
    CONTINUE WHEN v_tok = '' OR v_tok ~ '^[a-z0-9]$';
    v_n := v_n + 1;
    EXIT WHEN v_n > 6;
    v_where := v_where || format(' AND %s LIKE %L', v_expr, '%' || v_tok || '%');
    v_all := v_all || CASE WHEN v_all = '' THEN '' ELSE ' ' END || v_tok;
  END LOOP;

  IF v_n = 0 THEN
    RETURN;
  END IF;

  RETURN QUERY EXECUTE format(
    'SELECT a.spotify_id, a.title, a.artist, a.cover_url, a.release_date '
    'FROM public.albums a WHERE true%s '
    'ORDER BY extensions.word_similarity(%L, %s) DESC, a.title '
    'LIMIT %s',
    v_where, v_all, v_expr,
    greatest(1, least(coalesce(p_limit, 80), 200))
  );
END;
$$;

-- Server-side only (service role), like the other catalog RPCs.
REVOKE ALL ON FUNCTION public.search_albums_local(text[], integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_albums_local(text[], integer) TO service_role;

-- Let the API see the new function immediately.
NOTIFY pgrst, 'reload schema';
COMMIT;
