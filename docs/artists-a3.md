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


## A3.3 — Final A3 adjustments (30-11-2026)

Supersedes the A3.1/A3.2 notes about stacked shelves, five-item reveal / Show less and Spotify-first loading.

- **Local first.** Each filter reads Supabase through verified `album_artists` IDs, filtered by type/tracks and ordered by release date (10 per page). A cached first Spotify page is merged for free. Spotify releases are requested only when the filter has nothing saved (once) or by an explicit Show more after saved pages are exhausted. Local and Spotify cursors are independent per filter. The stale (30-day) artist profile lookup is unchanged and can still happen on a visit.
- **Metadata.** `albums` gains nullable `album_type`, `total_tracks`, `release_date`, `metadata_fetched_at`, written only from responses already received (via `persistArtistCredits`). No backfill. Albums saved earlier stay unclassified until a normal Spotify response includes them again, so a first visit may still need one Spotify request. Unclassified albums appear only as a labelled fallback in Albums when Spotify is unavailable, never as Singles & EPs.
- **UI.** Albums (default) and Singles & EPs filters; singles load when first opened. One row: five cards with arrows on desktop, swipe and scroll-snap on mobile, bounded card rendering, position kept per filter. Show more only extends the catalog.
- **Header.** Spotify exposes no artist banner. The ambient colour is sampled from the photo (brand gradient if pixels are not readable); the photo is not blurred, duplicated or overlaid. Spotify's guidelines forbid blurring artwork, so the album page's blur was not reused. The circular avatar approved in A3.2 is kept; confirm it against Spotify's branding requirements.
- No change to quotas (2/30s artist, global gate, Retry-After), dependencies or environment variables.

### SQL (run manually, before or after deploying)

Back up first. The app tolerates the columns being absent (releases then come from Spotify as before).

Preflight (expected: zero rows):

```sql
select column_name from information_schema.columns
where table_schema='public' and table_name='albums'
and column_name in ('album_type','total_tracks','release_date','metadata_fetched_at');
```

Apply `supabase/migrations/20261130_02_album_release_metadata.sql` once.

Verification (four nullable columns; coverage grows with normal use):

```sql
select column_name, data_type, is_nullable from information_schema.columns
where table_schema='public' and table_name='albums'
and column_name in ('album_type','total_tracks','release_date','metadata_fetched_at');
select count(*) as albums, count(album_type) as classified from public.albums;
```

Rollback (revert the application first; discards only the captured metadata):

```sql
begin;
alter table public.albums drop column album_type, drop column total_tracks,
  drop column release_date, drop column metadata_fetched_at;
notify pgrst, 'reload schema';
commit;
```

### QA in Preview

1. Apply the SQL. Visit Nsqk: the first visit may query Spotify once; reload and confirm `source=local` in the Network tab, with albums and EPs and no `source=spotify` request.
2. Check an artist with 20+ releases: arrows, mobile swipe, both filters keep their position, Show more (local pages, then Spotify), no duplicates, no one-track singles.
3. During a naturally occurring cooldown, saved releases stay navigable. Do not force a 429.
4. Confirm the header colour changes with the photo (otherwise it stays on the brand gradient) and the Spotify logo loads.
5. Search, lists, listens, reviews and tops without regressions.

## A3.4 — Discography loaded on visit (30-11-2026)

Replaces A3.3's "Spotify only when nothing is saved" rule: one classified album hid the rest of the discography.

- Saved releases show first. If the filter has fewer than 10 and no cached Spotify page, one page is requested automatically and merged. If limited, it is retried once after the announced wait.
- Release pages are cached 24 h (was 1 h); consecutive cached pages are merged on later visits at no cost. New releases can take up to 24 h to appear.
- Show more still extends the catalog, one page per click. Quotas are unchanged.
- Albums stored without a verified artist credit are still not matched by name.
- Header colour is now a soft radial accent over the app background. No SQL, dependency or environment changes.

Read-only check of what is linked for one artist (replace the ID):

```sql
select count(*) as linked, count(a.album_type) as classified
from public.album_artists aa join public.albums a on a.spotify_id = aa.album_id
where aa.artist_id = '<artist spotify id>';
```

