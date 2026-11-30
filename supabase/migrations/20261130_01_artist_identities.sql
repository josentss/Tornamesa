-- A1. Additive catalog identity; apply before deploying the application patch.
-- No changes to existing album metadata, listens, reviews or top functions.
BEGIN;

-- Abort rather than rename or invalidate any existing profile.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE lower(username) IN
    ('artist','diary','search','discover','compare','list','auth','onboarding','privacy','terms')) THEN
    RAISE EXCEPTION 'A1: a proposed reserved username already exists; resolve manually before proceeding';
  END IF;
END $$;

ALTER TABLE public.profiles ADD CONSTRAINT profiles_artist_phase_reserved_username_check
  CHECK (lower(username) NOT IN
    ('artist','diary','search','discover','compare','list','auth','onboarding','privacy','terms'));

CREATE TABLE public.artists (
  spotify_id varchar PRIMARY KEY CHECK (spotify_id ~ '^[A-Za-z0-9]{22}$'),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 500),
  image_url text,
  -- Only A3's full artist lookup may set fetched_at. Album credits have no photo.
  fetched_at timestamptz
);
CREATE TABLE public.album_artists (
  album_id varchar NOT NULL REFERENCES public.albums(spotify_id) ON DELETE CASCADE,
  artist_id varchar NOT NULL REFERENCES public.artists(spotify_id) ON DELETE RESTRICT,
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 100),
  PRIMARY KEY (album_id, artist_id),
  UNIQUE (album_id, position)
);
CREATE INDEX album_artists_artist_id_idx ON public.album_artists (artist_id, album_id);
ALTER TABLE public.artists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.album_artists ENABLE ROW LEVEL SECURITY;
-- Catalog access is server-only in A1; A3 will expose a scoped read API.
REVOKE ALL ON TABLE public.artists, public.album_artists FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.artists, public.album_artists TO service_role;

CREATE FUNCTION public.persist_album_artist_credits(p_albums jsonb)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  entry jsonb;
  credit jsonb;
  locked_count integer;
BEGIN
  IF jsonb_typeof(p_albums) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid album credit batch';
  END IF;
  IF jsonb_array_length(p_albums) NOT BETWEEN 1 AND 10 THEN
    RAISE EXCEPTION 'Invalid album credit batch size';
  END IF;
  FOR entry IN SELECT value FROM jsonb_array_elements(p_albums) LOOP
    IF jsonb_typeof(entry) IS DISTINCT FROM 'object' OR
       coalesce(entry->>'album_id','') !~ '^[A-Za-z0-9]{22}$' OR
       jsonb_typeof(entry->'artists') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Invalid album credit entry';
    END IF;
    IF jsonb_array_length(entry->'artists') NOT BETWEEN 1 AND 100 THEN
      RAISE EXCEPTION 'Invalid artist credit count';
    END IF;
    FOR credit IN SELECT value FROM jsonb_array_elements(entry->'artists') LOOP
      IF jsonb_typeof(credit) IS DISTINCT FROM 'object' OR
         coalesce(credit->>'id','') !~ '^[A-Za-z0-9]{22}$' OR
         jsonb_typeof(credit->'name') IS DISTINCT FROM 'string' OR
         length(btrim(credit->>'name')) NOT BETWEEN 1 AND 500 THEN
        RAISE EXCEPTION 'Invalid artist credit';
      END IF;
    END LOOP;
    IF (SELECT count(DISTINCT c->>'id') FROM jsonb_array_elements(entry->'artists') AS x(c))
       <> jsonb_array_length(entry->'artists') THEN
      RAISE EXCEPTION 'Duplicate artist credit';
    END IF;
  END LOOP;
  IF (SELECT count(DISTINCT a->>'album_id') FROM jsonb_array_elements(p_albums) AS x(a))
     <> jsonb_array_length(p_albums) THEN
    RAISE EXCEPTION 'Duplicate album credit entry';
  END IF;

  -- Lock in stable order; concurrent credit refreshes cannot interleave.
  PERFORM a.spotify_id FROM public.albums a
    WHERE a.spotify_id IN (SELECT x->>'album_id' FROM jsonb_array_elements(p_albums) AS t(x))
    ORDER BY a.spotify_id FOR UPDATE;
  GET DIAGNOSTICS locked_count = ROW_COUNT;
  IF locked_count <> jsonb_array_length(p_albums) THEN
    RAISE EXCEPTION 'Album missing from catalog';
  END IF;

  INSERT INTO public.artists (spotify_id, name)
  SELECT DISTINCT ON (c->>'id') c->>'id', btrim(c->>'name')
    FROM jsonb_array_elements(p_albums) AS x(a)
    CROSS JOIN LATERAL jsonb_array_elements(a->'artists') AS y(c)
    ORDER BY c->>'id', a->>'album_id'
  ON CONFLICT (spotify_id) DO NOTHING;
  -- Preserve artist photos, fetched_at, and names enriched by future A3.
  -- Only replace credits for the explicitly supplied valid albums.
  DELETE FROM public.album_artists aa
    WHERE aa.album_id IN (SELECT x->>'album_id' FROM jsonb_array_elements(p_albums) AS t(x));
  INSERT INTO public.album_artists (album_id, artist_id, position)
  SELECT a->>'album_id', c->>'id', ord::smallint
    FROM jsonb_array_elements(p_albums) AS x(a)
    CROSS JOIN LATERAL jsonb_array_elements(a->'artists') WITH ORDINALITY AS y(c, ord);
END;
$$;
REVOKE ALL ON FUNCTION public.persist_album_artist_credits(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.persist_album_artist_credits(jsonb) TO service_role;
COMMIT;
