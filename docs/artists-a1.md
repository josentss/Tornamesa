# A1 — Artist identities and album credits

Base: main `d9d08115167c5bb3c393d66a5503d528240ad95c` (PR #35). No new Spotify requests, changes to palette, UI layout, listens/reviews, top calculations or dependencies. `albums.artist` remains the legacy primary name; album-level credit order comes from raw Spotify responses. Only full artist lookups in A3 may set `fetched_at` and `image_url`. A2 uses organic indexing only: previously saved albums acquire credits when a normal user operation already receives a Spotify album response. Cached/local-only responses do not trigger a remote refresh merely to fill missing credits. Credit indexing errors are logged and nonfatal; inspect Vercel logs and coverage before closing A1.

## Deploy order

1. Back up production Supabase. Run the preflight query below in the Tornamesa SQL Editor. Verify `albums.spotify_id` is unique and varchar/text, `profiles.username` exists, and no proposed reserved username is occupied. If any conflicts, stop; never rename users automatically.
2. Apply `supabase/migrations/20261130_01_artist_identities.sql` in SQL Editor. It is transactional, intentionally not a silently repeatable schema migration. Do not execute twice.
3. Apply the Git patch locally and open a PR. Test Preview; it can write to the real DB. No new environment variables.

```sql
select table_name, column_name, data_type from information_schema.columns
where table_schema='public' and ((table_name='albums' and column_name='spotify_id') or (table_name='profiles' and column_name='username'));
select username from public.profiles where lower(username) in
('artist','diary','search','discover','compare','list','auth','onboarding','privacy','terms');
select conname, pg_get_constraintdef(oid) from pg_constraint
where conrelid='public.albums'::regclass and contype in ('p','u');
```

## QA

- GitHub Actions `test` and Vercel build pass. `node --test tests/artistCredits.test.mjs` tests normalization, collaboration order, homonyms, bounded batches, failure fallback, migration and call sites.
- Search an album not yet cached (prefer a collaboration), or open a detail that really fetches Spotify. Repeat to verify no duplicate relations. Search/diary/import/album response and Wrapped look as before. Existing cached albums may remain unindexed until a normal Spotify refresh; this is intentional under A2.
- Verify in SQL Editor (read only):

```sql
select a.spotify_id, a.title, a.artist as legacy_artist,
       array_agg(ar.name order by aa.position) as artists,
       array_agg(ar.spotify_id order by aa.position) as artist_ids
from public.album_artists aa join public.albums a on a.spotify_id=aa.album_id
join public.artists ar on ar.spotify_id=aa.artist_id
group by a.spotify_id,a.title,a.artist order by a.title limit 30;
select count(*) as total_albums, count(*) filter (where exists (
  select 1 from public.album_artists aa where aa.album_id=a.spotify_id
)) as indexed_albums from public.albums a;
select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in ('artists','album_artists');
select has_table_privilege('anon','public.artists','SELECT') as anon_read,
       has_table_privilege('authenticated','public.album_artists','INSERT') as client_write,
       has_function_privilege('authenticated','public.persist_album_artist_credits(jsonb)','EXECUTE') as client_rpc;
```
Expected RLS true on both tables; three privilege checks false. Registration and profile edit reject newly reserved usernames. Verify existing normal account login and a real listen; don't reimport historical files.

## A2 — Organic indexing (owner decision, 30-11-2026)

- A1 deployed in PR #36. Owner reported successful migration and CI, blocked client privileges, and 11 indexed albums / 7 artists after normal searches (3,934 albums at that observation).
- No bulk backfill, cron, worker, manual indexing endpoint, additional Spotify calls, or higher quota. Continue to use the existing raw responses from search, album detail and direct listen; keep the shared `spotifyFetch` budget, cooldown and local fallback.
- Local hits, cache hits and offline import do not make requests just to resolve artist credits. Some historical albums (including unavailable releases) may remain without an artist ID indefinitely. Do not fabricate IDs or join by name.
- A3 may show the legacy artist name without a link when no verified relationship exists. Artist pages use verified IDs only. Missing credits do not prevent listening, rating, reviewing or opening a top. A3 remote metadata requests require their own bounded cache-first design, not a catalog sweep.
- Completion is functional, not 100% catalog coverage. Keep monitoring coverage with the read-only A1 query; do not force refreshes to increase the number. Verify repeat searches, a collaboration and local fallback, and ensure no new 429s attributable to indexing.
- List creation and recovery reuse already-fetched album credits; no schema, quota or UI changes.

## Rollback

Revert the application first; retain the additive catalog if possible. Only if explicitly reverting A1 before A2–A7, back up new tables and then run the following transactional rollback manually. No CASCADE, so dependent later features block removal instead of being silently removed.

```sql
begin;
drop function public.persist_album_artist_credits(jsonb);
drop table public.album_artists;
drop table public.artists;
alter table public.profiles drop constraint profiles_artist_phase_reserved_username_check;
commit;
```
