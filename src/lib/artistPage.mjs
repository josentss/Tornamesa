// Pure server-side orchestration; all external dependencies are injected for tests.
import { randomUUID } from 'node:crypto';
import { byNewest } from './artistOrder.mjs';
export const ARTIST_ID = /^[A-Za-z0-9]{22}$/;
export const PAGE_SIZE = 10;
export const MAX_OFFSET = 990;
export const ARTIST_ATTEMPT_SECONDS = 30;
// How long a saved photo and name are trusted before a visit asks Spotify again.
// Override without a patch: TORNAMESA_ARTIST_REFRESH_DAYS (1 to 90).
export const ARTIST_REFRESH_DAYS = 15;
export const ARTIST_TTL_MS = ARTIST_REFRESH_DAYS * 24 * 60 * 60 * 1000;
export function artistTtlMs(env = process.env) {
  const days = Number(env.TORNAMESA_ARTIST_REFRESH_DAYS);
  return Number.isInteger(days) && days >= 1 && days <= 90 ? days * 24 * 60 * 60 * 1000 : ARTIST_TTL_MS;
}
export const RELEASE_CACHE_SECONDS = 24 * 60 * 60;
const MAX_CACHED_PAGES = 20;
// v2 keys: earlier coverage and cached pages excluded single-track singles.
// Verified remote coverage per artist/group/market: the first provider offset
// not yet confirmed as read AND saved. COVERAGE_COMPLETE means Spotify
// confirmed the end. Partial progress outlives the 24 h page cache.
export const COVERAGE_COMPLETE = 1_000_000;
export const COVERAGE_PARTIAL_SECONDS = 30 * 24 * 60 * 60;
export const COVERAGE_COMPLETE_SECONDS = 7 * 24 * 60 * 60;
const coverageKey = (group, market, id) => `tornamesa:spotify:artist-coverage:v2:${group}:${market}:${id}`;
const validOffset = value => Number.isInteger(value) && value >= 0 && value <= MAX_OFFSET && value % PAGE_SIZE === 0;
// A cold artist needs three calls: profile, albums and singles.
export const ARTIST_CALLS_PER_30S = 4;
export const SPOTIFY_TIMEOUT_MS = 8000;
// A profile saved without a photo is asked again after a day, not a month.
const NO_PHOTO_TTL_MS = 24 * 60 * 60 * 1000;
const IMAGE_HOSTS = new Set(['i.scdn.co', 'mosaic.scdn.co', 'wrapped-images.spotifycdn.com']);

export function parseArtistRequest(id, params) {
  const rawOffset = params.get('offset') ?? '0';
  const source = params.get('source') ?? 'spotify';
  const group = params.get('group');
  if (group !== null && !['album', 'single', 'all'].includes(group)) return null;
  if (!ARTIST_ID.test(id || '') || !/^\d{1,3}$/.test(rawOffset) || !['spotify', 'local', 'profile'].includes(source)) return null;
  const offset = Number(rawOffset);
  const broken = source === 'profile' && params.get('broken') === '1';
  return offset <= MAX_OFFSET && offset % PAGE_SIZE === 0 && (source !== 'profile' || offset === 0) ? { id, offset, source, ...(group === null ? {} : { group }), ...(broken ? { broken } : {}) } : null;
}

export function safeImage(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && IMAGE_HOSTS.has(url.hostname) && !url.username && !url.password && !url.port
      ? url.href : null;
  } catch { return null; }
}

function validName(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 500;
}

export function isArtistFresh(row, now = Date.now()) {
  const at = Date.parse(row.fetched_at || '');
  return Number.isFinite(at) && at <= now && now - at < artistTtlMs();
}

// A missing photo, or a link a browser could not load, is asked again after a
// day at most, so neither can be used to spend the Spotify budget.
export function needsProfile(row, now = Date.now(), broken = false) {
  if (!isArtistFresh(row, now)) return true;
  return (broken || !safeImage(row.image_url)) && now - Date.parse(row.fetched_at) >= NO_PHOTO_TTL_MS;
}

