import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createArtistRemote, loadArtistPage, COVERAGE_COMPLETE } from '../src/lib/artistPage.mjs';
import { withDurableCoverage, readStoredCoverage, coverageBackupEnabled } from '../src/lib/artistCoverageStore.mjs';

const artistId = '1'.padStart(22, '0');
const DAY = 24 * 60 * 60 * 1000;
const ago = days => new Date(Date.now() - days * DAY).toISOString();

function fakeDb({ row = null, error = null } = {}) {
  const calls = [];
  const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: row, error }) };
  return { calls, from: () => q, rpc: async (name, args) => { calls.push([name, args]); return { error }; } };
}
function fakeRedis() {
  const store = new Map();
  return { store, async get(k) { return store.get(k) ?? null; }, async mget(...ks) { return ks.map(() => null); },
    async set(k, v) { store.set(k, v); return 'OK'; }, async ttl() { return 5; },
    async eval(script, [k], [, to]) { if (script.includes("'EX'")) store.set(k, String(to)); return 1; } };
}
const key = `tornamesa:spotify:artist-coverage:v2:album:US:${artistId}`;
const wrap = (redis, db, env = {}) => withDurableCoverage(createArtistRemote({ redis, reserve: async () => true }), db, env);

test('a flushed Redis resumes from Supabase with no Spotify call', async () => {
  const db = fakeDb({ row: { next_offset: 990, complete: true, updated_at: ago(1) } });
  const out = await loadArtistPage({
    db: { getArtist: async () => ({ spotify_id: artistId, name: 'A', fetched_at: ago(0), image_url: null }), getLocalAlbums: async () => [] },
    remote: wrap(fakeRedis(), db), spotifyFetch: async () => assert.fail('no call'),
  }, { id: artistId, offset: 0, source: 'local', group: 'album' });
  assert.equal(out.remoteNextOffset, null);
});

test('stored coverage expires like Redis: complete 7 days, partial 30', async () => {
  const read = row => readStoredCoverage(fakeDb({ row }), 'album', 'US', artistId);
  assert.equal(await read({ next_offset: 0, complete: true, updated_at: ago(6) }), COVERAGE_COMPLETE);
  assert.equal(await read({ next_offset: 0, complete: true, updated_at: ago(8) }), null);
  assert.equal(await read({ next_offset: 20, complete: false, updated_at: ago(29) }), 20);
  assert.equal(await read({ next_offset: 20, complete: false, updated_at: ago(31) }), null);
  assert.equal(await read(null), null);
});

test('advances go to both stores; invalid offsets go to neither', async () => {
  const redis = fakeRedis(), db = fakeDb(), remote = wrap(redis, db);
  await remote.advanceCoverage('album', 'US', artistId, 0, 10);
  assert.equal(redis.store.get(key), '10');
  assert.deepEqual(db.calls[0], ['advance_artist_coverage', { p_artist_id: artistId, p_group: 'album', p_market: 'US', p_from: 0, p_next: 10 }]);
  assert.equal(await remote.advanceCoverage('album', 'US', artistId, 5, 10), false);
  assert.equal(db.calls.length, 1);
});

test('coverage that only Redis knows is copied to Supabase', async () => {
  const redis = fakeRedis(), db = fakeDb();
  redis.store.set(key, String(COVERAGE_COMPLETE));
  assert.equal(await wrap(redis, db).readCoverage('album', 'US', artistId), COVERAGE_COMPLETE);
  assert.equal(db.calls[0][1].p_next, null);
});

test('pending SQL or the switch-off leaves Redis working as before', async () => {
  const redis = fakeRedis(), db = fakeDb({ error: { code: 'PGRST205' } });
  redis.store.set(key, '30');
  assert.equal(await wrap(redis, db).readCoverage('album', 'US', artistId), 30);
  assert.equal(db.calls.length, 0);
  for (const off of ['off', '0', 'false', 'no']) assert.equal(coverageBackupEnabled({ TORNAMESA_DISCOGRAPHY_BACKUP: off }), false);
  const untouched = wrap(redis, fakeDb(), { TORNAMESA_DISCOGRAPHY_BACKUP: 'off' });
  assert.equal(await untouched.readCoverage('album', 'US', artistId), 30);
});

test('the artist route uses the durable coverage', () => {
  const route = readFileSync(new URL('../src/app/api/artists/%5Bid%5D/route.js', import.meta.url), 'utf8');
  assert.match(route, /remote: withDurableCoverage\(remote, supabase\)/);
});