QA: visit an artist with few saved albums (Radiohead) and confirm the row fills without clicking; reload and confirm no `source=spotify` request.

## A3.5 — Five-release previews and full listing (30-11-2026)

Owner decision, Apple Music pattern. Replaces the filter tabs, single scrolling row, arrows and Show more.

- Artist page: Albums and Singles & EPs sections with five releases each (swipe on mobile). The title links to the full listing when there are more; the chevron appears on hover, and is always visible on touch screens.
- `/artist/[id]/albums` and `/artist/[id]/singles`: grid of the filter. Up to five saved pages load at once, then Load more. No automatic Spotify pagination.
- Singles load after albums, so an uncached visit costs one releases request per section.
- A wait of 60 s or less is retried once without a countdown or notice; longer or repeated waits show a short note. Quotas are unchanged.
- Remasters and reissues remain distinct editions.
- No SQL, dependency or environment changes.

QA: an artist with many albums (The Beatles) shows five per section; titles open the grid; Load more adds releases; back returns to the artist. An artist with five or fewer has no link.

Loaded releases stay in the tab's memory for 5 minutes so that going back keeps the list and scroll position. Reloading the page clears it.

## A3.6 — Robust loading (30-11-2026)

Supersedes earlier notes on quotas, Load more and single retries.

Causes found: a cold artist needs three Spotify calls while the artist allowance was two per 30 s; without a cached page the server assumed Spotify always had more; a postponed profile lookup was not retried and a photo-less profile lasted 30 days; equal dates had no fixed order.

- Saved releases show first, then Spotify is consulted even if Supabase has some. A chain cached to its end (24 h) costs no call and shows no button.
- The artist page loads the first page per section (up to three while under five releases). The full listing loads every page on its own, up to 20 per visit. Load more appears only past that bound; Try again only after a failure or a long wait.
- Waits of 60 s or less are absorbed, at most five in a row.
- Artist allowance: 3 calls / 30 s (was 2), still inside the global `spotifyFetch` gate. Revert with `ARTIST_CALLS_PER_30S`.
- Artist API limit per IP: 90 / min (was 20), since one visit makes several mostly local reads.
- Spotify artist requests time out after 8 s; browser requests after 20 s.
- The photo is requested again when postponed; a profile without photo is retried after a day and never erases a stored one.
- Releases sort by date, title, ID. No SQL, dependency or environment changes.

QA: a never-visited artist; King Crimson (no button once complete); 2UU! singles; Bad Bunny photo; watch Vercel logs for 429 and check search still works while browsing artists.

## A3.8 — Non-blocking release loading (after PR #45)

- Local first, cache for 24 h, and the existing two-remote-page budget per load cycle remain. Batch up to 20 consecutive cached pages with Redis MGET; stop at a gap and preserve the remote cursor. No extra Spotify call for a cache read.
- Full listings restore the corresponding five-release preview from the tab cache when available, preserving separate local and remote cursors. The cache remains bounded to five minutes and 20 entries.
- Fetch the profile independently as soon as the artist overview mounts. Do not wait for the local release shelf; full listings do not refresh an unused profile photo. Preserve stored photos and freshness checks.
- Foreground quota waits are at most two seconds, once. Longer denials end the loading state; one deferred retry per load cycle may resume after an announced delay of at most 30 seconds. Cancel deferred work on navigation or a new manual retry. Longer or repeated denials leave the existing retry control. Never override Spotify Retry-After.
- No changes to UI layout, SQL, dependencies, environment variables or shared Spotify limits (3 calls / 30 s for artists, plus the global gate).

QA: open a never-visited artist and confirm the local shelf and photo are independent; enter Albums/Singles from the preview and check that visible releases remain while more are requested. Test a normal quota pause: loading indicator clears, cursor and cards survive, deferred retry is bounded. Reload a cached artist; verify no additional Spotify calls when the chain is complete. Compare Network timings before/after; real remote availability remains subject to quota.

## A3.9 · Etapa 1 — Cuota y 429 robustos (base PR #46)

