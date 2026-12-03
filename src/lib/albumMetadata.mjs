// Release metadata captured from Spotify responses that were already received.
// Never requests anything and never replaces a stored value with null.
const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/;
const ALBUM_TYPES = ['album', 'single', 'compilation'];
export const RELEASE_DATE = /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/;

const UPC = /^\d{8,14}$/;
const COVER = /^https:\/\/(?:i\.scdn\.co|mosaic\.scdn\.co|wrapped-images\.spotifycdn\.com)\//;

// Basic catalog row from a full Spotify album object. The embedded track page
// holds at most 50 tracks, so duration_ms is only summed when the list is whole;
// 0 means "unknown". A missing cover is omitted so an upsert cannot blank it.
export function albumRowFromSpotify(album) {
  if (!album?.id) return null;
  const page = album.tracks;
  const items = Array.isArray(page?.items) ? page.items : [];
  const complete = items.length > 0 && !page.next &&
    (!Number.isFinite(page.total) || items.length >= page.total);
  const cover = album.images?.[0]?.url;
  return {
    spotify_id: album.id,
    title: album.name || 'Unknown',
    artist: album.artists?.[0]?.name || 'Unknown',
    ...(cover ? { cover_url: cover } : {}),
    duration_ms: complete ? items.reduce((sum, t) => sum + (Number(t?.duration_ms) || 0), 0) : 0,
  };
}

// UPC only comes with full album objects, never with search or discography hits.
export function collectAlbumUpcs(rawAlbums) {
  const result = new Map();
  for (const album of Array.isArray(rawAlbums) ? rawAlbums : []) {
    const upc = album?.external_ids?.upc;
    if (typeof album?.id === 'string' && SPOTIFY_ID.test(album.id) && typeof upc === 'string' && UPC.test(upc)) {
      result.set(album.id, { id: album.id, upc });
    }
  }
  return [...result.values()];
}

export function collectAlbumMetadata(rawAlbums, now = Date.now()) {
  const result = new Map();
  for (const album of Array.isArray(rawAlbums) ? rawAlbums : []) {
    if (typeof album?.id !== 'string' || !SPOTIFY_ID.test(album.id)) continue;
    const fields = {};
    if (ALBUM_TYPES.includes(album.album_type)) fields.album_type = album.album_type;
    if (Number.isInteger(album.total_tracks) && album.total_tracks > 0 && album.total_tracks <= 10000) {
      fields.total_tracks = album.total_tracks;
    }
    if (typeof album.release_date === 'string' && RELEASE_DATE.test(album.release_date)) {
      fields.release_date = album.release_date;
    }
    // A cover link that arrives with any response refreshes the saved one for free.
    const cover = album.images?.[0]?.url;
    if (typeof cover === 'string' && COVER.test(cover)) fields.cover_url = cover;
    if (!Object.keys(fields).length) continue;
    fields.metadata_fetched_at = new Date(now).toISOString();
    result.set(album.id, { id: album.id, fields });
  }
  return [...result.values()];
}

// Returns false when any write failed, so callers never treat unsaved data as covered.
// Optional catalog enrichment: a failure (including the migration not being
// applied yet) must never break search, listens, lists or import.
export async function persistAlbumMetadata(supabase, rawAlbums) {
  const albums = collectAlbumMetadata(rawAlbums);
  const update = async ({ id, fields }) => {
    try {
      const { error } = await supabase.from('albums').update(fields).eq('spotify_id', id);
      if (error) throw error;
      return true;
    } catch (error) {
      console.warn('album metadata persistence:', error?.code || 'failed');
      return false;
    }
  };
  // Probe with one row so a missing column costs one failed write, not ten.
  if (!albums.length) return true;
  if (!(await update(albums[0]))) return false;
  let ok = true;
  for (let start = 1; start < albums.length; start += 10) {
    const results = await Promise.all(albums.slice(start, start + 10).map(update));
    if (results.includes(false)) ok = false;
  }
  // Written apart so that a missing upc column (R2 SQL not applied yet) cannot
  // take the rest of the metadata down with it, nor count as a failure.
  for (const { id, upc } of collectAlbumUpcs(rawAlbums)) {
    try {
      const { error } = await supabase.from('albums').update({ upc }).eq('spotify_id', id);
      if (error) break;
    } catch {
      break;
    }
  }
  return ok;
}
