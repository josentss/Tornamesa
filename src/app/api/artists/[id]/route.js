import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase-server';
import { spotifyFetch } from '@/lib/spotify';
import { readSpotifyCooldown } from '@/lib/spotifyQuota';
import { sharedArtistRemote } from '@/lib/artistRemote';
import { rateLimit, clientKey, rateLimitResponse } from '@/lib/rateLimit';
import { upsertAlbumsMapped } from '@/lib/albumResolve';
import { loadArtistPage, parseArtistRequest } from '@/lib/artistPage.mjs';
import { createArtistDb } from '@/lib/artistCatalog.mjs';
import { withDurableCoverage } from '@/lib/artistCoverageStore.mjs';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;
export async function GET(request, { params }) {
  const input = parseArtistRequest((await params).id, new URL(request.url).searchParams);
  if (!input) return NextResponse.json({ error: 'Invalid artist or page' }, { status: 400 });
  const rl = await rateLimit(clientKey(request, 'artist-page'), { limit: 90, windowMs: 60_000, name: 'artist-page-v2' });
  if (!rl.ok) return rateLimitResponse(rl.retryAfterSec);
  try {
    const supabase = createSupabaseServer();
    const db = createArtistDb(supabase);
    const remote = sharedArtistRemote();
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