Alcance: solo la puerta global de Spotify (`spotifyQuota.js`, `spotify.js`). Sin cambios de UI, SQL, dependencias ni variables de entorno. Los límites no se han aumentado (global 5/30 s configurable, artistas 3/30 s).

- `retryAfterSeconds` devuelve `null` si la cabecera falta, está vacía o es inválida (antes `Number(null)` daba 0 y un 429 sin cabecera pausaba solo 1 s). Soporta segundos y fecha HTTP.
- 429 sin `Retry-After`: espera conservadora de 90 s, o 1800 s con `QUOTA_EXCEEDED`. Con cabecera válida se respeta.
- El cooldown compartido se actualiza con un script Lua atómico en Redis (`tornamesa:spotify:cooldown-v1`): conserva el plazo más tardío, nunca lo acorta, aunque lleguen 429 concurrentes. No se borra la clave.
- El segundo intento tras un 401 vuelve a reservar presupuesto; si se deniega localmente devuelve un 429 de puerta (`X-Tornamesa-Gate: 1`) sin llamar a Spotify.
- Motivos distinguidos en el resultado de `recordSpotify429`: `SPOTIFY_429`, `QUOTA_EXCEEDED`; las denegaciones locales siguen siendo `LOCAL_BUDGET` / `COOLDOWN`.
- Log estructurado `[spotify]` por llamada: endpoint lógico (sin IDs ni query), fuente (`spotify`/`gate`), motivo, estado, Retry-After y duración. Sin tokens ni cuerpos. Si Redis falla se avisa con `console.warn` y se usa el cooldown de la instancia.
- Pendiente para etapas siguientes: prioridades de reserva (alta/media/baja) y presupuesto subordinado atómico para artistas, caché/hit-miss en logs, resto del catálogo.

Pruebas: `tests/spotifyQuotaHardening.test.mjs` (mocks, sin 429 reales). QA en Preview: abrir un artista y revisar en logs de Vercel líneas `[spotify]`; no forzar un 429.

## A3.9 · Etapa 2 — Cobertura remota verificada (base PR #47)

Problema (caso Björk): el cursor remoto solo se reconstruía desde la caché Redis de páginas (24 h). Pasado ese tiempo, o con huecos, cada visita volvía a pedir a Spotify páginas ya leídas y guardadas, gastando el presupuesto de la visita antes de llegar a los lanzamientos más antiguos.

- **Cobertura persistente** en Redis (`tornamesa:spotify:artist-coverage:v1:<grupo>:<mercado>:<artista>`): primer offset del proveedor aún no confirmado como leído **y guardado**. Parcial: 30 días; final confirmado: 7 días. Sin SQL ni migración.
- Avance atómico y solo hacia adelante (compare-and-set en Lua): una página solo cuenta si empieza en o antes de la frontera verificada. Páginas antiguas, desordenadas o con hueco se ignoran.
- Una página filtrada sin tarjetas visibles avanza el offset real del proveedor; no es fin de catálogo.
- Solo avanza si `persistAlbums` terminó sin fallos: ahora `upsertAlbumsMapped` devuelve el resultado de créditos y `persistAlbumMetadata` informa si alguna escritura falló. Una página leída pero no guardada se vuelve a descubrir.
- Fin real solo si Spotify lo confirma (`next` ausente); el tope de seguridad de 990 no se marca como completo.
- La lectura local (`source=local`) usa la cobertura: catálogo completo → sin cursor remoto y 0 llamadas a Spotify (caso Nsqk); parcial → reanuda en el primer offset ausente. Sin Redis no se asume cobertura.
- Las páginas ya cacheadas con `persisted: true` también siembran la cobertura; las anteriores a este parche no (se auto-corrige tras 24 h).

Sin cambios de UI, límites, dependencias ni variables. Pruebas: `tests/artistCoverage.test.mjs`.

Limitaciones conocidas (siguientes etapas): paginación local por offset (no cursor por clave) y tope de 990 sin marcador de "truncado"; copy de "Some releases didn't load"; prioridades de reserva; fotos y tracklists.

