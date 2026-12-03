-- R2. Additive: nullable upc column and a guard so that no write can degrade
-- stored album metadata. No existing rows are rewritten or backfilled.
-- Preflight, verification and rollback: docs/backups-r.md
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.albums ADD COLUMN upc text CHECK (upc ~ '^\d{8,14}$');

-- On update, an empty or less precise value keeps the stored one. A different
-- real value still replaces it, so corrections keep working.
CREATE FUNCTION public.albums_keep_best()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF coalesce(btrim(NEW.title), '') IN ('', 'Unknown') AND coalesce(btrim(OLD.title), '') <> '' THEN
    NEW.title := OLD.title;
  END IF;
  IF coalesce(btrim(NEW.artist), '') IN ('', 'Unknown') AND coalesce(btrim(OLD.artist), '') <> '' THEN
    NEW.artist := OLD.artist;
  END IF;
  IF coalesce(btrim(NEW.cover_url), '') = '' THEN
    NEW.cover_url := OLD.cover_url;
  END IF;
  IF coalesce(NEW.duration_ms, 0) <= 0 THEN
    NEW.duration_ms := OLD.duration_ms;
  END IF;
  -- '2022' never replaces '2022-10-21'.
  IF NEW.release_date IS NULL OR starts_with(OLD.release_date, NEW.release_date || '-') THEN
    NEW.release_date := OLD.release_date;
  END IF;
  NEW.album_type := coalesce(NEW.album_type, OLD.album_type);
  NEW.total_tracks := coalesce(NEW.total_tracks, OLD.total_tracks);
  NEW.upc := coalesce(NEW.upc, OLD.upc);
  RETURN NEW;
END;
$$;

CREATE TRIGGER albums_keep_best
  BEFORE UPDATE ON public.albums
  FOR EACH ROW EXECUTE FUNCTION public.albums_keep_best();

-- Let the API see the new column immediately.
NOTIFY pgrst, 'reload schema';
COMMIT;
