// Pure server-side orchestration; all external dependencies are injected for tests.
export const ARTIST_ID = /^[A-Za-z0-9]{22}$/;
export const PAGE_SIZE = 10;
export const MAX_OFFSET = 990;
export const ARTIST_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const IMAGE_HOSTS = new Set(['i.scdn.co', 'mosaic.scdn.co', 'wrapped-images.spotifycdn.com']);

export function parseArtistRequest(id, params) {
  const rawOffset = params.get('offset') ?? '0';
  const source = params.get('source') ?? 'spotify';
  if (!ARTIST_ID.test(id || '') || !/^\d{1,3}$/.test(rawOffset) || !['spotify', 'local'].includes(source)) return null;
  const offset = Number(rawOffset);
  return offset <= MAX_OFFSET && offset % PAGE_SIZE === 0 ? { id, offset, source } : null;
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
  return Number.isFinite(at) && at <= now && now - at < ARTIST_TTL_MS;
}

const artistDto = row => ({ id: row.spotify_id, name: row.name, imageUrl: safeImage(row.image_url),
  spotifyUrl: `https://open.spotify.com/artist/${row.spotify_id}` });

const albumDto = row => ({ id: row.spotify_id, title: row.title, artist: row.artist || 'Unknown artist',
  coverUrl: safeImage(row.cover_url), spotifyUrl: `https://open.spotify.com/album/${row.spotify_id}` });

export function normalizeArtistAlbums(payload, offset, artistId) {
  if (!Array.isArray(payload?.items) || payload.items.length > PAGE_SIZE) return null;
  const seen = new Set();
  const rawAlbums = payload.items.filter(album => {
    if (typeof album?.id !== 'string' || !ARTIST_ID.test(album.id) || !validName(album.name) || seen.has(album.id) ||
        !Array.isArray(album.artists) || !album.artists.some(artist => artist?.id === artistId)) return false;
    seen.add(album.id);
    return true;
  });
  const albums = rawAlbums.map(album => ({ id: album.id, title: album.name, artist: validName(album.artists[0]?.name) ? album.artists[0].name : 'Unknown artist',
    coverUrl: safeImage(album.images?.[0]?.url), spotifyUrl: `https://open.spotify.com/album/${album.id}` }));
  // Never follow a URL from Spotify. The next request is reconstructed from a bounded offset.
  const nextOffset = typeof payload.next === 'string' && payload.next && offset < MAX_OFFSET ? offset + PAGE_SIZE : null;
  return { albums, rawAlbums, nextOffset };
}

export async function loadArtistPage({ db, remote, spotifyFetch, persistAlbums, now = Date.now, market = 'US' }, request) {
  const { id, offset, source } = request;
  const stored = await db.getArtist(id);
  // Unknown IDs cannot be used as a public proxy to enumerate Spotify.
  if (!stored) return null;
  let artist = artistDto(stored);
  let metadataStale = !isArtistFresh(stored, now());
  if (source === 'spotify' && offset === 0 && metadataStale) {
    const fresh = await remote(`profile:${id}`, async () => {
      const res = await spotifyFetch(`https://api.spotify.com/v1/artists/${id}`);
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.id !== id || !validName(data.name) || !Array.isArray(data.images)) return null;
      return { spotify_id: id, name: data.name.trim(), image_url: safeImage(data.images[0]?.url), fetched_at: new Date(now()).toISOString() };
    });
    if (fresh && fresh.spotify_id === id && validName(fresh.name) && isArtistFresh(fresh, now())) {
      artist = artistDto(fresh);
      metadataStale = false;
      try { await db.updateArtist(fresh); } catch (error) { console.warn('artist metadata persistence:', error?.code || 'failed'); }
    }
  }
  if (source === 'spotify') {
    const page = await remote(`albums:${market}:${id}:${offset}`, async () => {
      const res = await spotifyFetch(`https://api.spotify.com/v1/artists/${id}/albums?include_groups=album,single&market=${market}&limit=${PAGE_SIZE}&offset=${offset}`);
      if (!res.ok) return null;
      const result = normalizeArtistAlbums(await res.json(), offset, id);
      if (!result) return null;
      // Reuse this already-requested page for A2. Never fetch album details here.
      if (result.rawAlbums.length) {
        try { await persistAlbums(result.albums, result.rawAlbums); } catch (error) { console.warn('artist album persistence:', error?.code || 'failed'); }
      }
      return { albums: result.albums, nextOffset: result.nextOffset };
    });
    if (page && Array.isArray(page.albums)) return { artist, metadataStale, albums: page.albums,
      source: 'spotify', market, offset, nextOffset: page.nextOffset, limited: false };
  }
  // Remote and local offsets are different sequences: restart local pagination
  // at zero when a remote page fails, rather than skipping unrelated entries.
  const localOffset = source === 'local' ? offset : 0;
  const rows = await db.getLocalAlbums(id, localOffset, PAGE_SIZE + 1);
  return { artist, metadataStale, albums: rows.slice(0, PAGE_SIZE).map(albumDto), source: 'local', offset: localOffset,
    nextOffset: rows.length > PAGE_SIZE && localOffset < MAX_OFFSET ? localOffset + PAGE_SIZE : null,
    limited: true };
}

// Shared cache + attempt throttle. No Redis = no new artist remote calls.
// Cache hits don't consume the artist-specific budget or the Spotify budget.
export function createArtistRemote({ redis, reserve, ttl = 3600 }) {
  return async (key, load) => {
    if (!redis) return null;
    const prefix = 'tornamesa:spotify:artist-page:v1:' + key;
    try {
      const cached = await redis.get(prefix + ':data');
      if (cached && typeof cached === 'object') return cached;
      if (await redis.set(prefix + ':attempt', '1', { nx: true, ex: 60 }) !== 'OK') return null;
      if (!await reserve()) return null;
      const data = await load();
      if (data !== null && data !== undefined) {
        try { await redis.set(prefix + ':data', data, { ex: ttl }); } catch (error) { console.warn('artist cache write:', error?.message); }
      }
      return data ?? null;
    } catch (error) {
      console.warn('artist remote unavailable:', error?.message);
      return null;
    }
  };
}
