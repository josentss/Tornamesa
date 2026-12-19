import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase-server';
import { spotifyFetch } from '@/lib/spotify';
import { rateLimit, clientKey, rateLimitResponse } from '@/lib/rateLimit';
import { reserveAlbumSearch, confirmAlbumSearchSuccess, getRecentAlbumSearchIds } from '@/lib/searchFreshness';
import { artistQuery, searchArtists, searchSavedArtists, ARTIST_RESULTS } from '@/lib/artistSearch.mjs';

export const dynamic = 'force-dynamic';

// Separate from album search, so a slow or failed artist lookup never holds it.
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const raw = searchParams.get('q');
  if (!raw || raw.trim().length < 2) {
    return NextResponse.json({ error: 'Search must be at least 2 characters' }, { status: 400 });
  }
  const query = artistQuery(raw);
  if (!query) return NextResponse.json([]);
  const rl = await rateLimit(clientKey(request, 'artist-search'), { limit: 45, windowMs: 60_000, name: 'artist-search' });
  if (!rl.ok) return rateLimitResponse(rl.retryAfterSec);
  try {
    if (searchParams.get('scope') === 'local') {
      const saved = await searchSavedArtists(createSupabaseServer(), query);
      return NextResponse.json(saved.slice(0, ARTIST_RESULTS).map(({ id, name, imageUrl }) => ({ id, name, imageUrl })),
        { headers: { 'Cache-Control': 'no-store' } });
    }
    const { artists, failed } = await searchArtists({ supabase: createSupabaseServer(), spotifyFetch,
      freshness: { reserve: reserveAlbumSearch, confirm: confirmAlbumSearchSuccess, recentIds: getRecentAlbumSearchIds } }, query);
    return NextResponse.json(artists, { headers: { 'Cache-Control': 'no-store',
      ...(failed ? { 'X-Search-Source': 'local-fallback' } : {}) } });
  } catch (error) {
    console.warn('artist search:', error?.code || 'failed');
    return NextResponse.json({ error: 'Search temporarily unavailable' }, { status: 503 });
  }
}
