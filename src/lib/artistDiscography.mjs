// Shared pure presentation helpers for the artist discography. Each filter owns
// its loaded releases and two independent cursors: Supabase and Spotify.
export const RENDER_BUFFER = 10;

export const emptyShelf = () => ({ albums: [], unverified: [], localNext: null, remoteNext: 0, loaded: false });

// A failed remote request never removes releases or moves a cursor.
export function mergeReleasePage(shelf, result) {
  if (!shelf || !result) return shelf;
  if (result.source === 'spotify' && result.limited) {
    const unverified = !shelf.albums.length && result.unverified?.length ? result.unverified : shelf.unverified;
    return { ...shelf, unverified, loaded: true };
  }
  const byId = new Map(shelf.albums.map(album => [album.id, album]));
  for (const album of result.albums || []) {
    const known = byId.get(album.id);
    // Fill gaps without replacing valid values with null.
    byId.set(album.id, known
      ? { ...known, ...Object.fromEntries(Object.entries(album).filter(([, value]) => value != null)) }
      : album);
  }
  const albums = [...byId.values()].sort((a, b) => (b.releaseDate || '').localeCompare(a.releaseDate || ''));
  const local = result.source === 'local';
  return {
    albums,
    unverified: albums.length ? [] : shelf.unverified,
    localNext: local ? result.nextOffset : shelf.localNext,
    // A later local page must not rewind a cursor that Spotify already advanced.
    remoteNext: local ? (result.offset === 0 ? result.remoteNextOffset ?? null : shelf.remoteNext) : result.nextOffset,
    loaded: true,
  };
}

// Saved pages come first; Spotify only once they are exhausted.
export function nextReleaseRequest(shelf) {
  if (!shelf?.loaded) return { source: 'local', offset: 0 };
  if (shelf.localNext != null) return { source: 'local', offset: shelf.localNext };
  if (shelf.remoteNext != null) return { source: 'spotify', offset: shelf.remoteNext };
  return null;
}

// Supabase only holds releases someone already touched, so a first visit
// completes it with one Spotify page unless that page is cached or Supabase
// already fills a whole page.
export function needsRemoteSync(result) {
  return result?.source === 'local' && result.offset === 0 && !result.remoteCached &&
    result.nextOffset == null && result.albums.length < 10;
}

// Slots outside this window stay as empty placeholders of the same width.
export function renderWindow(firstVisible, total, buffer = RENDER_BUFFER, visible = 5) {
  const first = Math.max(0, Math.min(firstVisible, Math.max(0, total - 1)));
  return { start: Math.max(0, first - buffer), end: Math.min(total, first + visible + buffer) };
}

export function releaseSubtitle(album) {
  const year = album.releaseDate?.slice(0, 4);
  const kind = album.albumType === 'album' ? 'Album' : album.albumType === 'single' ? 'Single / EP' : null;
  const tracks = Number.isInteger(album.totalTracks) && album.totalTracks > 0
    ? `${album.totalTracks} ${album.totalTracks === 1 ? 'track' : 'tracks'}` : null;
  return [year, kind, tracks].filter(Boolean).join(' · ');
}
