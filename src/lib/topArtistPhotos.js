// Photo links for the top artists flyers. Saved links are reused; when the owner
// generates their own flyer, a missing or expired one is asked to Spotify through
// the same cache and budget as the artist page. A flyer never fails for a photo.
import { spotifyFetch } from '@/lib/spotify';
import { upsertAlbumFromSpotify } from '@/lib/albumResolve';
import { createArtistDb } from '@/lib/artistCatalog.mjs';
import { loadArtistPage, needsProfile, safeImage } from '@/lib/artistPage.mjs';
import { sharedArtistRemote } from '@/lib/artistRemote';
import { matchArtist } from '@/lib/artistRanking.mjs';

const MAX_WAIT_MS = 6000;

async function readCredits(supabase, albumIds) {
  const rows = [];
  for (let i = 0; i < albumIds.length; i += 100) {
    const { data, error } = await supabase.from('album_artists')
      .select('album_id,artist:artists(spotify_id,name,image_url,fetched_at)')
      .eq('position', 1).in('album_id', albumIds.slice(i, i + 100));
    if (error) throw error;
    rows.push(...(data || []));
  }
  return rows;
}

// An artist none of whose albums has saved credits: one album lookup fills them.
async function creditsFromSpotify(albumId) {
  const res = await spotifyFetch(`https://api.spotify.com/v1/albums/${encodeURIComponent(albumId)}`,
    { signal: AbortSignal.timeout(4000), priority: 'medium' });
  if (res.ok) await upsertAlbumFromSpotify(await res.json());
}

// artists: [{ name, albumIds }]. Returns one photo URL or null per artist.
// onPending(count) reports photos that may still arrive on a later request:
// the shared Spotify allowance does not cover many new artists at once.
export async function topArtistPhotos(supabase, artists, { allowSpotify = false, onPending, onIds } = {}) {
  const photos = artists.map(() => null);
  // True once Spotify has answered for that artist, with or without a photo.
  const answered = artists.map(() => false);
  let rows = [];
  try {
    const albumIds = [...new Set(artists.flatMap(a => a.albumIds || []))];
    if (!albumIds.length) return photos;
    let credits = await readCredits(supabase, albumIds);
    const missing = artists.filter(a => a.albumIds?.length && !matchArtist(a.name, a.albumIds, credits));
    if (allowSpotify && missing.length) {
      await Promise.allSettled(missing.map(a => creditsFromSpotify(a.albumIds[0])));
      credits = await readCredits(supabase, albumIds);
    }
    rows = artists.map(a => matchArtist(a.name, a.albumIds, credits));
    rows.forEach((row, i) => { photos[i] = safeImage(row?.image_url); });
    // The same saved credit that gives the photo gives the artist page.
    onIds?.(rows.map((row) => row?.spotify_id || null));
    if (!allowSpotify) return photos;

    const deps = { db: createArtistDb(supabase), remote: sharedArtistRemote(), spotifyFetch };
    const refresh = rows.map(async (row, i) => {
      if (!row || !needsProfile(row)) return;
      const result = await loadArtistPage(deps, { id: row.spotify_id, offset: 0, source: 'profile' });
      photos[i] = result?.artist?.imageUrl || photos[i];
      answered[i] = Boolean(result) && !result.profilePending;
    });
    let timer;
    await Promise.race([Promise.allSettled(refresh), new Promise(resolve => { timer = setTimeout(resolve, MAX_WAIT_MS); })]);
    clearTimeout(timer);
  } catch (error) {
    console.warn('top artist photos:', error?.code || error?.message || 'failed');
  }
  if (allowSpotify && onPending) {
    // No row yet, or a saved artist still waiting to be asked.
    const pending = artists.filter((a, i) => a.albumIds?.length && !photos[i] && !answered[i] &&
      (!rows[i] || needsProfile(rows[i]))).length;
    if (pending) console.info('top artist photos pending:', pending);
    onPending(pending);
  }
  return [...photos];
}