const artistDto = row => ({ id: row.spotify_id, name: row.name, imageUrl: safeImage(row.image_url),
  spotifyUrl: `https://open.spotify.com/artist/${row.spotify_id}` });

const albumDto = row => ({ id: row.spotify_id, title: row.title, artist: row.artist || 'Unknown artist',
  coverUrl: safeImage(row.cover_url), spotifyUrl: `https://open.spotify.com/album/${row.spotify_id}`,
  releaseDate: row.release_date || null, albumType: row.album_type || null, totalTracks: row.total_tracks || null });

const releaseKey = (group, market, id, offset) => `releases:v3:${group}:${market}:${id}:${offset}`;

// Supabase first. No Spotify request is made here; already cached remote pages
// (free) are merged so their releases and cursor are not lost.
async function loadLocalReleases({ db, remote }, { id, offset, group, market }) {
  let rows = [];
  try {
    rows = await db.getLocalAlbums(id, group, offset, PAGE_SIZE + 1);
  } catch (error) {
    // A transient read failure is not an empty or exhausted local catalog.
    // Preserve compatibility only when the additive migration is missing.
    if (!['42703', 'PGRST204'].includes(error?.code)) throw error;
    console.warn('artist local metadata migration pending:', error.code);
  }
  const albums = rows.slice(0, PAGE_SIZE).map(albumDto);
  let remoteNextOffset = 0;
  let remoteCached = false;
  if (offset === 0 && remote.peek) {
    const byId = new Map(albums.map(album => [album.id, album]));
    // One Redis round trip for a bounded chain, rather than up to 20
    // serial reads. Only contiguous cached pages can advance the cursor.
    const keys = Array.from({ length: MAX_CACHED_PAGES }, (_, page) => releaseKey(group, market, id, page * PAGE_SIZE));
    const cachedPages = remote.peekMany ? await remote.peekMany(keys) : null;
    // Only pages cached as saved (persisted === true) may seed shared coverage.
    let verified = 0;
    let verifying = true;
    for (let page = 0; page < MAX_CACHED_PAGES && remoteNextOffset !== null; page++) {
      const cached = cachedPages ? cachedPages[page] : await remote.peek(releaseKey(group, market, id, remoteNextOffset));
      if (!Array.isArray(cached?.albums)) break;
      remoteCached = true;
      for (const album of cached.albums) {
        const saved = byId.get(album.id);
        if (saved) Object.assign(saved, { ...album, ...Object.fromEntries(Object.entries(saved).filter(([, value]) => value != null)) });
        else { const copy = { ...album }; albums.push(copy); byId.set(album.id, copy); }
      }
      const next = cached.nextOffset;
      if (verifying && cached.persisted === true && (next === null || validOffset(next))) verified = next === null ? COVERAGE_COMPLETE : next;
      else verifying = false;
      if (next === null) { remoteNextOffset = null; break; }
      if (next !== remoteNextOffset + PAGE_SIZE || next > MAX_OFFSET) break;
      remoteNextOffset = next;
    }
    if (remote.readCoverage) {
      const covered = await remote.readCoverage(group, market, id);
      if (covered !== null && covered >= COVERAGE_COMPLETE) remoteNextOffset = null;
      else if (remoteNextOffset !== null && validOffset(covered) && covered > remoteNextOffset) remoteNextOffset = covered;
      if (verified > 0 && (covered === null || verified > covered)) {
        await remote.advanceCoverage?.(group, market, id, 0, verified >= COVERAGE_COMPLETE ? null : verified);
      }
    }
  }
  albums.sort(byNewest);
  return { albums, source: 'local', group, offset, remoteNextOffset, remoteCached, limited: false,
    nextOffset: rows.length > PAGE_SIZE && offset < MAX_OFFSET ? offset + PAGE_SIZE : null };
}

