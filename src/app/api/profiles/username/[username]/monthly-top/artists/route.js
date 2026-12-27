import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase-server';
import { getRequestUser } from '@/lib/apiAuth';
import { getMonthlyTopPayload } from '@/lib/monthlyTop';
import { clientKey, rateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { rankArtists } from '@/lib/artistRanking.mjs';
import { topArtistPhotos } from '@/lib/topArtistPhotos';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 30;

// Just past the 30 s window of the shared Spotify allowance.
const PHOTO_RETRY_SECONDS = 31;

const json = (body, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

// Data for the monthly "top artists" flyer. Only the owner can generate it, as
// with the albums flyer.
export async function GET(request, { params }) {
  const { searchParams } = new URL(request.url);
  const year = Number(searchParams.get('year'));
  const month = Number(searchParams.get('month'));
  const weekArg = searchParams.get('week');
  const week = weekArg == null || weekArg === '' ? null : Number(weekArg);
  if (!Number.isInteger(year) || year < 1900 || year > 2100 ||
      !Number.isInteger(month) || month < 1 || month > 12 ||
      (week != null && (!Number.isInteger(week) || week < 1 || week > 6))) {
    return json({ error: 'Invalid period' }, 400);
  }

  try {
    const viewer = await getRequestUser(request);
    if (!viewer) return json({ error: 'Sign in required' }, 401);
    const supabase = createSupabaseServer();
    const { data: profile, error } = await supabase.from('profiles')
      .select('id').eq('username', String((await params).username || '').toLowerCase()).maybeSingle();
    if (error) throw error;
    if (!profile) return json({ error: 'User not found' }, 404);
    if (profile.id !== viewer.id) return json({ error: 'Forbidden' }, 403);

    const quota = await rateLimit(clientKey(request, 'monthly-artists', viewer.id),
      { limit: 10, windowMs: 60_000, name: 'monthly-artists' });
    if (!quota.ok) return rateLimitResponse(quota.retryAfterSec);

    const payload = await getMonthlyTopPayload(profile.id, year, month, week);
    const ranked = rankArtists(payload.albums);
    let pending = 0;
    // photos=saved answers at once; the page asks again for what is missing.
    const allowSpotify = searchParams.get('photos') !== 'saved';
    const photos = await topArtistPhotos(supabase, ranked,
      { allowSpotify, onPending: (count) => { pending = count; } });
    // Only the number one shows the covers of the albums behind it.
    return json({ retryAfter: pending ? PHOTO_RETRY_SECONDS : null, artists: ranked.map(({ rank, name, listens, albums, covers }, i) =>
      ({ rank, name, listens, albums, imageUrl: photos[i], ...(i === 0 ? { covers } : {}) })) });
  } catch (error) {
    console.error('monthly artists error:', error);
    return json({ error: 'Failed to load top artists' }, 500);
  }
}