QA: abrir `/artist/<id>/singles` de un artista largo (Björk); recargar tras unos minutos y comprobar que reanuda más atrás sin repetir páginas; reabrir un artista completo y ver en logs `[spotify]` que no hay llamadas a `artists/:id/albums`.

## A3.9 · Etapa 3 — Carga silenciosa (base PR #48)

Problema (caso Drake): una pausa normal de cuota terminaba en "Some releases didn't load / Try again", aunque bastaba esperar. Peticiones idénticas simultáneas (vista previa + listado, remontajes) se comunicaban como pausa.

- Una pausa de cuota o un fallo pasajero **ya no es un error**: la página reanuda sola a la hora anunciada por el servidor (mínimo 2 s, máximo 2 min, con pequeño jitter), hasta 6 veces por visita (2 para fallos no relacionados con cuota). Mientras tanto se conservan los resultados y se muestra el estado existente "Loading more releases…".
- Solo al agotar esas reanudaciones aparece "Try again". Cuando el presupuesto automático se acaba pero queda catálogo, aparece "Load more", que concede 10 páginas más.
- Presupuesto de Spotify **por artista y por visita** (10 min), compartido entre vista previa y listado completo: previa 2 páginas; listado completo hasta 20 en total. El ritmo lo sigue marcando el servidor (artistas 3/30 s dentro del límite global), así que búsqueda y tracklists conservan capacidad. Las páginas en caché y la cobertura de la etapa 2 no vuelven a pedirse.
- Servidor: si ya hay una petición idéntica en curso, espera hasta ~3 s el resultado compartido en Redis en lugar de devolver una pausa. Sin llamadas extra a Spotify.
- Sin cambios de diseño, SQL, dependencias, variables ni límites.

Pendiente (siguientes etapas): prioridades de reserva (alta/media/baja), fotos faltantes, tracklists, paginación local por cursor.

QA: abrir `/artist/<id>/singles` de un artista con muchos singles (Drake, Björk) sin caché: la lista crece sola sin botón; el spinner no espera una pausa larga. Comprobar en logs `[spotify]` que no hay ráfagas por encima de 3 llamadas/30 s de artistas.

## A3.9 · Etapa 3b — Singles de una pista y presupuesto por sección (base PR #49)

- **Singles de una pista.** "Singles & EPs" y la vista "All" ya no descartan `total_tracks = 1`. Motivo: un lanzamiento largo de una sola pista (p. ej. *Flood* de Boris, ~1 h) es un lanzamiento real y la respuesta de Spotify para el listado de un artista no incluye duración, así que no se puede distinguir sin una consulta de detalle por disco (descartada por cuota). Una heurística por duración no es viable sin esas consultas. Las compilaciones siguen fuera.
- **Coste en Spotify.** Las páginas leídas son las mismas: el filtro se aplicaba después de pedirlas, así que no sube el número de llamadas. Sube el número de tarjetas y de filas guardadas (los singles de una pista ahora también se persisten con sus créditos).
- **Claves nuevas.** `releases:v3` (páginas en caché) y `artist-coverage:v2` (cobertura): las anteriores excluían los singles de una pista y habrían dejado esos lanzamientos como "ya cubiertos". Efecto único: cada artista vuelve a recorrer sus páginas una vez, sujeto al mismo presupuesto y ritmo; la caché y la cobertura antiguas caducan solas.
- **Consulta local.** `single` = `album_type = single`; `all` = `album` o `single`, sin filtro por número de pistas. Los registros históricos no se borran ni se reclasifican.
- **Presupuesto por visita (corrección de la etapa 3).** La vista previa tiene un tope de 2 páginas **por sección**; el listado completo, 20 por artista. Antes el contador era compartido y Albums podía agotar las páginas de la vista previa de Singles. Las reanudaciones automáticas también cuentan por sección.

QA: Boris → *Flood* aparece en Singles & EPs tras recorrer sus páginas; Drake y Björk muestran ahora también sus singles de una pista (listas más largas); en un artista nuevo, la vista previa de Singles se llena sin abrir el listado completo.

## A3.9 · Etapa 4 — Prioridades de cuota, tracklists y límite más prudente (base PR #50)

