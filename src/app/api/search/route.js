import { NextResponse } from 'next/server';
import { matchExactCatalogExtraId, resolveCatalogExtras } from '@/lib/catalog-extras';
import { createSupabaseServer } from '@/lib/supabase-server';
import { attachAlbumArtistCredits } from '@/lib/artistLinks.mjs';
import {
  extractSpotifyAlbumId,
  getAlbumByIdResolved,
  searchLocalAlbums,
  searchSpotifyAlbums,
  getLocalAlbumsByIds,
  dedupeAlbums,
  normalizeSearchType,
  matchesAlbumType,
} from '@/lib/albumResolve';
import { rateLimit, clientKey, rateLimitResponse } from '@/lib/rateLimit';
import {
  reserveAlbumSearch,
  confirmAlbumSearchSuccess,
  getRecentAlbumSearchIds,
  reserveCatalogExtra,
} from '@/lib/searchFreshness';

export const dynamic = 'force-dynamic';

const TOTAL = 15;
const SPOTIFY_SLOTS = 7;
const LOCAL_SLOTS = 8;

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q');

  if (!q || q.trim().length < 2) {
    return NextResponse.json(
      { error: 'Search must be at least 2 characters' },
      { status: 400 }
    );
  }

  const rl = await rateLimit(clientKey(request, 'search'), {
    limit: 45,
    windowMs: 60_000,
    name: 'search',
  });
  if (!rl.ok) return rateLimitResponse(rl.retryAfterSec);

  try {
    const trimmed = q.trim();
    const searchType = normalizeSearchType(searchParams.get('type'));
    // Live typing previews must never reserve or spend a Spotify request.
    const localOnly = searchParams.get('scope') === 'local';

    const directId = extractSpotifyAlbumId(trimmed);
    if (directId) {
      const album = await getAlbumByIdResolved(directId, { allowSpotify: !localOnly });
      return NextResponse.json(album ? await attachAlbumArtistCredits(createSupabaseServer(), [album]) : []);
    }

    // Global local catalog first, but never infer freshness from how many
    // albums it contains. Any query with expired freshness can refresh Spotify.
    // Freshness stays keyed by query only so switching type filters never
    // triggers additional Spotify requests.
    const [local, decision] = localOnly
      ? [await searchLocalAlbums(trimmed, 40, { type: searchType }), { fetchRemote: false, reason: 'local-preview' }]
      : await Promise.all([
      searchLocalAlbums(trimmed, 40, { type: searchType }),
      reserveAlbumSearch(trimmed),
    ]);

    const exactExtraId = matchExactCatalogExtraId(trimmed);
    const canFetchExtras = !localOnly && (searchType === 'all' || searchType === 'album');
    const loadExtras = (known, allowRemote, exactOnly = false) =>
      resolveCatalogExtras(trimmed, {
        known,
        loadLocal: getLocalAlbumsByIds,
        resolveRemote: (id) => getAlbumByIdResolved(id),
        reserve: reserveCatalogExtra,
        allowRemote,
        exactOnly,
      });
    let extras = [];
    // An exact curated query deserves the first available quota slot. Generic
    // search (and its freshness reservation) still runs as before.
    if (exactExtraId) {
      try {
        extras = await loadExtras(local, canFetchExtras, true);
      } catch (e) {
        console.warn('catalog extras:', e.message);
      }
    }

    let remote = [];
    let rateLimited = false;
    let spotifyErrMsg = null;
    let searchFreshness = decision.reason || 'local';

    if (decision.fetchRemote) {
      try {
        // A successful remote query is fresh only after its search results
        // have been persisted to the catalog, not merely shown in this reply.
        remote = await searchSpotifyAlbums(trimmed, 10, { strictPersistence: true });
        await confirmAlbumSearchSuccess(decision, remote.map((album) => album.id));
        searchFreshness = 'updated';
      } catch (err) {
        spotifyErrMsg = String(err?.message || err || 'unknown').slice(0, 180);
        console.warn('Spotify search:', spotifyErrMsg, err?.status);
        if (err?.status === 429) rateLimited = true;
        searchFreshness = 'spotify-unavailable';
      }
    } else if (!localOnly) {
      // A recent Spotify search should not disappear from the list on reload.
      // Recover its ordered IDs from short-lived cache, then read Supabase.
      remote = await getLocalAlbumsByIds(await getRecentAlbumSearchIds(trimmed));
    }

    // For broad queries, retain the normal search-first order and bounded
    // curated resolution. Exact queries already attempted their specific ID;
    // only rehydrate local/remote results here, never attempt it twice.
    try {
      if (!exactExtraId) {
        extras = await loadExtras([...remote, ...local], !rateLimited && canFetchExtras);
      } else if (!extras.length) {
        extras = await loadExtras([...remote, ...local], false, true);
      }
    } catch (e) {
      console.warn('catalog extras:', e.message);
    }

    const strip = (list) =>
      (list || [])
        .map(({ _score, _noise, ...rest }) => rest)
        .filter((album) => matchesAlbumType(album, searchType));

    const remoteClean = strip(remote);
    const localClean = strip(local);
    const extrasClean = strip(extras);

    const used = new Set();
    const out = [];

    const take = (list, max) => {
      max = Math.min(max, TOTAL - out.length);
      if (max <= 0) return;
      let n = 0;
      for (const a of list) {
        if (!a?.id || used.has(a.id)) continue;
        used.add(a.id);
        out.push(a);
        n += 1;
        if (n >= max) break;
      }
    };

    const mergeVaried = (remoteList, extrasList, localList) => {
      if (localList.length === 0 && extrasList.length === 0) {
        take(remoteList, TOTAL);
      } else if (remoteList.length === 0) {
        take(extrasList, TOTAL);
        take(localList, TOTAL - out.length);
      } else {
        take(remoteList, SPOTIFY_SLOTS);
        take(extrasList, LOCAL_SLOTS);
        take(localList, TOTAL - out.length);
        take(remoteList, TOTAL - out.length);
        take(localList, TOTAL - out.length);
        take(extrasList, TOTAL - out.length);
      }
    };

    // Exact curated matches precede noisy remote hits, including duplicates.
    if (exactExtraId) take(extrasClean, 1);

    if (searchType === 'album') {
      const remoteConfirmed = remoteClean.filter((a) => a.albumType === 'album');
      const remoteLegacy = remoteClean.filter((a) => a.albumType == null);
      const localConfirmed = localClean.filter((a) => a.albumType === 'album');
      const localLegacy = localClean.filter((a) => a.albumType == null);

      mergeVaried(remoteConfirmed, extrasClean, localConfirmed);
      if (out.length < TOTAL) {
        take(remoteLegacy, TOTAL - out.length);
        take(localLegacy, TOTAL - out.length);
      }
    } else {
      mergeVaried(remoteClean, extrasClean, localClean);
    }

    const clean = dedupeAlbums(out).slice(0, TOTAL);

    if (clean.length === 0 && rateLimited) {
      return NextResponse.json({
        error: 'Spotify temporarily limited. Saved albums are still searchable; try again later.',
      }, { status: 429 });
    }
    if (clean.length === 0 && spotifyErrMsg) {
      return NextResponse.json({
        error: 'Spotify search is temporarily unavailable. Please try later.',
      }, { status: 503 });
    }

    const res = NextResponse.json(await attachAlbumArtistCredits(createSupabaseServer(), clean));

    if (rateLimited) res.headers.set('X-Search-Source', 'local-fallback');
    else if (
      remoteClean.length > 0 &&
      (localClean.length > 0 || extrasClean.length > 0)
    )
      res.headers.set('X-Search-Source', 'spotify+local');
    else if (remoteClean.length > 0)
      res.headers.set('X-Search-Source', 'spotify');
    else res.headers.set('X-Search-Source', 'local');

    res.headers.set('X-Search-Freshness', searchFreshness);
    res.headers.set('X-Search-Type', searchType);
    if (exactExtraId) res.headers.set('X-Search-Catalog-Extra', extrasClean.length ? 'resolved' : 'unresolved');
    if (!decision.fetchRemote) res.headers.set('X-Search-Remote-Skipped', searchFreshness);

    if (spotifyErrMsg) {
      res.headers.set('X-Search-Spotify-Error', spotifyErrMsg);
    }
    res.headers.set('X-Search-Remote-Count', String(remoteClean.length));
    res.headers.set('X-Search-Local-Count', String(localClean.length));
    res.headers.set('X-Search-Result-Count', String(clean.length));

    return res;
  } catch (error) {
    console.error('Search error:', error.message);
    return NextResponse.json(
      { error: 'Search temporarily unavailable' },
      { status: 503 }
    );
  }
}
