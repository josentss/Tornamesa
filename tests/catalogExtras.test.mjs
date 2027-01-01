import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const load = (source) => import('data:text/javascript,' + encodeURIComponent(source));
const { CATALOG_EXTRAS, matchCatalogExtras, matchExactCatalogExtraId, resolveCatalogExtras, MAX_EXTRA_REMOTE_PER_SEARCH } =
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

test('GDS PEE spelling variants are precise, while band queries remain broad', () => {
  for (const q of ["gds pee", "G_d’s Pee AT STATE’S END!", "g d s pee", "gods pee", "gd's pee", "state's end", "gds pee gybe"]) {
    assert.equal(matchExactCatalogExtraId(q), ids[6], q);
    assert.equal(matchCatalogExtras(q)[0], ids[6], q);
  }
  assert.equal(matchExactCatalogExtraId('gybe'), null);
  assert.equal(matchExactCatalogExtraId('godspeed you black emperor'), null);
});

test('specific aliases never spend an extra quota slot on unrelated band releases', async () => {
  const f = fixture();
  const found = await resolveCatalogExtras('gds pee gybe', { ...f.options, exactOnly: true });
  assert.deepEqual(found.map(a => a.id), [ids[6]]);
  assert.deepEqual(f.attempts, [ids[6]]);
});

// Run the actual route with isolated dependencies, so tests cover execution
// order, not just a copy of the route's algorithm or static source patterns.
async function routeFixture({ missing = false, fresh = false, localOnly = false } = {}) {
  const f = fixture({ initial: localOnly ? [ids[6]] : [], fail: missing ? [ids[6]] : [] });
  const calls = [];
  const other = Array.from({length: 10}, (_, i) => ({
    id: 'other-' + i, title: 'Unrelated ' + i, artist: 'Other', albumType: 'album',
  }));
  const key = '__catalogExtraRouteFixture';
  globalThis[key] = {
    NextResponse: { json: (data, init) => new Response(JSON.stringify(data), init) },
    matchExactCatalogExtraId, resolveCatalogExtras,
    createSupabaseServer: () => ({}),
    attachAlbumArtistCredits: async (_, albums) => albums,
    extractSpotifyAlbumId: q => /^[A-Za-z0-9]{22}$/.test(q) ? q : null,
    getAlbumByIdResolved: async (id, options) => {
      if (localOnly) {
        assert.equal(options?.allowSpotify, false);
        return f.db.get(id) || null;
      }
      calls.push('id:' + id); return f.options.resolveRemote(id);
    },
    searchLocalAlbums: async () => [],
    searchSpotifyAlbums: async () => { assert.equal(localOnly, false); calls.push('search'); return other; },
    getLocalAlbumsByIds: f.options.loadLocal,
    dedupeAlbums: albums => [...new Map(albums.map(a => [a.id, a])).values()],
    normalizeSearchType: type => type || 'all',
    matchesAlbumType: (a, type) => type === 'all' || a.albumType === type,
    rateLimit: async () => ({ok:true}), clientKey: () => 'test',
    rateLimitResponse: () => assert.fail('unexpected rate limit'),
    reserveAlbumSearch: async () => { assert.equal(localOnly, false); return {fetchRemote: !fresh, reason: fresh ? 'recently-refreshed' : 'new'}; },
    confirmAlbumSearchSuccess: async () => {},
    getRecentAlbumSearchIds: async () => { assert.equal(localOnly, false); return []; },
    reserveCatalogExtra: async id => { assert.equal(localOnly, false); return f.options.reserve(id); },
  };
  const source = read('../src/app/api/search/route.js').replace(/^import[\s\S]*?;\n/gm, '');
  const bindings = 'const {' + Object.keys(globalThis[key]).join(',') + '} = globalThis.' + key + ';\n';
  try {
    const { GET } = await load(bindings + source + '\n// fixture ' + Math.random());
    return { call: (q, type='all') => GET(new Request('https://example.test/api/search?q=' + encodeURIComponent(q) + '&type=' + type + (localOnly ? '&scope=local' : ''))), calls };
  } finally {
    delete globalThis[key];
  }
}

test('exact GDS PEE lookup gets the first quota slot and first result; freshness search still runs', async () => {
  const f = await routeFixture();
  const response = await f.call('gds pee');
  const albums = await response.json();
  assert.deepEqual(f.calls, ['id:' + ids[6], 'search']);
  assert.equal(albums[0].id, ids[6]);
  assert.equal(response.headers.get('X-Search-Catalog-Extra'), 'resolved');
  assert.ok(albums.length <= 15);
});

test('exact lookup works independently of regular search freshness; missing ID is not retried', async () => {
  const fresh = await routeFixture({ fresh: true });
  assert.equal((await (await fresh.call('gds pee')).json())[0].id, ids[6]);
  assert.deepEqual(fresh.calls, ['id:' + ids[6]]);
  const missing = await routeFixture({ missing: true });
  const response = await missing.call('gds pee');
  assert.deepEqual(missing.calls, ['id:' + ids[6], 'search']);
  assert.equal(response.headers.get('X-Search-Catalog-Extra'), 'unresolved');
  assert.equal((await response.json()).length, 10);
});

test('broad band searches retain normal search-first order and two-attempt cap', async () => {
  const f = await routeFixture();
  await f.call('gybe');
  assert.deepEqual(f.calls, ['search', 'id:' + ids[0], 'id:' + ids[1]]);
});

test('local previews return saved curated results and direct IDs without Spotify or freshness reservations', async () => {
  const f = await routeFixture({ localOnly: true });
  for (const query of ['gds pee', 'gybe', ids[6]]) {
    const response = await f.call(query);
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).map(a => a.id), [ids[6]]);
  }
  assert.deepEqual(f.calls, []);
  const hidden = await f.call(ids[4]);
  assert.deepEqual(await hidden.json(), []);
});
