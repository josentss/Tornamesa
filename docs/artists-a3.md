# A3 — Artist pages

Base: PR #36 and A2 organic indexing patch. Apply A2 first. No new tables, grants, required environment variables or dependencies. Do not re-run A1's migration. Server-only catalog read/write uses A1's existing `service_role` permissions; no user data in the artist API. This is not A4: no community metrics are invented or exposed.

## Quota and metadata

- Only explicit artist page visits / Show more fetch artist metadata or albums. Links disable prefetch, and enriching album/search/list responses only reads Supabase. Unlinked albums keep the legacy name.
- Known Spotify IDs only; unknown artists return 404 without proxying arbitrary Spotify requests. A5 will handle discovery.
- Profile TTL: 30 days from a valid complete artist response (a policy proposal, not a Spotify requirement); even a valid response with zero images is fresh. Photo uses the URL only, not a copied image. Discography uses an explicit market (US by default, optional server variable `SPOTIFY_CATALOG_MARKET`; shown in UI and included in the cache key), cached for one hour, page size 10, maximum 1,000 results per visit (offset <= 990); no hidden pagination. Reuse existing album upsert and credit indexing for returned pages, never request individual albums to fill the catalog.
- New remote requests require working shared Upstash coordination. A per-key 60s attempt gate suppresses duplicate requests; the feature also has a shared sliding budget of 2 calls / 30s, within the existing global `spotifyFetch` budget and cooldown. On missing Redis, cache failures, quota or errors, return paginated local albums. A remote-to-local switch resets the offset because the two result sets have different ordering.
- Spotify API sources: https://developer.spotify.com/documentation/web-api/reference/get-an-artist and https://developer.spotify.com/documentation/web-api/reference/get-an-artists-albums ; https://developer.spotify.com/documentation/web-api/concepts/rate-limits . Link back to Spotify for artists and albums, do not crop or overlay artwork. White Spotify logo from the official Spotify Poland press kit (https://spotify.prowly.com/presskits/logotypy-spotify); it is loaded directly from the press-kit image URL. Verify logo renders in Preview; if the asset moves, replace it with the official white logo locally. See https://developer.spotify.com/documentation/design . Do not extend this to downloadable images (A6) without separate terms review.

## QA in Preview

1. Confirm GitHub Actions `test` and Vercel build. Visit a known artist from search, album and list; check individual collaboration links, legacy names and album links, on mobile (390px) and desktop.
2. Open an indexed artist, verify image or placeholder and artist link, first 10 albums, Show more, and no duplicate IDs. Reopen within cache TTL: no new artist Spotify requests. Check Vercel logs / Spotify dashboard. Avoid bulk refreshing.
3. Read `/api/artists/<known-id>?source=local` directly: local page, no Spotify. Check the normal page during a naturally occurring cooldown; don't deliberately trigger 429. Unknown valid ID -> 404; invalid ID/offset -> 400. `source=local` pagination must remain local. With quota exhausted, existing search/diary should remain usable.
4. Check existing search, album listens/reviews, list privacy, Import Logs and both Wrapped. No data migration or historical reimport. Preview may share production data.
5. Read-only coverage in SQL Editor (coverage is progressive, not a completion target):

```sql
select (select count(*) from public.albums) as albums_total,
       (select count(distinct album_id) from public.album_artists) as albums_indexed,
       (select count(*) from public.artists) as artists_total,
       (select count(*) from public.artists where fetched_at is not null) as artists_enriched;
```

Rollback: revert A3's application commit; retain A1/A2 and the additive verified catalog. Do not delete artist rows or album credits.
