import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createArtistRemote, loadArtistPage, COVERAGE_COMPLETE } from '../src/lib/artistPage.mjs';
import { persistAlbumMetadata } from '../src/lib/albumMetadata.mjs';
import { emptyShelf, mergeReleasePage, nextAutoRequest } from '../src/lib/artistDiscography.mjs';

const id = n => String(n).padStart(22, '0');
const artistId = id(1);

// Minimal Upstash stand-in; eval emulates the coverage compare-and-set script.
function fakeRedis() {
  const store = new Map();
  return { store,
    async get(k) { return store.get(k) ?? null; },
    async mget(...ks) { return ks.map(k => store.get(k) ?? null); },
    async set(k, v, o = {}) { if (o.nx && store.has(k)) return null; store.set(k, v); return 'OK'; },
    async ttl() { return 5; },
    async eval(script, [k], [a, b]) {
      if (!script.includes("'EX'")) return 1; // lease release
      const cur = Number(store.get(k) ?? 0), from = Number(a), to = Number(b);
      if (from <= cur && to > cur) { store.set(k, String(to)); return to; }
      return cur;
    } };
}
const covKey = (g = 'single') => `tornamesa:spotify:artist-coverage:v2:${g}:US:${artistId}`;
const rawSingle = (n, date) => ({ id: id(n), name: `S${n}`, album_type: 'single', total_tracks: 3, release_date: date,
  artists: [{ id: artistId, name: 'A' }], images: [] });
const db = (rows = []) => ({ getArtist: async () => ({ spotify_id: artistId, name: 'A', fetched_at: new Date().toISOString(), image_url: null }),
  getLocalAlbums: async () => rows });
const row = (n, date) => ({ spotify_id: id(n), title: `S${n}`, artist: 'A', cover_url: null, release_date: date, album_type: 'single', total_tracks: 3 });
const req = (offset, source, group = 'single') => ({ id: artistId, offset, source, group });
const spotify = (pagesByOffset, counter) => async url => {
  counter.n++;
  const off = Number(new URL(url).searchParams.get('offset'));
  const items = pagesByOffset[off];
  return items ? { ok: true, status: 200, json: async () => items } : { ok: false, status: 404, headers: new Headers() };
};

test('page read AND saved advances coverage; local read then resumes at first absent offset with 0 Spotify calls', async () => {
  const redis = fakeRedis();
  const remote = createArtistRemote({ redis, reserve: async () => ({ allowed: true }) });
  const calls = { n: 0 };
  const pages = { 0: { items: [rawSingle(2, '2000')], next: 'x' }, 10: { items: [], next: 'x' } };
  const deps = { db: db(), remote, spotifyFetch: spotify(pages, calls), persistAlbums: async () => ({ saved: 1, failed: 0 }) };
  await loadArtistPage(deps, req(0, 'spotify'));
  await loadArtistPage(deps, req(10, 'spotify')); // filtered-empty page still advances the real provider cursor
  assert.equal(redis.store.get(covKey()), '20');
  const before = calls.n;
  const local = await loadArtistPage({ ...deps, db: db([row(2, '2000')]) }, req(0, 'local'));
  assert.equal(calls.n, before);
  assert.equal(local.remoteNextOffset, 20);
});

test('a read page that was not saved does not advance coverage', async () => {
  for (const persist of [async () => ({ saved: 0, failed: 1 }), async () => ({ saved: 1, failed: 0, metadataFailed: true }), async () => { throw new Error('db'); }]) {
    const redis = fakeRedis();
    const remote = createArtistRemote({ redis, reserve: async () => ({ allowed: true }) });
    const out = await loadArtistPage({ db: db(), remote, spotifyFetch: spotify({ 0: { items: [rawSingle(2, '2000')], next: 'x' } }, { n: 0 }), persistAlbums: persist }, req(0, 'spotify'));
    assert.equal(out.nextOffset, 10); // the user still sees the releases
    assert.equal(redis.store.has(covKey()), false);
  }
});

test('stale or out-of-order pages cannot move coverage backwards or skip a gap', async () => {
  const redis = fakeRedis();
  const remote = createArtistRemote({ redis, reserve: async () => true });
  await remote.advanceCoverage('single', 'US', artistId, 0, 30);
  await remote.advanceCoverage('single', 'US', artistId, 0, 10); // stale
  await remote.advanceCoverage('single', 'US', artistId, 50, 60); // gap: 30..50 unverified
  assert.equal(redis.store.get(covKey()), '30');
  await remote.advanceCoverage('single', 'US', artistId, 20, 40); // overlapping retry is fine
  assert.equal(redis.store.get(covKey()), '40');
});

test('Nsqk case: complete catalog is local-only (no remote cursor, 0 Spotify calls)', async () => {
  const redis = fakeRedis();
  const remote = createArtistRemote({ redis, reserve: async () => ({ allowed: true }) });
  redis.store.set(covKey(), String(COVERAGE_COMPLETE));
  const calls = { n: 0 };
  const out = await loadArtistPage({ db: db([row(2, '2024'), row(3, '2023')]), remote, spotifyFetch: spotify({}, calls), persistAlbums: async () => ({}) }, req(0, 'local'));
  assert.equal(calls.n, 0);
  assert.equal(out.remoteNextOffset, null);
  assert.deepEqual(out.albums.map(a => a.id), [id(2), id(3)]);
  const shelf = mergeReleasePage(emptyShelf(), out);
  assert.equal(nextAutoRequest(shelf, 'preview'), null);
});

test('real end is recorded only when Spotify confirms it, not at the safety cap', async () => {
  const redis = fakeRedis();
  const remote = createArtistRemote({ redis, reserve: async () => ({ allowed: true }) });
  const base = { db: db(), remote, persistAlbums: async () => ({}) };
  redis.store.set(covKey(), '990');
  await loadArtistPage({ ...base, spotifyFetch: spotify({ 990: { items: [], next: 'more' } }, { n: 0 }) }, req(990, 'spotify'));
  assert.equal(redis.store.get(covKey()), '990'); // capped: not complete
  redis.store.set(covKey(), '980');
  await loadArtistPage({ ...base, spotifyFetch: spotify({ 980: { items: [], next: null } }, { n: 0 }) }, req(980, 'spotify'));
  assert.equal(Number(redis.store.get(covKey())), COVERAGE_COMPLETE);
});

test('without Redis nothing is claimed as covered and local reads still work', async () => {
  const remote = createArtistRemote({ redis: null, reserve: async () => true });
  assert.equal(await remote.readCoverage('single', 'US', artistId), null);
  assert.equal(await remote.advanceCoverage('single', 'US', artistId, 0, 10), false);
  const out = await loadArtistPage({ db: db([row(2, '2024')]), remote, spotifyFetch: async () => assert.fail('no call'), persistAlbums: async () => ({}) }, req(0, 'local'));
  assert.equal(out.albums.length, 1);
  assert.equal(out.remoteNextOffset, 0);
});

test('metadata persistence reports failure so coverage is not claimed', async () => {
  const raw = [{ id: id(2), album_type: 'single', total_tracks: 3, release_date: '2000' }];
  const failing = { from: () => ({ update: () => ({ eq: async () => ({ error: { code: 'X' } }) }) }) };
  const working = { from: () => ({ update: () => ({ eq: async () => ({ error: null }) }) }) };
  assert.equal(await persistAlbumMetadata(failing, raw), false);
  assert.equal(await persistAlbumMetadata(working, raw), true);
  assert.equal(await persistAlbumMetadata(working, []), true);
});
