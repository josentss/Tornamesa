# A3 — Artist pages

Base: PR #36 and A2 organic indexing patch. Apply A2 first. No new tables, grants, required environment variables or dependencies. Do not re-run A1's migration. Server-only catalog read/write uses A1's existing `service_role` permissions; no user data in the artist API. This is not A4: no community metrics are invented or exposed.

## Quota and metadata

- Only explicit artist page visits / Show more fetch artist metadata or albums. Links disable prefetch, and enriching album/search/list responses only reads Supabase. Unlinked albums keep the legacy name.
- Known Spotify IDs only; unknown artists return 404 without proxying arbitrary Spotify requests. A5 will handle discovery.
- Profile TTL: 30 days from a valid complete artist response (a policy proposal, not a Spotify requirement); even a valid response with zero images is fresh. Photo uses the URL only, not a copied image. Discography uses an explicit market (US by default, optional server variable `SPOTIFY_CATALOG_MARKET`; included in the cache key), cached for one hour, page size 10, maximum 1,000 results per visit (offset <= 990); no hidden pagination. Reuse existing album upsert and credit indexing for returned pages, never request individual albums to fill the catalog.
- New remote requests require working shared Upstash coordination. A per-key 60s attempt gate suppresses duplicate requests; the feature also has a shared sliding budget of 2 calls / 30s, within the existing global `spotifyFetch` budget and cooldown. On missing Redis, cache failures, quota or errors on the first page, return paginated local albums. A failed remote continuation preserves the current remote cursor and visible albums; never replace them with an unrelated local page. The explicit retry observes a 60s per-key attempt delay and any longer shared cooldown.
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

## A3.1 — Discography polish (after PR #38)

- User verified A2 and A3 search, collaboration links, navigation, lists, cache, mobile/desktop, diary/reviews, both Tops and Import Logs. Show more needed a correction: it used to replace the list with a local first page when the shared allowance was exhausted.
- New Albums and Singles & EPs tabs request only the selected Spotify group; a fresh profile and a selected uncached page use one catalog call, not a prefetch of all tabs. Both use separate one-hour cache keys; existing profile freshness, 2/30s artist allowance, global gate and Retry-After remain intact.
- Singles & EPs show only verified `album_type=single` and `total_tracks >= 2`. Spotify classifies EPs as singles or albums; no guessed EP labels or individual detail lookups. Filtered pages can be empty while still offering Show more. No catalog rows are deleted.
- Sort fetched releases newest first, display year/type/track count when supplied, dedupe by Spotify ID, keep distinct editions, use rows of five with horizontal scrolling on mobile and five-column desktop rows. On initial local fallback, saved releases are unclassified; do not present unknown local track counts as verified multi-track singles.
- Artist header uses the Tornamesa palette gradient and circular surround without cropping or transforming the Spotify photo, preserving links and attribution. No new banner API or remote image processing.
- Popular releases will be ranked using verified aggregate Tornamesa listening statistics in A4; Spotify Development Mode no longer exposes album popularity. Do not invent a popularity ranking or repurpose unreviewed public RPCs.
- QA: switch both tabs and return to cached results; verify dates/track counts and exclusion of one-track singles; open a known artist and scroll each five-item row at 390px; load more and confirm all existing IDs remain; test an organically occurring cooldown without deliberately overloading Spotify. Verify retry after the displayed interval and local fallback without misclassification.
- No new migration, dependency, environment variable or change to the existing app-wide quota. The old mixed-discography cache is not reused because it lacks the required release metadata.


## A3.2 — Independent release shelves and quota-aware continuation

- User verified A3.1 and requested a full circular artist avatar (display-only clipping, not modification of the stored image), muted artist link, no repeated Spotify link on each release card, and two separate shelves. Album cards navigate to the existing album detail, where the corresponding Spotify link remains available. Retain Spotify attribution. Confirm artist avatar display treatment and indirect album links against Spotify's branding requirements; do not assume permission to transform images.
- Albums and Singles & EPs are independent, initially show five items each and can reveal already-fetched items in five-item rows without a Spotify request. Show less collapses the shelf without losing data or its cursor. No automatic pagination or retries. Newer items may reorder loaded releases by date, but never hide already visible IDs. Singles require verified `total_tracks >= 2` as before; filtered pages advance the original remote cursor even if empty.
- Load albums first and then the singles shelf once; on a cold artist the two-call artist allowance may be exhausted by profile + albums, so the singles shelf offers a manual retry. No additional profile request on the singles shelf. Both per-shelf cursors and cache keys remain independent. Initial local fallback is labelled unverified; never display unclassified singles as verified.
- Maintain the 2/30s shared artist allowance and the existing global Spotify gate. Check shared cooldown before reserving an artist call. Use actual limiter reset, upstream Retry-After (including HTTP-date) and active lease TTL, not an unrelated fixed minute. Release a denied lease only with an atomic ownership check; no cached failure, no automatic retry. Missing Redis still fails closed. A real upstream outage/429 can still delay additional uncached releases.
- No scraper, PocaPay dependency, banner field or new credential. The documented Get Artist endpoint returns profile images but not the custom desktop banner. Use a subtle brand gradient rather than duplicating/blur-filtering Spotify artwork; an authorized banner source can be considered separately. Spotify link and wordmark remain.
- QA: inspect both shelves on desktop and 390px mobile, reveal 5+5 cached releases without Spotify traffic, verify Show less and re-expand, exercise a long discography and filtered empty singles pages, confirm prior IDs survive a denied request and retry after the displayed deadline. Confirm unchanged album-detail navigation and Spotify links. No SQL, dependency or environment changes. A4 remains separate.
