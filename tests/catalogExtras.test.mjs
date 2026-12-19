import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const load = (source) => import('data:text/javascript,' + encodeURIComponent(source));
const { CATALOG_EXTRAS, matchCatalogExtras, resolveCatalogExtras, MAX_EXTRA_REMOTE_PER_SEARCH } =
  await load(read('../src/lib/catalog-extras.js'));
const band = CATALOG_EXTRAS.filter((a) => a.artist === 'Godspeed You! Black Emperor');
const ids = band.map((a) => a.id);
const byId = new Map(CATALOG_EXTRAS.map((a) => [a.id, a]));
const alb = (id) => ({ ...byId.get(id), albumType: 'album' });

function fixture({ initial = [], denied = [], allowRemote = true, fail = [] } = {}) {
  const db = new Map(initial.map(id => [id, alb(id)]));
  const attempts = [];
  const reserved = new Set(denied);
  const options = {
    known: [],
    loadLocal: async (requested) => requested.map(id => db.get(id)).filter(Boolean),
    reserve: async (id) => {
      if (reserved.has(id)) return false;
      reserved.add(id);
      return true;
    },
    resolveRemote: async (id) => {
      attempts.push(id);
      if (fail.includes(id)) return null;
      const album = alb(id);
      db.set(id, album);
      return album;
    },
    allowRemote,
  };
  return { db, attempts, options };
}

test('every new hidden GYBE album can be found by its own keyword and title', () => {
  const queries = [
    'allelujah dont bend ascend',
    'f sharp a sharp infinity',
    'asunder sweet',
    'luciferian towers',
    'gds pee',
    'no title gybe',
  ];
  assert.equal(ids.length, 8);
  queries.forEach((q, index) => assert.equal(matchCatalogExtras(q)[0], ids[index + 2]));
  assert.equal(matchCatalogExtras('F♯ A♯ ∞')[0], ids[3]);
  assert.deepEqual(matchCatalogExtras('gybe'), ids);
});

test('a missing curated ID is fetched, persisted and reused without a remote request', async () => {
  const f = fixture();
  const query = 'luciferian towers';
  assert.deepEqual((await resolveCatalogExtras(query, f.options)).map(a => a.id), [ids[5]]);
  assert.deepEqual(f.attempts, [ids[5]]);
  assert.ok(f.db.has(ids[5]));
  assert.deepEqual((await resolveCatalogExtras(query, f.options)).map(a => a.id), [ids[5]]);
  assert.deepEqual(f.attempts, [ids[5]]);
});

test('artist search progresses across requests without exceeding the per-search cap', async () => {
  const f = fixture({ initial: ids.slice(0, 2) });
  for (let i = 0; i < 3; i++) {
    const before = f.attempts.length;
    const albums = await resolveCatalogExtras('gybe', f.options);
    assert.equal(f.attempts.length - before, MAX_EXTRA_REMOTE_PER_SEARCH);
    assert.equal(albums.length, 2 + (i + 1) * MAX_EXTRA_REMOTE_PER_SEARCH);
  }
  assert.deepEqual(f.attempts, ids.slice(2));
  assert.deepEqual((await resolveCatalogExtras('gybe', f.options)).map(a => a.id), ids);
  assert.equal(f.attempts.length, 6);
});

test('local and remote-known extras survive an outage without any new Spotify request', async () => {
  const f = fixture({ initial: [ids[0]], allowRemote: false });
  f.options.known = [alb(ids[1])];
  assert.deepEqual((await resolveCatalogExtras('gybe', f.options)).map(a => a.id), ids.slice(0, 2));
  assert.deepEqual(f.attempts, []);
});

test('unavailable IDs do not retry across query aliases and do not block other curated albums', async () => {
  const f = fixture({ fail: [ids[0]], initial: ids.slice(2) });
  const first = await resolveCatalogExtras('gybe', f.options);
  assert.deepEqual(first.map(a => a.id), ids.slice(1));
  const next = await resolveCatalogExtras('godspeed you black emperor', f.options);
  assert.deepEqual(next.map(a => a.id), ids.slice(1));
  assert.deepEqual(f.attempts, ids.slice(0, 2));
});

test('non-curated queries do not touch either resolver', async () => {
  const f = fixture();
  f.options.loadLocal = () => assert.fail('Unexpected local request');
  assert.deepEqual(await resolveCatalogExtras('unrelated zzzzzz', f.options), []);
  assert.deepEqual(f.attempts, []);
});

test('ID reservations are atomic, independent of search freshness, and expire', async () => {
  const source = read('../src/lib/searchFreshness.js')
    .replace("import { Redis } from '@upstash/redis';", "const Redis = {};");
  const cache = await load(source);
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  const original = Date.now;
  let now = original();
  Date.now = () => now;
  try {
    const results = await Promise.all(Array.from({length: 10}, () => cache.reserveCatalogExtra(ids[0])));
    assert.equal(results.filter(Boolean).length, 1);
    assert.equal(await cache.reserveCatalogExtra(ids[1]), true);
    assert.equal(await cache.reserveCatalogExtra('not-an-id'), false);
    assert.equal((await cache.reserveAlbumSearch(ids[0])).fetchRemote, true);
    now += (cache.EXTRA_ATTEMPT_SECONDS + 1) * 1000;
    assert.equal(await cache.reserveCatalogExtra(ids[0]), true);
  } finally {
    Date.now = original;
    if (url !== undefined) process.env.UPSTASH_REDIS_REST_URL = url;
    if (token !== undefined) process.env.UPSTASH_REDIS_REST_TOKEN = token;
  }
});

test('shared coordination uses atomic NX, and fails closed on Redis failure', async () => {
  const source = read('../src/lib/searchFreshness.js').replace(
    "import { Redis } from '@upstash/redis';",
    `const Redis = { fromEnv: () => ({
      set: async (key, value, options) => {
        if (!options.nx || options.ex !== 120) throw Error('invalid options');
        if (key.endsWith('${ids[1]}')) throw Error('Redis unavailable');
        if (seen.has(key)) return null;
        seen.add(key);
        return 'OK';
      },
    }) }; const seen = new Set();`);
  const cache = await load(source);
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  process.env.UPSTASH_REDIS_REST_URL = 'fixture';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'fixture';
  try {
    assert.equal(await cache.reserveCatalogExtra(ids[0]), true);
    assert.equal(await cache.reserveCatalogExtra(ids[0]), false);
    assert.equal(await cache.reserveCatalogExtra(ids[1]), false);
  } finally {
    if (url === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = url;
    if (token === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = token;
  }
});
