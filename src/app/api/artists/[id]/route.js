import { NextResponse } from 'next/server';
import { Redis } from '@upstash/redis';
import { Ratelimit } from '@upstash/ratelimit';
import { createSupabaseServer } from '@/lib/supabase-server';
import { spotifyFetch } from '@/lib/spotify';
import { readSpotifyCooldown, artistCallBudget } from '@/lib/spotifyQuota';
import { rateLimit, clientKey, rateLimitResponse } from '@/lib/rateLimit';
import { upsertAlbumsMapped } from '@/lib/albumResolve';
import { createArtistRemote, loadArtistPage, parseArtistRequest, RELEASE_CACHE_SECONDS, ARTIST_CALLS_PER_30S } from '@/lib/artistPage.mjs';
import { createArtistDb } from '@/lib/artistCatalog.mjs';
import { withDurableCoverage } from '@/lib/artistCoverageStore.mjs';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;
let redis;
let artistLimiter;
function getRedis() {
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) return null;
  try {
    if (!redis) redis = Redis.fromEnv();
    return redis;
  } catch { return null; }
}

export async function GET(request, { params }) {
  const input = parseArtistRequest(params.id, new URL(request.url).searchParams);
  if (!input) return NextResponse.json({ error: 'Invalid artist or page' }, { status: 400 });
  const rl = await rateLimit(clientKey(request, 'artist-page'), { limit: 90, windowMs: 60_000, name: 'artist-page-v2' });
  if (!rl.ok) return rateLimitResponse(rl.retryAfterSec);
  try {
    const supabase = createSupabaseServer();
    const db = createArtistDb(supabase);
    const client = getRedis();
    const remote = createArtistRemote({ redis: client, ttl: RELEASE_CACHE_SECONDS, pollMs: 400, pollTries: 8, reserve: async () => {
      // The new feature has its own SMALL shared allowance in addition to
      // spotifyFetch's existing app-wide gate and Retry-After cooldown.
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
    const configuredMarket = process.env.SPOTIFY_CATALOG_MARKET?.toUpperCase();
    const market = /^[A-Z]{2}$/.test(configuredMarket || '') ? configuredMarket : 'US';
    const result = await loadArtistPage({ db, remote: withDurableCoverage(remote, supabase), spotifyFetch, persistAlbums: upsertAlbumsMapped, market }, input);
    if (!result) return NextResponse.json({ error: 'Artist not found in Tornamesa' }, { status: 404 });
    // A longer app-wide Spotify cooldown wins over the local attempt delay.
    if (result.limited && input.source === 'spotify') {
      try { result.retryAfter = Math.max(result.retryAfter || 30, await readSpotifyCooldown()); } catch {}
    }
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.warn('artist page:', error?.code || 'failed');
    return NextResponse.json({ error: 'Artist information is temporarily unavailable' }, { status: 503 });
  }
}
