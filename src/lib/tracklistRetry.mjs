export const MAX_TRACKLIST_RETRIES = 5;

// Basic album details were returned only because Spotify could not be asked
// right now (quota pause, timeout): the tracklist is expected to arrive later.
export function isTracklistPaused(album) {
  return album?.metadataStatus === 'basic'
    && Number.isFinite(Number(album?.retryAfter))
    && !(Array.isArray(album?.tracks) && album.tracks.length > 0);
}

// Seconds to wait before asking again: the announced pause, never sooner than
// 2 s nor later than 20 s, a bounded number of times. null = stop retrying.
export function tracklistRetryDelay(retryAfter, attempt) {
  if (attempt >= MAX_TRACKLIST_RETRIES) return null;
  const seconds = Math.ceil(Number(retryAfter));
  return Math.min(20, Math.max(2, Number.isFinite(seconds) && seconds > 0 ? seconds : 5));
}
