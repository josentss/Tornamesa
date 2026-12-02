import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createArtistRemote, loadArtistPage } from '../src/lib/artistPage.mjs';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const id = n => String(n).padStart(22, '0');

globalThis.__sets = [];
const src = read('../src/lib/albumDetailCache.js').replace("import { Redis } from '@upstash/redis';",
  "const Redis = { fromEnv: () => ({ get: async () => null, set: async (k, v, o) => { globalThis.__sets.push({ k, ex: o.ex, status: v.metadataStatus }); } }) };");
process.env.UPSTASH_REDIS_REST_URL = 'https://x'; process.env.UPSTASH_REDIS_REST_TOKEN = 't';
const cache = await import('data:text/javascript,' + encodeURIComponent(src));

test('complete tracklists are cached for an hour; partial ones only briefly so they can be completed', async () => {
  await cache.storeCachedAlbumDetails(id(1), { metadataStatus: 'complete', tracks: [] });
  await cache.storeCachedAlbumDetails(id(2), { metadataStatus: 'partial', tracks: [] });
  assert.deepEqual(globalThis.__sets.map(s => [s.status, s.ex]), [['complete', 3600], ['partial', 300]]);
});

test('album route never stores a basic fallback as a tracklist', () => {
  const route = read('../src/app/api/albums/[id]/route.js');
  // fallback() paths return before storeCachedAlbumDetails, which only runs on a fetched album.
  const store = route.indexOf('await storeCachedAlbumDetails(id, details)');
  assert.ok(store > route.indexOf("metadataStatus: complete ? 'complete' : 'partial'"));
  assert.equal(route.split('storeCachedAlbumDetails(').length - 1, 1); // a single call, after a fetched album
  assert.match(route, /duration_ms: 0|local\?\.duration_ms/);
});

test('showing a discography never requests tracklists or album details', async () => {
  const urls = [];
  const items = [{ id: id(2), name: 'R', album_type: 'single', total_tracks: 3, release_date: '2020', artists: [{ id: id(1), name: 'A' }], images: [] }];
  const store = new Map();
  const redis = { get: async k => store.get(k) ?? null, set: async (k, v, o = {}) => (o.nx && store.has(k) ? null : (store.set(k, v), 'OK')), ttl: async () => 5, eval: async () => 1, mget: async (...ks) => ks.map(k => store.get(k) ?? null) };
  const remote = createArtistRemote({ redis, reserve: async () => ({ allowed: true }) });
  const db = { getArtist: async () => ({ spotify_id: id(1), name: 'A', fetched_at: new Date().toISOString() }), getLocalAlbums: async () => [], updateArtist: async () => {} };
  const deps = { db, remote, persistAlbums: async () => ({}), spotifyFetch: async (url, opts) => { urls.push({ url, priority: opts?.priority }); return { ok: true, json: async () => ({ items, next: null }) }; } };
  for (const source of ['local', 'spotify', 'profile']) {
    await loadArtistPage(deps, { id: id(1), offset: 0, source, group: 'single' });
  }
  assert.ok(urls.length >= 1);
  assert.ok(urls.every(({ url }) => /\/v1\/artists\//.test(url) && !/\/v1\/albums\//.test(url)));
  assert.ok(urls.every(({ priority }) => priority === 'medium')); // first page and photo
  assert.doesNotMatch(read('../src/lib/artistPage.mjs'), /\/v1\/albums\//);
});
