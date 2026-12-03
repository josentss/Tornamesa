import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tracksForBackup, saveAlbumTracks, readAlbumTracks, backupDetails, isFresh, formatDuration, trackBackupEnabled, TRACKLIST_FRESH_DAYS } from '../src/lib/albumTracks.mjs';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const ID = 'A'.repeat(22);
const track = (name, ms = 180000, extra = {}) => ({ name, duration_ms: ms, ...extra });
const DAY = 24 * 60 * 60 * 1000;

test('only a fully valid tracklist is backed up; dubious data is skipped, not stored half-clean', () => {
  assert.deepEqual(tracksForBackup([track(' Calle Luna ', 200000.4, { disc_number: 2 })]), [{ name: 'Calle Luna', duration_ms: 200000, disc: 2 }]);
  assert.deepEqual(tracksForBackup([track('a')])[0].disc, 1);
  for (const bad of [null, [], 'x', [track('')], [track(null)], [track('a'), track('b', -1)], [track('a', Infinity)],
    [track('a', 86_400_001)], [track('a', 1, { disc_number: 0 })], [track('a', 1, { disc_number: 1.5 })],
    [track('x'.repeat(501))], Array.from({ length: 501 }, (_, i) => track('t' + i))]) {
    assert.equal(tracksForBackup(bad), null);
  }
  assert.equal(tracksForBackup(Array.from({ length: 500 }, (_, i) => track('t' + i))).length, 500);
});

test('freshness: 30 days, never in the future', () => {
  const now = Date.parse('2026-12-02T00:00:00Z');
  assert.equal(TRACKLIST_FRESH_DAYS, 30);
  assert.equal(isFresh(new Date(now - 29 * DAY).toISOString(), now), true);
  assert.equal(isFresh(new Date(now - 30 * DAY).toISOString(), now), false);
  assert.equal(isFresh(new Date(now + DAY).toISOString(), now), false);
  for (const bad of [null, undefined, '', 'x']) assert.equal(isFresh(bad, now), false);
});

test('switch-off flag and durations', () => {
  assert.equal(trackBackupEnabled({}), true);
  for (const off of ['off', 'OFF', '0', 'false', 'no', ' off ']) assert.equal(trackBackupEnabled({ TORNAMESA_TRACKLIST_BACKUP: off }), false);
  assert.equal(trackBackupEnabled({ TORNAMESA_TRACKLIST_BACKUP: 'on' }), true);
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(215000), '3:35');
  assert.equal(formatDuration(3_600_000), '60:00');
  assert.equal(formatDuration(-5), '0:00');
});

function fakeSupabase({ rpc, albums, tracks } = {}) {
  const calls = [];
  return { calls,
    rpc: async (name, args) => { calls.push(['rpc', name, args]); return rpc ? rpc(args) : { error: null }; },
    from: table => {
      const q = { select: () => q, eq: () => q, order: () => q, limit: () => q,
        maybeSingle: async () => (table === 'albums' ? albums : { data: null, error: null }),
        then: resolve => resolve(table === 'album_tracks' ? tracks : { data: [], error: null }) };
      calls.push(['from', table]);
      return q;
    } };
}

test('save sends the validated list through the atomic function, and degrades quietly', async () => {
  const db = fakeSupabase();
  assert.equal(await saveAlbumTracks(db, ID, [track('a', 1000, { disc_number: 1 })], {}), true);
  assert.deepEqual(db.calls[0], ['rpc', 'replace_album_tracklist', { p_album_id: ID, p_tracks: [{ name: 'a', duration_ms: 1000, disc: 1 }] }]);

  const off = fakeSupabase();
  assert.equal(await saveAlbumTracks(off, ID, [track('a')], { TORNAMESA_TRACKLIST_BACKUP: 'off' }), false);
  assert.equal(await saveAlbumTracks(off, 'bad', [track('a')], {}), false);
  assert.equal(await saveAlbumTracks(off, ID, [], {}), false);
  assert.equal(off.calls.length, 0); // nothing is sent when disabled or invalid

  const warns = [];
  const original = console.warn; console.warn = (...a) => warns.push(a.join(' '));
  try {
    // SQL not applied yet: silent. A real failure: one short warning, never a throw.
    assert.equal(await saveAlbumTracks(fakeSupabase({ rpc: () => ({ error: { code: 'PGRST202' } }) }), ID, [track('a')], {}), false);
    assert.equal(warns.length, 0);
    assert.equal(await saveAlbumTracks(fakeSupabase({ rpc: () => ({ error: { code: 'XX000' } }) }), ID, [track('a')], {}), false);
    assert.equal(await saveAlbumTracks(fakeSupabase({ rpc: () => { throw new Error('net'); } }), ID, [track('a')], {}), false);
    assert.equal(warns.length, 2);
  } finally { console.warn = original; }
});

