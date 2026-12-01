import { persistAlbumMetadata } from './albumMetadata.mjs';

// Server-only catalog helper; accepts album-level credits from an actual Spotify
// response. Never reconstruct artist IDs from names or use a track's credits.
const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/;
const isId = value => typeof value === 'string' && SPOTIFY_ID.test(value);

export function collectArtistCredits(rawAlbums) {
  const result = new Map();
  for (const album of Array.isArray(rawAlbums) ? rawAlbums : []) {
    if (!isId(album?.id) || !Array.isArray(album.artists) ||
        !album.artists.length || album.artists.length > 100) continue;
    const artists = new Map();
    let valid = true;
    for (const artist of album.artists) {
      const name = typeof artist?.name === 'string' ? artist.name.trim() : '';
      if (!isId(artist?.id) || !name || name.length > 500) {
        valid = false;
        break;
      }
      if (!artists.has(artist.id)) artists.set(artist.id, { id: artist.id, name });
    }
    // Do not replace a valid existing relationship with an incomplete payload.
    if (valid && artists.size) result.set(album.id, { album_id: album.id, artists: [...artists.values()] });
  }
  return [...result.values()];
}

export async function persistArtistCredits(supabase, rawAlbums) {
  const albums = collectArtistCredits(rawAlbums);
  let saved = 0;
  let failed = 0;
  // One bounded SQL transaction per batch, no new Spotify API calls.
  // This is an additive index: failures must not break search, listens or import.
  for (let offset = 0; offset < albums.length; offset += 10) {
    const batch = albums.slice(offset, offset + 10);
    try {
      const { error } = await supabase.rpc('persist_album_artist_credits', { p_albums: batch });
      if (error) throw error;
      saved += batch.length;
    } catch (error) {
      failed += batch.length;
      console.warn('artist credit persistence:', error?.code || 'failed');
    }
  }
  const metadataOk = await persistAlbumMetadata(supabase, rawAlbums);
  return metadataOk === false ? { saved, failed, metadataFailed: true } : { saved, failed };
}