export function normalizeArtistAlbums(payload, offset, artistId, group = 'all') {
  if (!Array.isArray(payload?.items) || payload.items.length > PAGE_SIZE) return null;
  const seen = new Set();
  const rawAlbums = payload.items.filter(album => {
    if (typeof album?.id !== 'string' || !ARTIST_ID.test(album.id) || !validName(album.name) || seen.has(album.id) ||
        !Array.isArray(album.artists) || !album.artists.some(artist => artist?.id === artistId)) return false;
    // Spotify groups EPs with singles; never guess their type. Single-track
    // singles are kept: a long single-track release (e.g. Boris' Flood) is a
    // real release, and the artist-albums response has no duration to tell.
    if (group === 'album' && album.album_type !== 'album') return false;
    if (group === 'single' && album.album_type !== 'single') return false;
    seen.add(album.id);
    return true;
  });
  const albums = rawAlbums.map(album => ({ id: album.id, title: album.name, artist: validName(album.artists[0]?.name) ? album.artists[0].name : 'Unknown artist',
    coverUrl: safeImage(album.images?.[0]?.url), spotifyUrl: `https://open.spotify.com/album/${album.id}`,
    releaseDate: typeof album.release_date === 'string' && /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(album.release_date) ? album.release_date : null,
    albumType: ['album', 'single', 'compilation'].includes(album.album_type) ? album.album_type : null,
    totalTracks: Number.isInteger(album.total_tracks) && album.total_tracks > 0 ? album.total_tracks : null,
  })).sort(byNewest);
  // Never follow a URL from Spotify. The next request is reconstructed from a bounded offset.
  const nextOffset = typeof payload.next === 'string' && payload.next && offset < MAX_OFFSET ? offset + PAGE_SIZE : null;
  return { albums, rawAlbums, nextOffset };
}

