export const MAX_TRACKLIST_RETRIES = 12;

// Basic album details were returned only because Spotify could not be asked
// right now (quota pause, timeout): the tracklist is expected to arrive later.
export function isTracklistPaused(album) {
  return album?.metadataStatus === 'basic'
    && Number.isFinite(Number(album?.retryAfter))
    && !(Array.isArray(album?.tracks) && album.tracks.length > 0);
}

// Seconds to wait before asking again: the announced pause, never sooner than
// 3 s nor later than 30 s, a bounded number of times (12 tries cover several
// minutes of a busy quota window). null = stop retrying.
export function tracklistRetryDelay(retryAfter, attempt) {
  if (attempt >= MAX_TRACKLIST_RETRIES) return null;
  const seconds = Math.ceil(Number(retryAfter));
  return Math.min(30, Math.max(3, Number.isFinite(seconds) && seconds > 0 ? seconds : 5));
}

// Extra random seconds so several album pages opened together do not all ask
// again at the same instant and fight for the same budget.
export function tracklistRetryJitter(seconds, random = Math.random) {
  return random() * Math.max(2, seconds * 0.5);
}