- **Límite global más bajo:** por defecto 4 llamadas por 30 s (antes 5), configurable con `SPOTIFY_CALLS_PER_30S` (1–12) en Vercel sin tocar código. Un 429 real de Spotify pausa todo durante mucho más tiempo que unos segundos de espera propia, así que se prefiere ir por debajo.
- **Prioridades sobre un único contador atómico** (script Lua en Redis, ventana deslizante exacta, válido entre instancias): *alta* (búsqueda, tracklists, importaciones; es el valor por defecto) usa todo el límite; *media* (primera página de una sección y foto del artista) deja 1 libre; *baja* (descubrimiento continuado, offset > 0) deja 2 libres. Con 4: alta 4, media 3, baja 2. Los niveles comparten contador, así que nunca suman más que el límite.
- **Artistas:** su tope (3 por 30 s) ahora se reduce solo si el global baja: `min(3, global − 2)`, mínimo 1. Con el valor por defecto son 2 y siempre quedan 2 llamadas para búsqueda y tracklists.
- Una llamada pausada por cooldown no consume presupuesto; el reintento tras 401 conserva la prioridad. Sin Redis: fallback por instancia respetando el tope del nivel. Los logs `[spotify]` incluyen `priority`.
- **Tracklists:** mostrar una discografía nunca pide detalles de álbum (verificado por prueba). Un tracklist **parcial** se guarda solo 5 min (antes 1 h) para poder completarse en cuanto haya cuota; el completo sigue 1 h. Los datos básicos de respaldo no se guardan como tracklist.
- **Efecto esperado:** ritmo de descubrimiento de artistas algo más lento (2 llamadas por 30 s), a cambio de menos 429 reales y de que búsqueda y tracklists no queden bloqueados por el recorrido de catálogos. Si siguen apareciendo 429, revisar los logs `[spotify]` y filtrar por `reason`: `SPOTIFY_429`/`QUOTA_EXCEEDED` (Spotify) frente a `LOCAL_BUDGET`/`COOLDOWN` (límite propio).

Pruebas: `tests/spotifyPriorities.test.mjs` (incluye el script Lua contra un Redis real cuando `redis-server` está instalado; se omite si no) y `tests/albumDetailPartialTtl.test.mjs`.

### Cierre A3.9 y seguimiento

Con las etapas 1–4 el PDF queda cubierto en código: cuota/429, cobertura y cursor reanudable, carga silenciosa, clasificación (singles de una pista incluidos), prioridades de cuota y tracklists parciales. Verificación pendiente en Preview: caso "tres artistas nuevos en un minuto" (búsqueda siempre disponible; las páginas de artista se llenan solas en uno o dos minutos).

Descartado a propósito: unir Albums y Singles en una sola primera llamada (`include_groups=album,single`). Los offsets son por grupo; compartir una página desalinearía los cursores y reintroduciría el "fin falso" que A3.9 corrige.

Seguimiento (no bloquea A3): medir tiempos y rechazos con los logs `[spotify]` (`priority`, `reason`); paginación local por cursor de clave y marcador de truncado al tope de 990; precalentado de artistas populares con prioridad baja (requiere un proceso programado, p. ej. Vercel Cron).

## A3.10 · Ajuste con logs reales de producción (base PR #51)

Evidencia (30 min de logs de Vercel, búsqueda + dos artistas largos + tracklists a la vez): todas las llamadas que sí llegaron a Spotify devolvieron 200 (100–500 ms) y **ningún rechazo vino de Spotify**: todos fueron del límite propio (`source:"gate"`, `LOCAL_BUDGET`). Con 4 llamadas/30 s, búsqueda + tracklist + foto del artista + otra búsqueda ya agotaban el cupo: una búsqueda recibió 429 propio y un tracklist de 21 Savage mostró "Tracklist temporarily unavailable" aunque Spotify estaba sana (al recargar 5 s después cargó). Bajar el límite a 4 en la etapa 4 empeoró la experiencia sin proteger de nada observado.

