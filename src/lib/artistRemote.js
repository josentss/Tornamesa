// The one shared, cached and budgeted door to Spotify for artist data, used by
// the artist page and by the top artists flyers.
import { Redis } from '@upstash/redis';
import { Ratelimit } from '@upstash/ratelimit';
import { readSpotifyCooldown, artistCallBudget } from '@/lib/spotifyQuota';
import { createArtistRemote, RELEASE_CACHE_SECONDS, ARTIST_CALLS_PER_30S } from '@/lib/artistPage.mjs';

let redis;
let artistLimiter;
function getRedis() {
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) return null;
  try {
    if (!redis) redis = Redis.fromEnv();
    return redis;
  } catch { return null; }
}

export function sharedArtistRemote() {
  const client = getRedis();
  return createArtistRemote({ redis: client, ttl: RELEASE_CACHE_SECONDS, pollMs: 400, pollTries: 8, reserve: async () => {
    // A SMALL shared allowance in addition to spotifyFetch's existing
    // app-wide gate and Retry-After cooldown.
    if (!client) return { allowed: false, retryAfter: 30 };
    const cooldown = await readSpotifyCooldown();
    if (cooldown > 0) return { allowed: false, retryAfter: cooldown };
    if (!artistLimiter) artistLimiter = new Ratelimit({ redis: client,
      limiter: Ratelimit.slidingWindow(artistCallBudget(ARTIST_CALLS_PER_30S), '30 s'), prefix: 'tornamesa:rl:artist-outbound-v2', analytics: false });
    const result = await artistLimiter.limit('shared');
    if (result.success && result.reason !== 'timeout') return { allowed: true };
    const resetSeconds = Math.ceil((Number(result.reset) - Date.now()) / 1000);
    return { allowed: false, retryAfter: result.reason === 'timeout' || !Number.isFinite(resetSeconds) ? 30 : Math.max(1, resetSeconds) };
  } });
}
