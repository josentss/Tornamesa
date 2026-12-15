-- Add album_type filtering and output to public.search_albums_local while
-- keeping varied ("all") search as the default and placing legacy rows with
-- album_type IS NULL at the end when filtering specifically for 'album'.
--
-- Rollback: re-run 20261215_01_fix_search_albums_local_types.sql after
--   DROP FUNCTION IF EXISTS public.search_albums_local(text[], integer, text);
BEGIN;
SET LOCAL lock_timeout = '5s';

DROP FUNCTION IF EXISTS public.search_albums_local(text[], integer);

CREATE OR REPLACE FUNCTION public.search_albums_local(
  p_tokens text[],
  p_limit integer DEFAULT 80,
  p_type text DEFAULT NULL
)
RETURNS TABLE (
  spotify_id text,
  title text,
  artist text,
  cover_url text,
  release_date text,
  album_type text
)
LANGUAGE plpgsql
STABLE
SET search_path = public, extensions
AS $$
DECLARE
  v_expr text := 'public.album_search_norm(coalesce(a.title, '''') || '' '' || coalesce(a.artist, ''''))';
  v_where text := '';
  v_order text := '';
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

  IF p_type = 'album' THEN
    v_where := v_where || ' AND (a.album_type = ''album'' OR a.album_type IS NULL)';
    v_order := '(a.album_type IS NULL) ASC, ';
  ELSIF p_type IN ('single', 'compilation') THEN
    v_where := v_where || format(' AND a.album_type = %L', p_type);
  END IF;

  RETURN QUERY EXECUTE format(
    'SELECT a.spotify_id::text, a.title::text, a.artist::text, a.cover_url::text, a.release_date::text, a.album_type::text '
    'FROM public.albums a WHERE true%s '
    'ORDER BY %sextensions.word_similarity(%L, %s) DESC, a.title '
    'LIMIT %s',
    v_where, v_order, v_all, v_expr,
    greatest(1, least(coalesce(p_limit, 80), 200))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.search_albums_local(text[], integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_albums_local(text[], integer, text) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
