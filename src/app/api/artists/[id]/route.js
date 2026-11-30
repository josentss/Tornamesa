import { NextResponse } from 'next/server';
import { Redis } from '@upstash/redis';
import { Ratelimit } from '@upstash/ratelimit';
import { createSupabaseServer } from '@/lib/supabase-server';
import { spotifyFetch } from '@/lib/spotify';
import { readSpotifyCooldown } from '@/lib/spotifyQuota';
import { rateLimit, clientKey, rateLimitResponse } from '@/lib/rateLimit';
import { upsertAlbumsMapped } from '@/lib/albumResolve';
import { createArtistRemote, loadArtistPage, parseArtistRequest } from '@/lib/artistPage.mjs';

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
  const rl = await rateLimit(clientKey(request, 'artist-page'), { limit: 20, windowMs: 60_000, name: 'artist-page' });
  if (!rl.ok) return rateLimitResponse(rl.retryAfterSec);
  try {
    const supabase = createSupabaseServer();
    const db = {
      async getArtist(id) {
        const { data, error } = await supabase.from('artists').select('spotify_id,name,image_url,fetched_at').eq('spotify_id', id).maybeSingle();
        if (error) throw error;
        return data;
      },
      async updateArtist(row) {
        const { spotify_id, ...fields } = row;
        const { error } = await supabase.from('artists').update(fields).eq('spotify_id', spotify_id);
        if (error) throw error;
      },
      async getLocalAlbums(id, offset, limit) {
        const { data, error } = await supabase.from('album_artists')
          .select('album_id,album:albums(spotify_id,title,artist,cover_url)').eq('artist_id', id)
          .order('album_id').range(offset, offset + limit - 1);
        if (error) throw error;
        return (data || []).map(row => row.album).filter(Boolean);
      },
    };
    const client = getRedis();
    const remote = createArtistRemote({ redis: client, reserve: async () => {
      // The new feature has its own SMALL shared allowance in addition to
      // spotifyFetch's existing app-wide gate and Retry-After cooldown.
      if (!client) return { allowed: false, retryAfter: 30 };
      const cooldown = await readSpotifyCooldown();
      if (cooldown > 0) return { allowed: false, retryAfter: cooldown };
      if (!artistLimiter) artistLimiter = new Ratelimit({ redis: client,
        limiter: Ratelimit.slidingWindow(2, '30 s'), prefix: 'tornamesa:rl:artist-outbound-v1', analytics: false });
      const result = await artistLimiter.limit('shared');
      if (result.success && result.reason !== 'timeout') return { allowed: true };
      const resetSeconds = Math.ceil((Number(result.reset) - Date.now()) / 1000);
      return { allowed: false, retryAfter: result.reason === 'timeout' || !Number.isFinite(resetSeconds) ? 30 : Math.max(1, resetSeconds) };
    } });
    const configuredMarket = process.env.SPOTIFY_CATALOG_MARKET?.toUpperCase();
    const market = /^[A-Z]{2}$/.test(configuredMarket || '') ? configuredMarket : 'US';
    const result = await loadArtistPage({ db, remote, spotifyFetch, persistAlbums: upsertAlbumsMapped, market }, input);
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
