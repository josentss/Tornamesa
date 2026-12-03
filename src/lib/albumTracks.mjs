// Tracklist backup (A3.12). Complete tracklists the app already fetched when a
// person opened an album are kept in Supabase and refreshed from Spotify after
// TRACKLIST_FRESH_DAYS; if Spotify is unavailable the last copy is still served.
// Everything here tolerates the SQL not being applied yet (returns null/false).
export const TRACKLIST_FRESH_DAYS = 30;
const ID = /^[A-Za-z0-9]{22}$/;
const MAX_TRACKS = 500;
// Postgres/PostgREST codes for a missing table, column or function.
const NOT_MIGRATED = new Set(['42P01', '42703', '42883', 'PGRST202', 'PGRST204', 'PGRST205']);

// Switch-off without a patch: TORNAMESA_TRACKLIST_BACKUP=off in Vercel.
export function trackBackupEnabled(env = process.env) {
  return !['off', '0', 'false', 'no'].includes(String(env.TORNAMESA_TRACKLIST_BACKUP || '').trim().toLowerCase());
}

export function formatDuration(ms) {
  const value = Math.max(0, Number(ms) || 0);
  return `${Math.floor(value / 60000)}:${String(Math.floor((value % 60000) / 1000)).padStart(2, '0')}`;
}

export function isFresh(fetchedAt, now = Date.now(), days = TRACKLIST_FRESH_DAYS) {
  const time = Date.parse(String(fetchedAt || ''));
  return Number.isFinite(time) && now - time >= 0 && now - time < days * 24 * 60 * 60 * 1000;
}

// Only a fully valid, complete list is backed up; anything dubious is skipped
// rather than stored half-clean.
export function tracksForBackup(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > MAX_TRACKS) return null;
  const out = [];
  for (const item of items) {
    const name = typeof item?.name === 'string' ? item.name.trim() : '';
    const duration = Number(item?.duration_ms);
    const disc = item?.disc_number === undefined ? 1 : Number(item.disc_number);
    if (!name || name.length > 500 || !Number.isFinite(duration) || duration < 0 || duration > 86_400_000
        || !Number.isInteger(disc) || disc < 1 || disc > 99) return null;
    out.push({ name, duration_ms: Math.round(duration), disc });
  }
  return out;
}

export async function saveAlbumTracks(supabase, albumId, items, env = process.env) {
  const tracks = tracksForBackup(items);
  if (!trackBackupEnabled(env) || !ID.test(String(albumId || '')) || !tracks) return false;
  try {
    const { error } = await supabase.rpc('replace_album_tracklist', { p_album_id: albumId, p_tracks: tracks });
    if (error) {
      if (!NOT_MIGRATED.has(error.code)) console.warn('album tracklist backup:', error.code || 'failed');
      return false;
    }
    return true;
  } catch (e) {
    console.warn('album tracklist backup:', e?.message);
    return false;
  }
}

export async function readAlbumTracks(supabase, albumId, env = process.env) {
  if (!trackBackupEnabled(env) || !ID.test(String(albumId || ''))) return null;
  try {
    const { data: album, error } = await supabase.from('albums')
      .select('tracks_fetched_at, release_date').eq('spotify_id', albumId).maybeSingle();
    if (error || !album?.tracks_fetched_at) return null;
    const { data: rows, error: rowsError } = await supabase.from('album_tracks')
      .select('name, duration_ms, disc_number').eq('album_id', albumId).order('position').limit(MAX_TRACKS);
    if (rowsError || !Array.isArray(rows) || rows.length === 0) return null;
    return {
      fetchedAt: album.tracks_fetched_at,
      releaseDate: album.release_date || null,
      durationMs: rows.reduce((sum, row) => sum + (Number(row.duration_ms) || 0), 0),
      tracks: rows.map(row => ({ name: row.name, disc: Number(row.disc_number) || 1, duration: formatDuration(row.duration_ms) })),
    };
  } catch (e) {
    console.warn('album tracklist read:', e?.message);
    return null;
  }
}

// Same shape the album page already receives from Spotify.
export function backupDetails(local, id, backup) {
  const mins = Math.round(backup.durationMs / 60000);
  return {
    id,
    title: local.title,
    artist: local.artist || 'Unknown',
    genres: [],
    coverUrl: local.cover_url || null,
    releaseDate: backup.releaseDate ? String(backup.releaseDate).split('-')[0] : 'N/A',
    totalDuration: mins > 0 ? `${mins} min` : 'N/A',
    tracks: backup.tracks,
    spotifyUrl: `https://open.spotify.com/album/${id}`,
    metadataStatus: 'complete',
    cached: true,
    source: 'backup',
  };
}