export async function loadArtistPage({ db, remote, spotifyFetch, persistAlbums, now = Date.now, market = 'US' }, request) {
  const { id, offset, source, group = 'all' } = request;
  const stored = await db.getArtist(id);
  // Unknown IDs cannot be used as a public proxy to enumerate Spotify.
  if (!stored) return null;
  let artist = artistDto(stored);
  let metadataStale = !isArtistFresh(stored, now());
  // Release requests never wait for the photo or use its Spotify budget.
  let profile = {};
  if (source === 'profile' && needsProfile(stored, now(), request.broken === true)) {
    let profileWait = 0;
    // v2: do not reuse a cached answer that had no photo.
    const fresh = await remote(`profile:v2:${id}`, async () => {
      const res = await spotifyFetch(`https://api.spotify.com/v1/artists/${id}`, { signal: AbortSignal.timeout(SPOTIFY_TIMEOUT_MS), priority: 'medium' });
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.id !== id || !validName(data.name) || !Array.isArray(data.images)) return null;
      const image = data.images.map(item => safeImage(item?.url)).find(Boolean) || null;
      return { spotify_id: id, name: data.name.trim(), image_url: image, fetched_at: new Date(now()).toISOString() };
    }, seconds => { profileWait = Math.max(profileWait, Math.ceil(seconds)); });
    if (fresh && fresh.spotify_id === id && validName(fresh.name) && isArtistFresh(fresh, now())) {
      artist = artistDto(fresh);
      metadataStale = false;
      // Never replace a stored photo with nothing.
      if (!fresh.image_url && safeImage(stored.image_url)) artist.imageUrl = safeImage(stored.image_url);
      try { await db.updateArtist({ ...fresh, image_url: fresh.image_url || safeImage(stored.image_url) }); }
      catch (error) { console.warn('artist metadata persistence:', error?.code || 'failed'); }
    } else profile = { profilePending: true, profileRetryAfter: profileWait || ARTIST_ATTEMPT_SECONDS };
  }
  if (source === 'profile') return { artist, metadataStale, ...profile, source: 'profile' };
  if (source === 'local') {
    return { artist, metadataStale, ...profile, ...await loadLocalReleases({ db, remote }, { id, offset, group, market }) };
  }
  let retryAfter = null;
  const onWait = (seconds) => {
    if (Number.isFinite(seconds) && seconds > 0) retryAfter = Math.max(retryAfter || 0, Math.min(86400, Math.ceil(seconds)));
  };
  const page = await remote(releaseKey(group, market, id, offset), async () => {
    const includeGroups = group === 'all' ? 'album,single' : group;
    const res = await spotifyFetch(`https://api.spotify.com/v1/artists/${id}/albums?include_groups=${includeGroups}&market=${market}&limit=${PAGE_SIZE}&offset=${offset}`,
      // The first page of a section is medium priority; continued discovery is low.
      { signal: AbortSignal.timeout(SPOTIFY_TIMEOUT_MS), priority: offset === 0 ? 'medium' : 'low' });
    if (!res.ok) {
      if (res.status === 429) {
        const value = res.headers?.get('Retry-After');
        const seconds = value ? Number(value) : NaN;
        const dateSeconds = value ? (Date.parse(value) - now()) / 1000 : NaN;
        const wait = Number.isFinite(seconds) ? Math.max(1, seconds) : Number.isFinite(dateSeconds) ? Math.max(1, dateSeconds) : 60;
        onWait(wait);
        // The global wrapper may deny locally without calling Spotify.
        if (res.headers?.get('X-Tornamesa-Gate') === '1') return { gateDenied: true, retryAfter: wait };
      }
      return null;
    }
    const result = normalizeArtistAlbums(await res.json(), offset, id, group);
    if (!result) return null;
    // Reuse this already-requested page for A2. Never fetch album details here.
    // `persisted` gates coverage: a page that was read but not saved must be
    // discoverable again, never counted as covered.
    let persisted = true;
    if (result.rawAlbums.length) {
      try {
        const saved = await persistAlbums(result.albums, result.rawAlbums);
        persisted = !(saved?.failed > 0 || saved?.metadataFailed);
      } catch (error) { persisted = false; console.warn('artist album persistence:', error?.code || 'failed'); }
    }
    return { albums: result.albums, nextOffset: result.nextOffset, persisted };
  }, onWait);
  // nextOffset null at the safety cap is not a confirmed end of the catalog.
  if (page?.persisted === true && remote.advanceCoverage && (page.nextOffset !== null || offset < MAX_OFFSET)) {
    await remote.advanceCoverage(group, market, id, offset, page.nextOffset);
  }
  if (page && Array.isArray(page.albums)) return { artist, metadataStale, ...profile, albums: page.albums,
    source: 'spotify', market, group, offset, nextOffset: page.nextOffset, limited: false };
  // A failed request never advances the remote cursor. Saved releases without a
  // known type are offered only on the first Albums page, labelled as such, and
  // are never presented as singles or EPs.
  let unverified = [];
  if (offset === 0 && group !== 'single') {
    try { unverified = (await db.getUnverifiedAlbums(id, PAGE_SIZE)).map(albumDto); }
    catch (error) { console.warn('artist saved releases:', error?.code || 'failed'); }
  }
  return { artist, metadataStale, ...profile, albums: [], unverified, source: 'spotify', market, group, offset,
    nextOffset: offset, limited: true, retryAfter: retryAfter ?? ARTIST_ATTEMPT_SECONDS };
}

