-- A3.3. Additive, nullable release metadata. No rows are rewritten or backfilled;
-- values are captured later from Spotify responses the app already receives.
-- Preflight, verification and rollback: docs/artists-a3.md
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.albums
  ADD COLUMN album_type text CHECK (album_type IN ('album','single','compilation')),
  ADD COLUMN total_tracks integer CHECK (total_tracks > 0),
  ADD COLUMN release_date text CHECK (release_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  ADD COLUMN metadata_fetched_at timestamptz;

-- Let the API see the new columns immediately.
NOTIFY pgrst, 'reload schema';
COMMIT;