- **Límite global por defecto 6/30 s** (alta 6, media 5, baja 4) y **artistas hasta 4/30 s** (`min(4, global − 2)`). Spotify no publica el número; sigue muy por debajo de los ~180/min citados por la comunidad. Se puede ajustar o revertir sin parche con `SPOTIFY_CALLS_PER_30S` en Vercel.
- **Espera acotada para acciones del usuario:** una llamada de prioridad alta (búsqueda, tracklist) que encuentra el presupuesto propio lleno y libre en ≤ 8 s espera una vez y reintenta, en lugar de devolver un error. No se espera por cooldowns, pausas largas ni trabajo en segundo plano; nunca hay bucle (un segundo rechazo se devuelve). El log registra `reason:"WAITED"`.
- El ritmo total de llamadas de un catálogo es el mismo (cada página se pide una vez); solo cambia lo rápido que se completa. El riesgo que no se ve en estos logs es la cuota de largo plazo del modo desarrollo (`QUOTA_EXCEEDED`, contada por cuenta de desarrollador y no publicada): se vigila con los logs; si aparece `QUOTA_EXCEEDED` se vuelve a bajar `SPOTIFY_CALLS_PER_30S`.

Vigilar en logs tras desplegar: líneas `source:"spotify"` con `reason` `SPOTIFY_429`/`QUOTA_EXCEEDED` (deben seguir ausentes) y la frecuencia de `LOCAL_BUDGET` y `WAITED`.

## A3.11 · Tracklists que se reintentan solos (base PR #52)

Problema: con un artista cargando en segundo plano (Héctor Lavoe) y dos discos largos de otro (Willy Colón, hasta 3 llamadas cada uno: disco + 2 páginas de pistas), el cupo propio podía estar lleno más de 8 s y el tracklist mostraba "Tracklist temporarily unavailable" hasta recargar a mano. Una pausa de cuota no es un error.

- `/api/albums/[id]`: si Spotify no pudo consultarse por una pausa (429 propio o de Spotify), por un fallo 5xx o por un timeout, la respuesta básica incluye `retryAfter` (segundos; el valor de `Retry-After` de Spotify, acotado a 120 s). Un 404 o el modo `?local=1` siguen siendo respaldos sin pista de reintento.
- Página del álbum: con `retryAfter` conserva los datos básicos, muestra "Loading tracklist…" y vuelve a pedir el tracklist sola, a la hora anunciada (2–20 s, con jitter), hasta 5 veces. Solo si se agotan aparece el mensaje anterior. Nada de bucles ni temporizadores permanentes; se cancela al salir de la página.
- Cada reintento pasa por la misma puerta de cuota (prioridad alta), así que no se salta ningún límite; un cooldown real solo cuesta una lectura de Redis.

QA: abrir un disco largo de un artista prolífico mientras otro artista carga en otra pestaña; si el cupo está lleno debe aparecer "Loading tracklist…" y luego las pistas, sin recargar. En logs, el `albums/:id` fallido aparece con `source:"gate"` y su `retryAfter`, seguido de una llamada `source:"spotify"` con 200.

## A3.13 – Tracklist retry that actually arrives

Opening several albums in a row left "Loading tracklist…" on screen until F5.
Causes addressed: the retry allowance (5 tries, ≤20 s) ran out while the shared
Spotify budget was busy, one failed request ended the wait, and the request had
no `cache: 'no-store'`. Now: up to 12 tries (3–30 s, announced `retryAfter`
honored) with random spread so simultaneous pages do not collide, transient
errors keep waiting, requests bypass HTTP caches, and when the allowance is
spent a "Try again" link replaces the dead end. A3.12 (Supabase backup) still
removes most of these waits for already-loaded albums.

## A3.12 · Respaldo de tracklists en Supabase

Objetivo: depender menos de Spotify para datos que ya recibimos al abrir un disco. Cuando el tracklist llega **completo** se guarda; después se sirve desde Supabase sin llamar a Spotify mientras la copia sea reciente, y como última copia conocida si Spotify no responde. Las reviews, ratings, listas y el diario ya eran propios y no cambian.