// Cache hits are free. A short distributed lease suppresses duplicate misses.
// Release the lease after a *denied* reservation (no Spotify call was made),
// so the next legitimate retry uses the actual shared limiter reset instead
// of a second, unrelated fixed cooldown. Fail closed on Redis errors.
export function createArtistRemote({ redis, reserve, ttl = 3600, pollMs = 400, pollTries = 0 }) {
  const cachePrefix = 'tornamesa:spotify:artist-page:v1:';
  const run = async (key, load, onWait = () => {}) => {
    if (!redis) { onWait(ARTIST_ATTEMPT_SECONDS); return null; }
    const prefix = cachePrefix + key;
    const attemptKey = prefix + ':attempt';
    const lease = randomUUID();
    const leaseWait = async () => {
      try {
        const seconds = typeof redis.ttl === 'function' ? Number(await redis.ttl(attemptKey)) : ARTIST_ATTEMPT_SECONDS;
        onWait(seconds > 0 ? seconds : 1);
      } catch { onWait(ARTIST_ATTEMPT_SECONDS); }
    };
    const releaseDeniedLease = async () => {
      try {
        if (typeof redis.eval !== 'function') { await leaseWait(); return; }
        const released = await redis.eval("if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end", [attemptKey], [lease]);
        if (Number(released) !== 1) await leaseWait();
      } catch { await leaseWait(); }
    };
    try {
      const cached = await redis.get(prefix + ':data');
      if (cached && typeof cached === 'object') return cached;
      if (await redis.set(attemptKey, lease, { nx: true, ex: ARTIST_ATTEMPT_SECONDS }) !== 'OK') {
        // An identical request is already in flight: share its result instead
        // of reporting a pause. Short, bounded polling; no Spotify call here.
        for (let attempt = 0; attempt < pollTries; attempt++) {
          await new Promise(resolve => setTimeout(resolve, pollMs));
          const shared = await redis.get(prefix + ':data');
          if (shared && typeof shared === 'object') return shared;
        }
        await leaseWait();
        return null;
      }
      const reservation = await reserve();
      const allowed = reservation === true || reservation?.allowed === true;
      if (!allowed) {
        const seconds = Number(reservation?.retryAfter);
        onWait(Number.isFinite(seconds) && seconds > 0 ? seconds : ARTIST_ATTEMPT_SECONDS);
        // Atomic ownership check prevents releasing a newer request's lease.
        await releaseDeniedLease();
        return null;
      }
      const data = await load();
      if (data?.gateDenied === true) {
        onWait(data.retryAfter);
        await releaseDeniedLease();
        return null;
      }
      if (data !== null && data !== undefined) {
        try { await redis.set(prefix + ':data', data, { ex: ttl }); } catch (error) { console.warn('artist cache write:', error?.message); }
      } else await leaseWait();
      return data ?? null;
    } catch (error) {
      console.warn('artist remote unavailable:', error?.message);
      onWait(ARTIST_ATTEMPT_SECONDS);
      return null;
    }
  };
  // Read-only cache lookup: no lease, no budget, no Spotify.
  run.peek = async key => {
    if (!redis) return null;
    try { return await redis.get(cachePrefix + key + ':data') || null; } catch { return null; }
  };
  // Forward-only compare-and-set: advances only when this page starts at or
  // before the verified frontier, so stale or out-of-order requests are ignored.
  const COVERAGE_LUA = `
local cur = tonumber(redis.call('GET', KEYS[1]) or '0') or 0
local from = tonumber(ARGV[1])
local to = tonumber(ARGV[2])
if from <= cur and to > cur then
  redis.call('SET', KEYS[1], tostring(to), 'EX', tonumber(ARGV[3]))
  return to
end
return cur`;
  run.readCoverage = async (group, market, id) => {
    if (!redis) return null;
    try {
      const raw = await redis.get(coverageKey(group, market, id));
      if (raw === null || raw === undefined) return null;
      const value = Number(raw);
      return Number.isFinite(value) && value >= 0 ? value : null;
    } catch { return null; }
  };
  run.advanceCoverage = async (group, market, id, from, to) => {
    if (!redis || typeof redis.eval !== 'function' || !validOffset(from) || !(to === null || validOffset(to))) return false;
    const target = to === null ? COVERAGE_COMPLETE : to;
    try {
      await redis.eval(COVERAGE_LUA, [coverageKey(group, market, id)],
        [String(from), String(target), String(to === null ? COVERAGE_COMPLETE_SECONDS : COVERAGE_PARTIAL_SECONDS)]);
      return true;
    } catch (error) { console.warn('artist coverage write:', error?.message); return false; }
  };
  run.peekMany = async keys => {
    if (!redis || typeof redis.mget !== 'function') return null;
    try {
      const values = await redis.mget(...keys.map(key => cachePrefix + key + ':data'));
      return Array.isArray(values) && values.length === keys.length ? values : [];
    } catch { return []; }
  };
  return run;
}
