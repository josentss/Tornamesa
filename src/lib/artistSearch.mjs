// Artist search: the saved catalog first, Spotify only when it is not enough.
// All external dependencies are injected.
import { ARTIST_ID, safeImage, SPOTIFY_TIMEOUT_MS } from './artistPage.mjs';

export const ARTIST_RESULTS = 6;
const SPOTIFY_LIMIT = 5;
const LOCAL_LIMIT = 20;
const FIELDS = 'spotify_id,name,image_url,album_artists(count)';
// Same 6 h freshness store as album search, under keys no album query can take.
const FRESH_PREFIX = '\u001fartist ';

export const normalizeName = value => String(value || '').normalize('NFD')
  .replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// Null for text that cannot be an artist name search (too short, a link, an ID).
export function artistQuery(value) {
  const text = String(value || '').replace(/\*/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (text.length < 2 || /open\.spotify\.com|^spotify:|^https?:/i.test(text) || ARTIST_ID.test(text)) return null;
  return text;
}

export function matchScore(query, name) {
  const q = normalizeName(query), n = normalizeName(name);
  if (n === q) return 3;
  if (n.startsWith(q)) return 2;
  if (n.includes(' ' + q)) return 1;
  return 0;
}

const likeText = value => value.replace(/[\\%_]/g, '\\$&');

const fromRow = row => ({ id: row.spotify_id, name: row.name, imageUrl: safeImage(row.image_url),
  albums: row.album_artists?.[0]?.count || 0 });

export async function searchSavedArtists(supabase, query) {
  const text = likeText(query);
  // Exact and prefix reads keep a short name from being crowded out.
  const patterns = [text, `${text}%`, ...(query.length >= 3 ? [`%${text}%`] : [])];
  const reads = await Promise.all(patterns.map(pattern =>
    supabase.from('artists').select(FIELDS).ilike('name', pattern).limit(LOCAL_LIMIT)));
  const byId = new Map();
  for (const { data, error } of reads) {
    if (error) throw error;
    for (const row of data || []) byId.set(row.spotify_id, fromRow(row));
  }
  // Homonyms: the one with more saved releases goes first.
  return [...byId.values()].sort((a, b) => matchScore(query, b.name) - matchScore(query, a.name) ||
    b.albums - a.albums || a.name.localeCompare(b.name));
}

async function savedByIds(supabase, ids) {
  if (!ids.length) return [];
  const { data, error } = await supabase.from('artists').select(FIELDS).in('spotify_id', ids);
  if (error) throw error;
  const byId = new Map((data || []).map(row => [row.spotify_id, fromRow(row)]));
  return ids.map(id => byId.get(id)).filter(Boolean);
}

export function artistsFromSpotify(payload) {
  const seen = new Set();
  return (Array.isArray(payload?.artists?.items) ? payload.artists.items : []).flatMap(item => {
    const name = typeof item?.name === 'string' ? item.name.trim() : '';
    if (!ARTIST_ID.test(item?.id || '') || !name || name.length > 500 || seen.has(item.id)) return [];
    seen.add(item.id);
    return [{ id: item.id, name,
      imageUrl: (Array.isArray(item.images) ? item.images : []).map(image => safeImage(image?.url)).find(Boolean) || null }];
  }).slice(0, SPOTIFY_LIMIT);
}

// An artist page only opens for a saved artist, so results are saved before
// being shown. Without a photo nothing already stored is touched.
async function saveArtists(supabase, artists, now) {
  const row = artist => ({ spotify_id: artist.id, name: artist.name });
  const withPhoto = artists.filter(a => a.imageUrl)
    .map(a => ({ ...row(a), image_url: a.imageUrl, fetched_at: new Date(now()).toISOString() }));
  const without = artists.filter(a => !a.imageUrl).map(row);
  for (const [rows, ignoreDuplicates] of [[withPhoto, false], [without, true]]) {
    if (!rows.length) continue;
    const { error } = await supabase.from('artists').upsert(rows, { onConflict: 'spotify_id', ignoreDuplicates });
    if (error) throw error;
  }
}

export async function searchArtists({ supabase, spotifyFetch, freshness, now = Date.now }, query) {
  const local = await searchSavedArtists(supabase, query);
  const wanted = normalizeName(query);
  // The artist is already here with a face: nothing to ask Spotify.
  const settled = local.some(a => normalizeName(a.name) === wanted && a.imageUrl);
  let remote = [];
  let failed = false;
  if (!settled) {
    try {
      const key = FRESH_PREFIX + query;
      const decision = await freshness.reserve(key);
      if (decision.fetchRemote) {
        // Medium priority: the album search sent at the same time goes first.
        const res = await spotifyFetch(`https://api.spotify.com/v1/search?type=artist&limit=${SPOTIFY_LIMIT}&q=${encodeURIComponent(query)}`,
          { signal: AbortSignal.timeout(SPOTIFY_TIMEOUT_MS), priority: 'medium' });
        if (!res.ok) throw new Error('Spotify artist search ' + res.status);
        const found = artistsFromSpotify(await res.json());
        await saveArtists(supabase, found, now);
        await freshness.confirm(decision, found.map(a => a.id));
        remote = found;
      } else {
        remote = await savedByIds(supabase, await freshness.recentIds(key));
      }
    } catch (error) {
      failed = true;
      console.warn('artist search:', error?.code || error?.message || 'failed');
    }
  }
  const exact = local.filter(a => normalizeName(a.name) === wanted);
  const byId = new Map();
  for (const artist of [...exact, ...remote, ...local]) {
    const seen = byId.get(artist.id);
    if (!seen) byId.set(artist.id, { id: artist.id, name: artist.name, imageUrl: artist.imageUrl });
    else if (!seen.imageUrl) seen.imageUrl = artist.imageUrl;
  }
  return { artists: [...byId.values()].slice(0, ARTIST_RESULTS), failed };
}