**Qué se guarda y cuándo**
- Tabla `album_tracks` (posición, disco, nombre, duración en ms) y columna `albums.tracks_fetched_at`. Solo desde el servidor (RLS activa, sin acceso para `anon`/`authenticated`), con borrado en cascada al eliminar el disco.
- Solo tracklists completos de discos que una persona abrió; nunca parciales ni datos dudosos (validación en JS y en la función SQL). No hay rastreo masivo: no se piden tracklists por adelantado.
- Escritura atómica con `replace_album_tracklist(album, pistas)`; si falla, el usuario no lo nota.
- Fecha (`release_date`) y duración total ya se guardaban; el tracklist completo es lo nuevo.

**Cómo se usa** (`/api/albums/[id]`): caché Redis (1 h) → copia en Supabase si tiene menos de 30 días → Spotify. Si Spotify falla (cupo, 5xx, timeout) y existe copia, aunque sea antigua, se devuelve esa copia como `complete` (`source:"backup"`) en lugar de datos básicos. Cada vez que Spotify devuelve el tracklist completo, la copia se renueva. Mientras el SQL no esté aplicado, el código se comporta como antes.

**Aplicar en Supabase** (no lo hace el código): ejecutar `supabase/migrations/20261202_01_album_tracklist_backup.sql` en el editor SQL. Es aditivo y breve (bloqueo máx. 5 s). Probada en Postgres 16: inserción, reemplazo completo, rechazo de datos inválidos sin tocar lo guardado, cascada, permisos y reversión.

Verificación:
```sql
SELECT to_regclass('public.album_tracks') IS NOT NULL AS tabla,
       EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_name='albums' AND column_name='tracks_fetched_at') AS columna,
       to_regprocedure('public.replace_album_tracklist(text,jsonb)') IS NOT NULL AS funcion;
-- Tras abrir un par de discos en la app:
SELECT a.title, a.tracks_fetched_at, count(t.*) AS pistas
FROM public.albums a JOIN public.album_tracks t ON t.album_id = a.spotify_id
GROUP BY a.spotify_id ORDER BY a.tracks_fetched_at DESC LIMIT 10;
```

**Apagar sin parche:** variable `TORNAMESA_TRACKLIST_BACKUP=off` en Vercel (y redeploy); deja de leer y escribir. **Purgar lo guardado:**
```sql
TRUNCATE public.album_tracks;
UPDATE public.albums SET tracks_fetched_at = NULL WHERE tracks_fetched_at IS NOT NULL;
```
**Revertir por completo:**
```sql
BEGIN;
DROP FUNCTION public.replace_album_tracklist(text, jsonb);
DROP TABLE public.album_tracks;
ALTER TABLE public.albums DROP COLUMN tracks_fetched_at;
COMMIT;
```

**Nota de cumplimiento (decisión del propietario del proyecto).** Los Términos de Desarrollador de Spotify limitan almacenar y compilar su contenido más allá de lo estrictamente necesario para operar la aplicación, y Spotify indica en su foro que la caché debe ser temporal. Que Tornamesa sea sin fines de lucro y de código abierto no elimina por sí solo esa restricción tal como está escrita. Este respaldo se acota para reducir el riesgo: solo discos abiertos por personas, renovación a los 30 días, enlace de vuelta a Spotify en cada disco, sin API ni servicio independiente de metadatos, interruptor de apagado y purga. La retención de 30 días y el catálogo persistente ya existente conviene revisarlos con Spotify (foro de desarrolladores o solicitud de cuota extendida). Una fuente abierta como MusicBrainz sería la alternativa sin esa restricción, como proyecto aparte.

## A3.14 · Álbumes de varios discos

Sin cambios de SQL: `album_tracks.disc_number` ya se guardaba desde A3.12. La ruta
del álbum y la lectura del respaldo ahora devuelven `disc` por pista, y la página
agrupa con `src/lib/trackDiscs.mjs`: si hay más de un disco muestra «Disc N» y la
numeración reinicia en cada uno; los discos únicos se ven igual que antes. Los
detalles que ya estaban en caché Redis (máx. 1 h) no traen `disc` y se muestran
planos hasta que expiran. Verificar: abrir un álbum de 2 discos (p. ej. `5DFy4n6tGVadO1bqkEQw1I`).
