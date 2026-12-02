-- A3.12. Additive tracklist backup. Server-only, no existing rows rewritten.
-- Rows are written only from complete tracklists the app already fetches when a
-- person opens an album, and refreshed from Spotify after TRACKLIST_FRESH_DAYS.
-- Preflight, verification, switch-off and purge: docs/artists-a3.md (A3.12)
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.albums ADD COLUMN tracks_fetched_at timestamptz;

CREATE TABLE public.album_tracks (
  album_id varchar NOT NULL REFERENCES public.albums(spotify_id) ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 500),
  disc_number smallint NOT NULL DEFAULT 1 CHECK (disc_number BETWEEN 1 AND 99),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 500),
  duration_ms integer NOT NULL CHECK (duration_ms BETWEEN 0 AND 86400000),
  PRIMARY KEY (album_id, position)
);
ALTER TABLE public.album_tracks ENABLE ROW LEVEL SECURITY;
-- Server-only, like artists and album_artists: read through the album API.
REVOKE ALL ON TABLE public.album_tracks FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.album_tracks TO service_role;

-- Replaces one album's whole tracklist atomically and stamps its refresh time.
CREATE FUNCTION public.replace_album_tracklist(p_album_id text, p_tracks jsonb)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  entry jsonb;
BEGIN
  IF coalesce(p_album_id, '') !~ '^[A-Za-z0-9]{22}$' THEN
    RAISE EXCEPTION 'Invalid album id';
  END IF;
  IF jsonb_typeof(p_tracks) IS DISTINCT FROM 'array' OR
     jsonb_array_length(p_tracks) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'Invalid tracklist';
  END IF;
  FOR entry IN SELECT value FROM jsonb_array_elements(p_tracks) LOOP
    IF jsonb_typeof(entry) IS DISTINCT FROM 'object' OR
       jsonb_typeof(entry->'name') IS DISTINCT FROM 'string' OR
       length(btrim(entry->>'name')) NOT BETWEEN 1 AND 500 OR
       jsonb_typeof(entry->'duration_ms') IS DISTINCT FROM 'number' OR
       (entry->>'duration_ms') !~ '^\d{1,8}$' OR
       (entry->>'duration_ms')::bigint > 86400000 OR
       (entry ? 'disc' AND (jsonb_typeof(entry->'disc') IS DISTINCT FROM 'number' OR
                            (entry->>'disc') !~ '^\d{1,2}$' OR
                            (entry->>'disc')::int NOT BETWEEN 1 AND 99)) THEN
      RAISE EXCEPTION 'Invalid track';
    END IF;
  END LOOP;

  PERFORM a.spotify_id FROM public.albums a WHERE a.spotify_id = p_album_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Album missing from catalog';
  END IF;

  DELETE FROM public.album_tracks t WHERE t.album_id = p_album_id;
  INSERT INTO public.album_tracks (album_id, position, disc_number, name, duration_ms)
  SELECT p_album_id, ord::smallint, coalesce((x->>'disc')::smallint, 1),
         btrim(x->>'name'), (x->>'duration_ms')::integer
    FROM jsonb_array_elements(p_tracks) WITH ORDINALITY AS e(x, ord);
  UPDATE public.albums SET tracks_fetched_at = now() WHERE spotify_id = p_album_id;
END;
$$;
REVOKE ALL ON FUNCTION public.replace_album_tracklist(text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_album_tracklist(text, jsonb) TO service_role;

-- Let the API see the new column and function immediately.
NOTIFY pgrst, 'reload schema';
COMMIT;
