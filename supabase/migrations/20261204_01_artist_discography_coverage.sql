-- R3. Additive: durable copy of the verified discography coverage that lived
-- only in Redis, and a guard so artist data cannot be blanked. No rows rewritten.
-- Verification, switch-off and rollback: docs/backups-r.md
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE public.artist_discography_coverage (
  artist_id varchar NOT NULL REFERENCES public.artists(spotify_id) ON DELETE CASCADE,
  release_group text NOT NULL CHECK (release_group IN ('album','single','all')),
  market text NOT NULL CHECK (market ~ '^[A-Z]{2}$'),
  -- First Spotify offset not yet confirmed as read and saved.
  next_offset smallint NOT NULL DEFAULT 0 CHECK (next_offset BETWEEN 0 AND 990),
  complete boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (artist_id, release_group, market)
);
ALTER TABLE public.artist_discography_coverage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.artist_discography_coverage FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.artist_discography_coverage TO service_role;

-- Forward-only, like the Redis script: advances only from at or before the
-- verified frontier. p_next NULL means Spotify confirmed the end.
-- Same lifetimes as Redis: complete 7 days, partial 30 days.
CREATE FUNCTION public.advance_artist_coverage(
  p_artist_id text, p_group text, p_market text, p_from integer, p_next integer)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  saved public.artist_discography_coverage%ROWTYPE;
  current_frontier integer;
  target integer := coalesce(p_next, 1000000);
BEGIN
  IF p_from IS NULL OR p_from NOT BETWEEN 0 AND 990 OR p_from % 10 <> 0 OR
     (p_next IS NOT NULL AND (p_next NOT BETWEEN 0 AND 990 OR p_next % 10 <> 0)) THEN
    RAISE EXCEPTION 'Invalid coverage offset';
  END IF;

  INSERT INTO public.artist_discography_coverage (artist_id, release_group, market)
  VALUES (p_artist_id, p_group, p_market) ON CONFLICT DO NOTHING;
  SELECT * INTO saved FROM public.artist_discography_coverage c
   WHERE c.artist_id = p_artist_id AND c.release_group = p_group AND c.market = p_market
     FOR UPDATE;

  current_frontier := CASE
    WHEN saved.updated_at <= now() - (CASE WHEN saved.complete THEN interval '7 days' ELSE interval '30 days' END) THEN 0
    WHEN saved.complete THEN 1000000
    ELSE saved.next_offset END;

  IF p_from <= current_frontier AND target > current_frontier THEN
    UPDATE public.artist_discography_coverage c
       SET next_offset = coalesce(p_next, p_from), complete = (p_next IS NULL), updated_at = now()
     WHERE c.artist_id = p_artist_id AND c.release_group = p_group AND c.market = p_market;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.advance_artist_coverage(text, text, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.advance_artist_coverage(text, text, text, integer, integer) TO service_role;

CREATE FUNCTION public.artists_keep_best()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF coalesce(btrim(NEW.name), '') = '' THEN
    NEW.name := OLD.name;
  END IF;
  IF coalesce(btrim(NEW.image_url), '') = '' THEN
    NEW.image_url := OLD.image_url;
  END IF;
  NEW.fetched_at := coalesce(NEW.fetched_at, OLD.fetched_at);
  RETURN NEW;
END;
$$;

CREATE TRIGGER artists_keep_best
  BEFORE UPDATE ON public.artists
  FOR EACH ROW EXECUTE FUNCTION public.artists_keep_best();

NOTIFY pgrst, 'reload schema';
COMMIT;
