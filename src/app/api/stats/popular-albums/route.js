import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase-server';
import { rateLimit, clientKey, rateLimitResponse } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

export async function GET(request) {
  const rl = await rateLimit(clientKey(request, 'popular-albums'), {
    limit: 30,
    windowMs: 60_000,
    name: 'popular-albums',
  });
  if (!rl.ok) return rateLimitResponse(rl.retryAfterSec);

  try {
    const { searchParams } = new URL(request.url);
    const limit = Math.min(
      48,
      Math.max(1, Number(searchParams.get('limit')) || 24)
    );

    const supabase = createSupabaseServer();

    // mix=1: a random slice of the whole catalog, so the wall is not anyone's listening.
    if (searchParams.get('mix') === '1') {
      const catalog = () => supabase.from('albums');
      const { count } = await catalog().select('spotify_id', { count: 'exact', head: true }).not('cover_url', 'is', null);
      const offset = Math.floor(Math.random() * Math.max(1, (count || 0) - 200));
      const { data: slice } = await catalog().select('spotify_id,title,artist,cover_url')
        .not('cover_url', 'is', null).order('spotify_id').range(offset, offset + 199);
      const byArtist = new Map();
      for (const row of (slice || []).sort(() => Math.random() - 0.5)) byArtist.set(row.artist, row);
      const mixed = [...byArtist.values()].slice(0, limit)
        .map((row) => ({ id: row.spotify_id, title: row.title, artist: row.artist, cover: row.cover_url }));
      return NextResponse.json({ albums: mixed }, { headers: { 'Cache-Control': 'public, s-maxage=120' } });
    }
    const { data, error } = await supabase.rpc('popular_albums', {
      lim: limit,
    });

    if (error) {
      console.error('popular_albums:', error);
      return NextResponse.json({ albums: [] });
    }

    const albums = (data || []).map((row) => ({
      id: row.album_id,
      title: row.title,
      artist: row.artist,
      cover: row.cover_url,
      listens: Number(row.listen_count) || 0,
    }));

    const res = NextResponse.json({ albums });
    res.headers.set(
      'Cache-Control',
      'public, s-maxage=300, stale-while-revalidate=600'
    );
    return res;
  } catch (e) {
    console.error('popular-albums:', e);
    return NextResponse.json({ albums: [] });
  }
}
