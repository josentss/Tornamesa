import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase-server';
import { getRequestUser } from '@/lib/apiAuth';
import { canViewWithFollows } from '@/lib/visibilityAccess';
import { localDateKey, normalizeTimeZone } from '@/lib/timezone';
import { buildYearTopRanges, toTopRpcRanges } from '@/lib/topRanges';
import { clientKey, rateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { topArtistPhotos } from '@/lib/topArtistPhotos';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 30;

const NO_STORE = { 'Cache-Control': 'private, no-store' };
const json = (body, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

// Everything the yearly story needs, in one request. The images are drawn in the
// browser, so no rendering happens here.
// ?photos=fetch (owner only) also asks Spotify for missing artist photos; the
// default answers at once with the photos already saved.
export async function GET(request, { params }) {
  const { searchParams } = new URL(request.url);
  const requestedYear = searchParams.get('year');
  if (requestedYear === null || !/^\d{4}$/.test(requestedYear) ||
      Number(requestedYear) < 1900 || Number(requestedYear) > 2100) {
    return json({ error: 'Invalid year' }, 400);
  }
  const year = Number(requestedYear);
  const username = String((await params).username || '').toLowerCase();
  if (!username || username.length > 100) return json({ error: 'Invalid username' }, 400);

  try {
    const viewer = await getRequestUser(request);
    const supabase = createSupabaseServer();
    const { data: profile, error: profileError } = await supabase.from('profiles')
      .select('id, username, is_private, diary_public, timezone')
      .eq('username', username).maybeSingle();
    if (profileError) throw profileError;
    if (!profile) return json({ error: 'User not found' }, 404);
    if (!await canViewWithFollows(supabase, viewer, profile, 'top')) {
      return json({ error: 'This top is private' }, 403);
    }

    const quota = await rateLimit(clientKey(request, 'yearly-wrapped', viewer?.id),
      { limit: 20, windowMs: 60_000, name: 'yearly-wrapped' });
    if (!quota.ok) return rateLimitResponse(quota.retryAfterSec);

    const tz = normalizeTimeZone(profile.timezone || 'UTC');
    const ranges = toTopRpcRanges(buildYearTopRanges(year, tz));
    const topAlbums = (extra) => supabase.rpc('top_albums', {
      p_user_id: profile.id, p_ranges: ranges, p_sort: 'listens', p_min_listens: 1,
      p_min_rating: null, p_artist: null, ...extra,
    });
    const edge = (ascending) => supabase.from('listens')
      .select('album_id, listened_at')
      .eq('user_id', profile.id).not('album_id', 'is', null)
      .gte('listened_at', ranges[0].start).lt('listened_at', ranges[ranges.length - 1].end)
      .order('listened_at', { ascending }).order('id', { ascending }).limit(1);

    const [top, stats, first, last] = await Promise.all([
      topAlbums({ p_limit: 9 }),
      supabase.rpc('yearly_top_stats', { p_user_id: profile.id, p_year: year }),
      edge(true),
      edge(false),
    ]);
    const failure = [top, stats, first, last].find((result) => result.error);
    if (failure) throw failure.error;
    if (!stats.data || typeof stats.data !== 'object') throw new Error('Invalid yearly stats');

    // The albums behind each name identify the artist whose photo is shown.
    const ranked = Array.isArray(stats.data.topArtists) ? stats.data.topArtists.slice(0, 10) : [];
    const withAlbums = await Promise.all(ranked.map(async (artist) => {
      const { data, error } = await topAlbums({ p_limit: 100, p_artist: String(artist.name).slice(0, 120) });
      if (error) console.warn('yearly artist albums:', error.code || 'failed');
      return { ...artist, albumIds: (data || []).map((row) => row.album_id) };
    }));
    const fetchPhotos = searchParams.get('photos') === 'fetch' && viewer?.id === profile.id;
    let artistIds = [];
    const photos = await topArtistPhotos(supabase, withAlbums,
      { allowSpotify: fetchPhotos, onIds: (ids) => { artistIds = ids; } });

    const edges = [first.data?.[0], last.data?.[0]];
    const ids = [...new Set([...(top.data || []), ...edges].map((row) => row?.album_id).filter(Boolean))];
    const albums = new Map();
    if (ids.length) {
      const { data, error } = await supabase.from('albums')
        .select('spotify_id, title, artist, cover_url').in('spotify_id', ids);
      if (error) throw error;
      for (const album of data || []) albums.set(album.spotify_id, album);
    }
    const describe = (id) => {
      const album = albums.get(id);
      return { title: album?.title || 'Unknown album', artist: album?.artist || '', cover: album?.cover_url || null };
    };
    // Dates are the profile owner's calendar days, like every other top.
    const bookend = (row) => row
      ? { id: row.album_id, ...describe(row.album_id), date: localDateKey(row.listened_at, tz) }
      : null;

    // Optional extras for the welcome story; the rest never depends on them.
    let ms = 0;
    const days = new Set();
    for (let from = 0; from < 10000; from += 1000) {
      const { data, error } = await supabase.from('listens')
        .select('listened_at, albums(duration_ms)').eq('user_id', profile.id)
        .gte('listened_at', ranges[0].start).lt('listened_at', ranges[ranges.length - 1].end)
        .order('id').range(from, from + 999);
      if (error) { console.warn('yearly time:', error.code || 'failed'); ms = 0; days.clear(); break; }
      for (const row of data || []) {
        ms += Number(row.albums?.duration_ms) || 0;
        days.add(localDateKey(row.listened_at, tz));
      }
      if (!data || data.length < 1000) break;
    }

    const summary = stats.data;
    return json({
      username: profile.username,
      year,
      summary: {
        totalListens: Number(summary.totalListens || 0),
        hours: Math.round(ms / 3600000),
        activeDays: days.size,
        uniqueAlbums: Number(summary.uniqueAlbums || 0),
        uniqueArtists: Number(summary.uniqueArtists || 0),
        repeatListens: Number(summary.repeatListens || 0),
        discoveries: Number(summary.discoveries || 0),
      },
      monthly: Array.isArray(summary.monthly) ? summary.monthly : [],
      albums: (top.data || []).map((row) => ({ ...describe(row.album_id), count: Number(row.listen_count) || 0 })),
      artists: ranked.map((artist, i) => ({
        id: artistIds[i] || null, name: artist.name, listens: Number(artist.listens) || 0,
        albums: Number(artist.albums) || 0, photo: photos[i] || null,
      })),
      first: bookend(edges[0]),
      last: bookend(edges[1]),
    });
  } catch (error) {
    console.error('yearly-wrapped error:', error);
    return json({ error: 'Failed to load your year' }, 500);
  }
}
