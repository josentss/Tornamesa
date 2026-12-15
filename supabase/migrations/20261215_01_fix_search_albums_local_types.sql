-- Fix for 20261214_01_local_album_search.sql: the function declared its result
-- columns as text, but albums.spotify_id / title / artist / cover_url are
-- varchar(255) in this database, and RETURN QUERY requires an exact type match
-- ("structure of query does not match function result type"). Every column is
-- now cast to text, so the function works whatever the column types are.
--
-- Same signature, so CREATE OR REPLACE is enough. Nothing else changes.
-- Rollback: re-run the function definition from 20261214_01_local_album_search.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';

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
    'SELECT a.spotify_id::text, a.title::text, a.artist::text, a.cover_url::text, a.release_date::text '
    'FROM public.albums a WHERE true%s '
    'ORDER BY extensions.word_similarity(%L, %s) DESC, a.title '
    'LIMIT %s',
    v_where, v_all, v_expr,
    greatest(1, least(coalesce(p_limit, 80), 200))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.search_albums_local(text[], integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_albums_local(text[], integer) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
