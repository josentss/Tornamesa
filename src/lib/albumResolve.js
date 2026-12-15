import { createSupabaseServer } from '@/lib/supabase-server';
import { spotifyFetch } from '@/lib/spotify';
import { persistArtistCredits } from '@/lib/artistCredits.mjs';
import { albumRowFromSpotify } from '@/lib/albumMetadata.mjs';
import { normalizeText, searchTokens } from '@/lib/searchText.mjs';

// text helpers
// normalizeText lives in searchText.mjs (shared with the SQL normaliser); it is
// re-exported here so existing imports keep working.
export { normalizeText };

export function extractSpotifyAlbumId(q) {
  const s = String(q || '').trim();
  const fromUrl = s.match(
    /open\.spotify\.com\/(?:intl-[a-z]{2}\/)?album\/([a-zA-Z0-9]{22})/i
  );
  if (fromUrl) return fromUrl[1];
  if (/^[a-zA-Z0-9]{22}$/.test(s)) return s;
  return null;
}

const NOISE_RE =
  /\b(tribute|karaoke|performs|string quartet|piano tribute|lullaby|cover version|music box|8.?bit|vs\.?|vitamin string|molotov cocktail|done again|the karaoke channel|complete on ukulele)\b/i;

function sanitizeIlike(s) {
  return String(s || '')
    .replace(/%/g, '')
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

function clampSearchLimit(limit, fallback = 15) {
  const n = Math.floor(Number(limit));
  if (!Number.isFinite(n)) return fallback;
  if (n < 1) return 1;
  if (n > 50) return 50;
  return n;
}

// mappers
function mapSpotifyAlbum(album) {
  if (!album?.id) return null;
  return {
    id: album.id,
    title: album.name,
    artist: album.artists?.[0]?.name || 'Unknown',
    coverUrl: album.images?.[0]?.url || null,
    releaseDate: album.release_date
      ? String(album.release_date).split('-')[0]
      : 'N/A',
    spotifyLink: album.external_urls?.spotify || '',
  };
}

function mapDbRow(row) {
  if (!row?.spotify_id) return null;
  return {
    id: row.spotify_id,
    title: row.title,
    artist: row.artist || 'Unknown',
    coverUrl: row.cover_url || null,
    releaseDate: row.release_date ? String(row.release_date).split('-')[0] : 'N/A',
    spotifyLink: `https://open.spotify.com/album/${row.spotify_id}`,
    source: 'db',
  };
}

// scoring - no dupe
export function scoreLocalMatch(query, row) {
  const q = normalizeText(query);
  const title = normalizeText(row.title);
  const artist = normalizeText(row.artist);

  // "tribute", "karaoke"... only sink a result when the person did not ask for it.
  if (!NOISE_RE.test(String(query || '')) &&
      (NOISE_RE.test(row.title || '') || NOISE_RE.test(row.artist || ''))) {
    return -50;
  }

  let score = 0;

  if (artist === q) score += 100;
  else if (artist.startsWith(q + ' ') || artist.startsWith(q)) score += 55;
  else if (q.length >= 3 && artist.includes(q)) score += 22;

  if (title === q) score += 70;
  else if (title.startsWith(q)) score += 35;
  else if (q.length >= 3 && title.includes(q)) score += 15;

  const tokens = q.split(' ').filter((t) => t.length > 1);
  for (const t of tokens) {
    if (artist === t || artist.startsWith(t + ' ')) score += 12;
    else if (artist.includes(t)) score += 3;
    if (title.includes(t)) score += 4;
  }

  // "artist title" or "title artist" typed in full is the strongest signal; a
  // query whose every word is covered by the pair beats a single-word overlap.
  if (tokens.length > 1) {
    const pair = `${artist} ${title}`;
    const reversed = `${title} ${artist}`;
    if (pair === q || reversed === q) score += 120;
    else if (tokens.every((t) => pair.includes(t))) score += 30;
  }

  if (artist.split(' ').length > 6 && !artist.startsWith(q)) score -= 15;

  return score;
}

export function albumDedupeKey(a) {
  return `${normalizeText(a.title)}|${normalizeText(a.artist)}`;
}

export function dedupeAlbums(list) {
  const byId = new Set();
  const byKey = new Set();
  const out = [];
  for (const a of list || []) {
    if (!a?.id || byId.has(a.id)) continue;
    const key = albumDedupeKey(a);
    if (byKey.has(key)) continue;
    byId.add(a.id);
    byKey.add(key);
    out.push(a);
  }
  return out;
}

// upserts
// A search hit is BASIC metadata. Never overwrite an existing complete row
// (especially duration_ms) with the placeholder zero from search results.
export async function upsertAlbumsMapped(mappedAlbums, rawAlbums = []) {
  const rows = [...new Map(
    (mappedAlbums || [])
      .filter((m) => /^[a-zA-Z0-9]{22}$/.test(m?.id || ''))
      .map((m) => [m.id, {
        spotify_id: m.id,
        title: m.title || 'Unknown',
        artist: m.artist || 'Unknown',
        cover_url: m.coverUrl || null,
        duration_ms: 0,
      }])
  ).values()];
  if (!rows.length) return;
  const supabase = createSupabaseServer();
  const { error } = await supabase.from('albums').upsert(rows, {
    onConflict: 'spotify_id',
    ignoreDuplicates: true,
  });
  if (error) throw error;
  return await persistArtistCredits(supabase, rawAlbums);
}

export async function upsertAlbumMapped(mapped) {
  return upsertAlbumsMapped([mapped]);
}

// Partial tracklists still carry authoritative album-level artist credits.
export async function upsertAlbumBasicFromSpotify(albumData) {
  const mapped = mapSpotifyAlbum(albumData);
  if (mapped) await upsertAlbumsMapped([mapped], [albumData]);
}

// The only path that writes a full Spotify album into the catalog.
export async function upsertAlbumFromSpotify(albumData) {
  const row = albumRowFromSpotify(albumData);
  if (!row) return null;
  const supabase = createSupabaseServer();
  const { data: existing, error: readError } = await supabase
    .from('albums')
    .select('duration_ms, cover_url')
    .eq('spotify_id', row.spotify_id)
    .maybeSingle();
  if (readError) throw readError;

  if (!row.duration_ms) row.duration_ms = existing?.duration_ms || 0;
  const { error } = await supabase.from('albums').upsert(row, { onConflict: 'spotify_id' });
  if (error) throw error;
  await persistArtistCredits(supabase, [albumData]);
  return {
    spotify_id: row.spotify_id,
    title: row.title,
    artist: row.artist,
    cover_url: row.cover_url || existing?.cover_url || null,
  };
}

// resolve por id
export async function fetchSpotifyAlbumById(id) {
  try {
    const res = await spotifyFetch(
      `https://api.spotify.com/v1/albums/${encodeURIComponent(id)}`
    );
    if (!res.ok) return null;
    return res.json();
  } catch (e) {
    console.warn('fetchSpotifyAlbumById:', e.message);
    return null;
  }
}

export async function getAlbumByIdResolved(id, { allowSpotify = true } = {}) {
  if (!id) return null;
  try {
    const supabase = createSupabaseServer();
    const { data: existing } = await supabase
      .from('albums')
      .select('spotify_id, title, artist, cover_url, duration_ms')
      .eq('spotify_id', id)
      .maybeSingle();

    if (existing) return mapDbRow(existing);
    if (!allowSpotify) return null;

    const raw = await fetchSpotifyAlbumById(id);
    if (!raw) return null;

    await upsertAlbumFromSpotify(raw);
    return mapSpotifyAlbum(raw);
  } catch (e) {
    console.warn('getAlbumByIdResolved:', e.message);
    return null;
  }
}

// local search
const LOCAL_ALBUM_COLUMNS = 'spotify_id, title, artist, cover_url, release_date';
// PostgREST / Postgres codes for "function not found": the code can be deployed
// before the migration, in which case search degrades instead of failing.
const RPC_MISSING = new Set(['PGRST202', '42883']);

// Every word of the query must appear in "title artist"; accents, case and
// punctuation are ignored (see search_albums_local in the migration).
async function fetchLocalCandidates(supabase, tokens, pool) {
  const { data, error } = await supabase.rpc('search_albums_local', {
    p_tokens: tokens,
    p_limit: pool,
  });
  if (!error) return data || [];
  if (!RPC_MISSING.has(error.code)) throw error;

  // Before the migration: the whole phrase must sit inside one column. Tokens
  // are normalised (letters and digits only), so the filter cannot be broken
  // by parentheses, commas or quotes typed by the user.
  const phrase = tokens.join(' ');
  const fallback = await supabase
    .from('albums')
    .select(LOCAL_ALBUM_COLUMNS)
    .or(`title.ilike.%${phrase}%,artist.ilike.%${phrase}%`)
    .limit(pool);
  if (fallback.error) throw fallback.error;
  return fallback.data || [];
}

export async function searchLocalAlbums(query, limit = 15) {
  const tokens = searchTokens(query);
  if (!tokens.length) return [];

  const take = clampSearchLimit(limit, 15);
  const q = tokens.join(' ');

  try {
    const supabase = createSupabaseServer();
    const rows = await fetchLocalCandidates(supabase, tokens, Math.max(take * 4, 80));

    const minScore = q.length <= 3 ? 5 : 8;

    return rows
      .map((row) => ({
        album: mapDbRow(row),
        score: scoreLocalMatch(query, row),
      }))
      .filter((x) => x.album && x.score >= minScore)
      .sort((a, b) => b.score - a.score)
      .slice(0, take)
      .map((x) => ({ ...x.album, _score: x.score }));
  } catch (e) {
    console.warn('searchLocalAlbums:', e.message);
    return [];
  }
}

export async function searchLocalByTitleArtist(title, artist, limit = 15) {
  const t = sanitizeIlike(title);
  const a = sanitizeIlike(artist);
  if (t.length < 1 && a.length < 1) return [];

  const take = clampSearchLimit(limit, 15);

  try {
    const supabase = createSupabaseServer();

    if (t.length >= 2 && a.length >= 2) {
      const { data, error } = await supabase
        .from('albums')
        .select('spotify_id, title, artist, cover_url')
        .ilike('title', `%${t}%`)
        .ilike('artist', `%${a}%`)
        .limit(take);

      if (!error && data?.length) {
        return data.map(mapDbRow).filter(Boolean);
      }
    }

    if (t.length >= 2) {
      const { data, error } = await supabase
        .from('albums')
        .select('spotify_id, title, artist, cover_url')
        .ilike('title', `%${t}%`)
        .limit(take);

      if (!error && data?.length) {
        return data.map(mapDbRow).filter(Boolean);
      }
    }

    if (a.length >= 2) {
      const { data, error } = await supabase
        .from('albums')
        .select('spotify_id, title, artist, cover_url')
        .ilike('artist', `%${a}%`)
        .limit(take);

      if (!error && data?.length) {
        return data.map(mapDbRow).filter(Boolean);
      }
    }

    return [];
  } catch (e) {
    console.warn('searchLocalByTitleArtist:', e.message);
    return [];
  }
}

/**
 * Retrieve the last remote search hits without hitting Spotify again.
 * Ordered IDs are short-lived; catalog rows are loaded locally.
 */
export async function getLocalAlbumsByIds(ids) {
  const safe = [...new Set((ids || []).filter((id) => /^[A-Za-z0-9]{22}$/.test(id)))].slice(0, 10);
  if (!safe.length) return [];
  try {
    const supabase = createSupabaseServer();
    const { data, error } = await supabase.from('albums')
      .select('spotify_id, title, artist, cover_url')
      .in('spotify_id', safe);
    if (error) throw error;
    const byId = new Map((data || []).map((album) => [album.spotify_id, album]));
    return safe.map((id) => mapDbRow(byId.get(id))).filter(Boolean);
  } catch (e) {
    console.warn('getLocalAlbumsByIds:', e.message);
    return [];
  }
}

// spotify search
export async function searchSpotifyAlbums(query, limit = 15, { strictPersistence = false } = {}) {
  const q = String(query || '').trim();
  if (q.length < 1) return [];

  // Development Mode supports at most 10 results per search request.
  const take = Math.min(10, clampSearchLimit(limit, 10));

  const url =
    `https://api.spotify.com/v1/search?type=album&limit=${take}&q=${encodeURIComponent(q)}`;

  const res = await spotifyFetch(url);

  if (res.status === 429) {
    const err = new Error('Spotify rate limit (search)');
    err.status = 429;
    throw err;
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err = new Error(
      `Spotify search ${res.status}: ${text.slice(0, 300)} | url=${url}`
    );
    err.status = res.status;
    throw err;
  }

  const data = await res.json();
  const rawItems = data?.albums?.items;
  if (!Array.isArray(rawItems)) return [];

  const items = rawItems.filter((a) => a && a.id);

  const mapped = items
    .map((album) => {
      const m = mapSpotifyAlbum(album);
      if (!m) return null;
      const blob = `${m.title} ${m.artist}`;
      return { ...m, _noise: NOISE_RE.test(blob) };
    })
    .filter(Boolean)
    .sort((a, b) => Number(a._noise) - Number(b._noise));

  // Persist before returning: unawaited writes may never finish on Vercel.
  try {
    await upsertAlbumsMapped(mapped.map(({ _noise, ...m }) => m), items);
  } catch (e) {
    // Search can still return results, but Import Commit verifies each ID
    // exists locally, and will never fetch an unpersisted ID on commit.
    console.warn('Spotify search catalog persistence:', e.message);
    if (strictPersistence) throw e;
  }

  return mapped
    .map(({ _noise, ...rest }) => rest)
    .slice(0, take);
}