test('read returns the stored list in order, and null when there is nothing trustworthy', async () => {
  const stamp = '2026-12-01T10:00:00Z';
  const db = fakeSupabase({ albums: { data: { tracks_fetched_at: stamp, release_date: '1973-03-09' }, error: null },
    tracks: { data: [{ name: 'Calle Luna', duration_ms: 215000 }, { name: 'Che Che Colé', duration_ms: 185000 }], error: null } });
  const got = await readAlbumTracks(db, ID, {});
  assert.deepEqual(got.tracks, [{ name: 'Calle Luna', disc: 1, duration: '3:35' }, { name: 'Che Che Colé', disc: 1, duration: '3:05' }]);
  assert.equal(got.durationMs, 400000);
  assert.equal(got.fetchedAt, stamp);

  for (const broken of [
    fakeSupabase({ albums: { data: { tracks_fetched_at: null }, error: null } }),                       // never backed up
    fakeSupabase({ albums: { data: null, error: { code: '42703' } } }),                                  // SQL not applied
    fakeSupabase({ albums: { data: { tracks_fetched_at: stamp }, error: null }, tracks: { data: [], error: null } }),
    fakeSupabase({ albums: { data: { tracks_fetched_at: stamp }, error: null }, tracks: { data: null, error: { code: 'X' } } }),
  ]) assert.equal(await readAlbumTracks(broken, ID, {}), null);
  assert.equal(await readAlbumTracks(db, ID, { TORNAMESA_TRACKLIST_BACKUP: 'off' }), null);
  assert.equal(await readAlbumTracks(db, 'bad', {}), null);
});

test('backup details match what the album page already expects, with a link back to Spotify', () => {
  const details = backupDetails({ title: 'Lo Mato', artist: 'Willie Colón', cover_url: 'u' }, ID,
    { tracks: [{ name: 'a', duration: '1:00' }], durationMs: 2_400_000, releaseDate: '1973-03-09' });
  assert.deepEqual([details.releaseDate, details.totalDuration, details.metadataStatus, details.cached, details.source],
    ['1973', '40 min', 'complete', true, 'backup']);
  assert.equal(details.spotifyUrl, `https://open.spotify.com/album/${ID}`);
  assert.equal(backupDetails({ title: 't' }, ID, { tracks: [], durationMs: 0, releaseDate: null }).releaseDate, 'N/A');
});

test('album route: fresh backup is served before Spotify, any backup beats a basic fallback, only complete lists are saved', () => {
  const route = read('../src/app/api/albums/[id]/route.js');
  const freshAt = route.indexOf('isFresh(backup.fetchedAt)');
  assert.ok(freshAt > 0 && freshAt < route.indexOf('await spotifyFetch('));
  assert.ok(freshAt > route.indexOf("Album lookup failed"));            // after the catalog read, never before the 400/503 guards
  assert.match(route, /fallback = \(retryAfter = null\) => backup\s*\n\s*\? respond\(backupDetails\(local, id, backup\)\)/);
  const save = route.indexOf('await saveAlbumTracks(supabase, id, tracks)');
  assert.ok(save > route.indexOf('if (complete) {') && save < route.indexOf('await upsertAlbumBasicFromSpotify'));
  assert.equal(route.split('saveAlbumTracks(').length - 1, 1);
  assert.doesNotMatch(route, /from\('album_tracks'\)/);                 // the table is read only through albumTracks.mjs
});

test('migration: server-only table, atomic validated function, cascade, no existing rows rewritten', () => {
  const sql = read('../supabase/migrations/20261202_01_album_tracklist_backup.sql');
  assert.match(sql, /REFERENCES public\.albums\(spotify_id\) ON DELETE CASCADE/);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /REVOKE ALL ON TABLE public\.album_tracks FROM PUBLIC, anon, authenticated/);
  assert.match(sql, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\.album_tracks TO service_role/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.replace_album_tracklist\(text, jsonb\) FROM PUBLIC, anon, authenticated/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.replace_album_tracklist\(text, jsonb\) TO service_role/);
  assert.match(sql, /FOR UPDATE/);
  assert.match(sql, /ADD COLUMN tracks_fetched_at timestamptz;/);
  assert.doesNotMatch(sql, /UPDATE public\.albums SET (?!tracks_fetched_at)|DROP |TRUNCATE /);
  assert.match(sql, /BEGIN;[\s\S]*COMMIT;/);
});
