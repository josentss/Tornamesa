import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
const load = (src) => import('data:text/javascript,' + encodeURIComponent(src));

// In-memory Upstash stand-in. eval() emulates the "extend, never shorten" script.
globalThis.__fakeRedis = { store: new Map(), fail: false, evals: 0 };
const redisStub = `const Redis = { fromEnv() { const r = globalThis.__fakeRedis; return {
  async get(k) { if (r.fail) throw new Error('down'); return r.store.get(k) ?? null; },
  async eval(_s, [k], [want, now]) { if (r.fail) throw new Error('down'); r.evals++;
    const cur = Number(r.store.get(k) || 0); const t = Math.max(cur, Number(want));
    r.store.set(k, t); return t; } }; } };`;
const quotaSrc = read('../src/lib/spotifyQuota.js')
  .replace("import { Redis } from '@upstash/redis';", redisStub)
  .replace("import { rateLimit } from '@/lib/rateLimit';", 'const rateLimit = async () => ({ ok: true });');

process.env.UPSTASH_REDIS_REST_URL = 'https://x';
process.env.UPSTASH_REDIS_REST_TOKEN = 't';
const quota = await load(quotaSrc);

const resp = (status, headers = {}, body = null) =>
  new Response(body ? JSON.stringify(body) : null, { status, headers });

test('retryAfterSeconds: missing/blank is null, never 0', () => {
  assert.equal(quota.retryAfterSeconds(null), null);
  assert.equal(quota.retryAfterSeconds(undefined), null);
  assert.equal(quota.retryAfterSeconds('  '), null);
  assert.equal(quota.retryAfterSeconds('-5'), null);
  assert.equal(quota.retryAfterSeconds('12'), 12);
  assert.equal(quota.retryAfterSeconds('0'), 0);
});

test('retryAfterSeconds: HTTP-date', () => {
  const now = Date.parse('2026-12-01T00:00:00Z');
  assert.equal(quota.retryAfterSeconds('Tue, 01 Dec 2026 00:01:30 GMT', now), 90);
  assert.equal(quota.retryAfterSeconds('Mon, 30 Nov 2026 00:00:00 GMT', now), 0);
});

test('429 without Retry-After uses conservative fallbacks (90s / 1800s quota)', async () => {
  const plain = await quota.recordSpotify429(resp(429));
  assert.equal(plain.reason, 'SPOTIFY_429');
  assert.equal(plain.retryAfter, 90);
  assert.equal(plain.retryAfterHeader, false);
  const q = await quota.recordSpotify429(resp(429, {}, { error: { reason: 'QUOTA_EXCEEDED' } }));
  assert.equal(q.reason, 'QUOTA_EXCEEDED');
  assert.equal(q.retryAfter, 1800);
});

test('short Retry-After never shortens a longer shared cooldown', async () => {
  globalThis.__fakeRedis.store.clear();
  await quota.holdSpotifyRequests(1500);
  const long = Number(globalThis.__fakeRedis.store.get('tornamesa:spotify:cooldown-v1'));
  await quota.recordSpotify429(resp(429, { 'Retry-After': '5' }));
  assert.equal(Number(globalThis.__fakeRedis.store.get('tornamesa:spotify:cooldown-v1')), long);
  assert.ok(globalThis.__fakeRedis.evals >= 2);
});

test('concurrent holds keep the latest deadline', async () => {
  globalThis.__fakeRedis.store.clear();
  await Promise.all([30, 600, 45, 10].map((s) => quota.holdSpotifyRequests(s)));
  const stored = Number(globalThis.__fakeRedis.store.get('tornamesa:spotify:cooldown-v1'));
  assert.ok(stored - Date.now() > 590 * 1000);
});

test('Redis down does not throw; instance cooldown still applies', async () => {
  globalThis.__fakeRedis.fail = true;
  try {
    await quota.holdSpotifyRequests(40);
    assert.ok((await quota.readSpotifyCooldown()) > 0);
    const gate = await quota.reserveSpotifyRequest();
    assert.equal(gate.allowed, false);
    assert.equal(gate.reason, 'COOLDOWN');
  } finally { globalThis.__fakeRedis.fail = false; }
});

test('logical endpoint strips ids and query; log has no secrets', () => {
  assert.equal(quota.logicalSpotifyEndpoint('https://api.spotify.com/v1/artists/4q3ewBCX7sLwd24euuV69X/albums?market=US&limit=10'), 'artists/:id/albums');
  assert.equal(quota.logicalSpotifyEndpoint('https://api.spotify.com/v1/search?q=secret'), 'search');
  const lines = [];
  const orig = console.info; console.info = (...a) => lines.push(a.join(' '));
  try { quota.logSpotifyCall({ endpoint: 'search', source: 'spotify', status: 200, durationMs: 12, token: 'SECRET' }); }
  finally { console.info = orig; }
  assert.match(lines[0], /"endpoint":"search"/);
  assert.doesNotMatch(lines[0], /SECRET/);
});

// spotifyFetch with stubbed quota + fetch
async function loadFetch({ allowSeq, statuses }) {
  const calls = { reserve: 0, fetch: 0 };
  globalThis.__sp = {
    reserve: async () => { const ok = allowSeq[calls.reserve++] ?? true; return ok ? { allowed: true } : { allowed: false, retryAfter: 30, reason: 'LOCAL_BUDGET' }; },
    record: async () => ({ reason: 'SPOTIFY_429', retryAfter: 60 }),
  };
  globalThis.fetch = async (url) => {
    if (String(url).includes('accounts.spotify.com')) return resp(200, {}, { access_token: 'tok', expires_in: 3600 });
    const status = statuses[calls.fetch++];
    return resp(status, status === 429 ? { 'Retry-After': '60' } : {}, {});
  };
  process.env.SPOTIFY_CLIENT_ID = 'a'; process.env.SPOTIFY_CLIENT_SECRET = 'b';
  const src = read('../src/lib/spotify.js').replace(/import \{[^}]*\} from '@\/lib\/spotifyQuota';/,
    `const reserveSpotifyRequest = () => globalThis.__sp.reserve();
const recordSpotify429 = (r) => globalThis.__sp.record(r);
const logicalSpotifyEndpoint = () => 'x'; const logSpotifyCall = () => {};`);
  return { mod: await load(src + `\n/*${Math.random()}*/`), calls };
}

test('401 retry reserves budget again and respects a local denial', async () => {
  const { mod, calls } = await loadFetch({ allowSeq: [true, false], statuses: [401, 200] });
  const res = await mod.spotifyFetch('https://api.spotify.com/v1/search?q=a');
  assert.equal(calls.reserve, 2);
  assert.equal(calls.fetch, 1);
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('X-Tornamesa-Gate'), '1');
});

test('401 retry proceeds when budget is available; 429 is never retried', async () => {
  const ok = await loadFetch({ allowSeq: [true, true], statuses: [401, 200] });
  assert.equal((await ok.mod.spotifyFetch('https://api.spotify.com/v1/search?q=a')).status, 200);
  assert.equal(ok.calls.reserve, 2);
  const limited = await loadFetch({ allowSeq: [true], statuses: [429, 200] });
  assert.equal((await limited.mod.spotifyFetch('https://api.spotify.com/v1/search?q=a')).status, 429);
  assert.equal(limited.calls.fetch, 1);
});
