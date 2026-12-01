import { byNewest } from './artistOrder.mjs';

// Shared pure presentation helpers for the artist discography. Each filter owns
// its loaded releases and two independent cursors: Supabase and Spotify.
export const PREVIEW_SIZE = 5;
export const SECTIONS = [
  { group: 'album', slug: 'albums', label: 'Albums' },
  { group: 'single', slug: 'singles', label: 'Singles & EPs' },
];
// Longer waits are shown to the person instead of absorbed.
export const SILENT_WAIT_SECONDS = 60;
// Bounds for one visit: no unlimited pagination or retry loops.
export const MAX_SPOTIFY_PAGES = { preview: 3, all: 20 };
export const MAX_LOCAL_PAGES = 20;
export const MAX_WAITS = 5;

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
  const albums = [...byId.values()].sort(byNewest);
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

// What to load next on its own. Saved pages come first. The preview needs one
// confirmed Spotify page (more only while it has under five releases); the full
// listing continues to the end. `pages` counts requests made in this visit.
export function nextAutoRequest(shelf, mode, pages = { local: 0, spotify: 0 }) {
  if (!shelf?.loaded) return { source: 'local', offset: 0 };
  if (mode === 'all' && shelf.localNext != null && pages.local < MAX_LOCAL_PAGES) {
    return { source: 'local', offset: shelf.localNext };
  }
  if (shelf.remoteNext == null || pages.spotify >= MAX_SPOTIFY_PAGES[mode]) return null;
  if (mode === 'preview' && shelf.remoteNext !== 0 && shelf.albums.length >= PREVIEW_SIZE) return null;
  return { source: 'spotify', offset: shelf.remoteNext };
}

// The title is a link when the listing holds something the preview does not.
export function hasMoreReleases(shelf, busy) {
  if (shelf.albums.length > PREVIEW_SIZE || shelf.localNext != null) return true;
  return !busy && shelf.loaded && shelf.remoteNext != null;
}

// Short waits are absorbed a few times; long or repeated ones stop the visit.
export function waitSeconds(retryAfter, waits) {
  const seconds = Math.max(1, Math.ceil(Number(retryAfter) || 30));
  return seconds <= SILENT_WAIT_SECONDS && waits < MAX_WAITS ? seconds : null;
}

export function releaseSubtitle(album) {
  const year = album.releaseDate?.slice(0, 4);
  const kind = album.albumType === 'album' ? 'Album' : album.albumType === 'single' ? 'Single / EP' : null;
  const tracks = Number.isInteger(album.totalTracks) && album.totalTracks > 0
    ? `${album.totalTracks} ${album.totalTracks === 1 ? 'track' : 'tracks'}` : null;
  return [year, kind, tracks].filter(Boolean).join(' · ');
}
