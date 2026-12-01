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
// The count is shared by every section of one artist during a visit (see
// visitState), so preview and full listing never double the allowance.
export const MAX_SPOTIFY_PAGES = { preview: 2, all: 20 };
export const MAX_AUTO_RESUMES = 6;
export const MAX_ERROR_RESUMES = 2;
export const MAX_RESUME_SECONDS = 120;
export const VISIT_MS = 10 * 60 * 1000;
export const MANUAL_EXTRA_PAGES = 10;
export const MAX_LOCAL_PAGES = 20;
export const MAX_WAITS = 2;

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

// Saved pages come first. Each load cycle discovers at most two remote pages;
// the existing Load more control resumes an incomplete full listing. Empty
// filtered remote pages still advance the original Spotify cursor.
export function nextAutoRequest(shelf, mode, pages = { local: 0, spotify: 0 }) {
  if (!shelf?.loaded) return { source: 'local', offset: 0 };
  if (mode === 'all' && shelf.localNext != null) {
    return pages.local < MAX_LOCAL_PAGES ? { source: 'local', offset: shelf.localNext } : null;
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

// A foreground load may only wait for a genuinely short denial. Long quota
// pauses return control to the user and keep all saved releases visible.
export function foregroundRetryDelay(retryAfter, attempts) {
  const seconds = Number(retryAfter);
  return Number.isFinite(seconds) && seconds > 0 && seconds <= 2 && attempts === 0
    ? Math.ceil(seconds) : null;
}

// One deferred retry is allowed per load cycle; never leave the foreground
// busy during a quota pause, and do not schedule a long upstream cooldown.
export function deferredRetryDelay(retryAfter, allowed) {
  const seconds = Number(retryAfter);
  return allowed && Number.isFinite(seconds) && seconds > 0 && seconds <= 30
    ? Math.ceil(seconds) : null;
}

// A quota pause is not an error: resume by itself when the announced wait is
// over (never sooner than 2 s or later than 2 min), a bounded number of times.
export function autoResumeDelay(retryAfter, resumes, max = MAX_AUTO_RESUMES) {
  if (resumes >= max) return null;
  const seconds = Math.ceil(Number(retryAfter));
  return Math.min(MAX_RESUME_SECONDS, Math.max(2, Number.isFinite(seconds) && seconds > 0 ? seconds : 15));
}

// Per-artist allowance for one visit, shared by preview and full listing.
export function visitState(visits, id, now = Date.now()) {
  let entry = visits.get(id);
  if (!entry || now - entry.at > VISIT_MS) {
    entry = { spotify: 0, groups: { album: 0, single: 0 }, resumes: { album: 0, single: 0 }, at: now };
    if (visits.size >= 50) visits.delete(visits.keys().next().value);
  }
  visits.set(id, entry);
  return entry;
}

// Pages the allowance counts for a mode: a preview is capped per section, so
// Albums cannot use up the pages Singles needs; the full listing is capped
// for the whole artist.
export const pagesUsed = (entry, mode, group) => (mode === 'all' ? entry.spotify : entry.groups[group] || 0);

export function recordSpotifyPage(entry, group) {
  entry.spotify++;
  entry.groups[group] = (entry.groups[group] || 0) + 1;
}

// "Load more" is the person's own request: it grants a few more pages.
export function grantManualPages(entry, group) {
  entry.spotify = Math.max(0, entry.spotify - MANUAL_EXTRA_PAGES);
  if (group) { entry.groups[group] = 0; entry.resumes[group] = 0; }
}

export function releaseSubtitle(album) {
  const year = album.releaseDate?.slice(0, 4);
  const kind = album.albumType === 'album' ? 'Album' : album.albumType === 'single' ? 'Single / EP' : null;
  const tracks = Number.isInteger(album.totalTracks) && album.totalTracks > 0
    ? `${album.totalTracks} ${album.totalTracks === 1 ? 'track' : 'tracks'}` : null;
  return [year, kind, tracks].filter(Boolean).join(' · ');
}
