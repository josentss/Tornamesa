import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync, spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const load = src => import('data:text/javascript,' + encodeURIComponent(src));

// Shared in-memory "Redis". eval() emulates the budget script exactly as written
// in SPOTIFY_BUDGET_LUA and the cooldown script; concurrent callers share it.
const shared = { zset: [], cooldown: new Map(), now: () => Date.now() };
globalThis.__shared = shared;
const redisStub = `const Redis = { fromEnv() { const r = globalThis.__shared; return {
  async get(k) { return r.cooldown.get(k) ?? null; },
  async eval(script, [k], [a, b, c, d]) {
    if (script.includes('ZREMRANGEBYSCORE')) {
      const now = Number(a), window = Number(b), cap = Number(c);
      r.zset = r.zset.filter(e => e.score > now - window);
      r.zset.sort((x, y) => x.score - y.score);
      if (r.zset.length >= cap) {
        const idx = r.zset.length - cap;
        return [0, Math.max(1, r.zset[idx].score + window - now)];
      }
      r.zset.push({ score: now, member: d });
      return [1, 0];
    }
    return Number(a);
  } }; } };`;
const quotaSrc = read('../src/lib/spotifyQuota.js')
  .replace("import { Redis } from '@upstash/redis';", redisStub)
  .replace("import { rateLimit } from '@/lib/rateLimit';", 'const rateLimit = async () => ({ ok: true });');
process.env.UPSTASH_REDIS_REST_URL = 'https://x';
process.env.UPSTASH_REDIS_REST_TOKEN = 't';
delete process.env.SPOTIFY_CALLS_PER_30S;
const quota = await load(quotaSrc);
const reset = () => { shared.zset = []; shared.cooldown.clear(); };

test('default allowance is 6 per 30 s; tiers leave capacity for search and tracklists (high 6, medium 5, low 4)', () => {
  assert.equal(quota.spotifyGlobalLimit(), 6);
  assert.deepEqual(['high', 'medium', 'low'].map(quota.priorityLimit), [6, 5, 4]);
  assert.equal(quota.priorityLimit('unknown'), 4); // unrecognized priorities are treated as low
});

test('artist budget never exceeds its max (4) and always leaves two calls for search/tracklists', () => {
  const saved = process.env.SPOTIFY_CALLS_PER_30S;
  try {
    for (const [global, expected] of [[undefined, 4], [12, 4], [5, 3], [4, 2], [3, 1], [2, 1], [1, 1]]) {
      if (global === undefined) delete process.env.SPOTIFY_CALLS_PER_30S; else process.env.SPOTIFY_CALLS_PER_30S = String(global);
      assert.equal(quota.artistCallBudget(4), expected, 'global ' + global);
    }
  } finally { if (saved === undefined) delete process.env.SPOTIFY_CALLS_PER_30S; else process.env.SPOTIFY_CALLS_PER_30S = saved; }
});

test('concurrent low-priority calls from many instances cannot use the reserved capacity', async () => {
  reset();
  const lows = await Promise.all(Array.from({ length: 40 }, () => quota.reserveSpotifyRequest('low')));
  assert.equal(lows.filter(r => r.allowed).length, 4);
  // A search arriving right after still has its two calls.
  const highs = await Promise.all(Array.from({ length: 10 }, () => quota.reserveSpotifyRequest('high')));
  assert.equal(highs.filter(r => r.allowed).length, 2);
  assert.equal(shared.zset.length, 6); // never above the global allowance
});

test('mixed concurrent traffic never exceeds the global limit and denials carry a real wait', async () => {
  reset();
  const tiers = ['high', 'medium', 'low'];
  const results = await Promise.all(Array.from({ length: 60 }, (_, i) => quota.reserveSpotifyRequest(tiers[i % 3])));
  assert.ok(results.filter(r => r.allowed).length <= 6);
  const denied = results.find(r => !r.allowed);
  assert.equal(denied.reason, 'LOCAL_BUDGET');
  assert.ok(denied.retryAfter >= 1 && denied.retryAfter <= 30);
});

test('a longer cooldown still wins over the budget', async () => {
  reset();
  await quota.holdSpotifyRequests(600);
  const gate = await quota.reserveSpotifyRequest('high');
  assert.equal(gate.allowed, false);
  assert.equal(gate.reason, 'COOLDOWN');
  assert.equal(shared.zset.length, 0); // a paused call never consumes budget
  shared.cooldown.clear();
});

test('priority is stripped from fetch options and forwarded to every reservation (including the 401 retry)', async () => {
  const seen = [];
  const fetched = [];
  globalThis.__sp = {
    reserve: async priority => { seen.push(priority); return { allowed: true }; },
    record: async () => ({ reason: 'SPOTIFY_429', retryAfter: 60 }),
  };
  let n = 0;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('accounts.spotify.com')) return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }), { status: 200 });
    fetched.push(init);
    return new Response('{}', { status: n++ === 0 ? 401 : 200 });
  };
  process.env.SPOTIFY_CLIENT_ID = 'a'; process.env.SPOTIFY_CLIENT_SECRET = 'b';
  const src = read('../src/lib/spotify.js').replace(/import \{[^}]*\} from '@\/lib\/spotifyQuota';/,
    `const reserveSpotifyRequest = p => globalThis.__sp.reserve(p);
const recordSpotify429 = r => globalThis.__sp.record(r);
const logicalSpotifyEndpoint = () => 'x'; const logSpotifyCall = () => {};`);
  const mod = await load(src + '\n/*prio*/');
  await mod.spotifyFetch('https://api.spotify.com/v1/artists/x/albums', { priority: 'low' });
  assert.deepEqual(seen, ['low', 'low']);
  assert.ok(fetched.every(init => !('priority' in init)));
  seen.length = 0;
  await mod.spotifyFetch('https://api.spotify.com/v1/search?q=a');
  assert.deepEqual(seen, ['high']); // existing callers default to high
});

test('artist requests use medium for the first page and photo, low for continued discovery', () => {
  const page = read('../src/lib/artistPage.mjs');
  assert.match(page, /priority: 'medium' \}\);\n?/);
  assert.match(page, /priority: offset === 0 \? 'medium' : 'low'/);
  // Search, tracklists and everything else keep the default (high).
  for (const file of ['../src/app/api/albums/[id]/route.js', '../src/lib/albumResolve.js']) {
    assert.doesNotMatch(read(file), /priority:/);
  }
});

// Real Redis, only when redis-server is installed (skipped otherwise, e.g. CI images without it).
const haveRedis = spawnSync('redis-server', ['--version']).status === 0 && spawnSync('redis-cli', ['--version']).status === 0;
test('the Lua budget script behaves as specified on a real Redis', { skip: !haveRedis && 'redis-server not installed' }, async () => {
  const quotaModule = quota;
  const scriptFile = join(mkdtempSync(join(tmpdir(), 'budget-')), 'budget.lua');
  writeFileSync(scriptFile, quotaModule.SPOTIFY_BUDGET_LUA);
  const port = 17000 + Math.floor(Math.random() * 2000);
  const server = spawn('redis-server', ['--port', String(port), '--save', '', '--appendonly', 'no'], { stdio: 'ignore' });
  try {
    for (let i = 0; i < 40 && spawnSync('redis-cli', ['-p', String(port), 'ping'], { encoding: 'utf8' }).stdout.trim() !== 'PONG'; i++) {
      await new Promise(r => setTimeout(r, 100));
    }
    const run = (cap, now, member) => {
      const out = spawnSync('redis-cli', ['-p', String(port), '--eval', scriptFile, 'budget-test', ',', String(now), '30000', String(cap), member],
        { encoding: 'utf8' });
      assert.equal(out.status, 0, out.stderr);
      return out.stdout.split('\n').map(s => s.replace(/^\d+\) /, '').replace(/^\(integer\) /, '').trim()).filter(Boolean).map(Number);
    };
    const t = Date.now();
    assert.deepEqual(run(3, t, 'a'), [1, 0]);
    assert.deepEqual(run(3, t + 1, 'b'), [1, 0]);
    assert.deepEqual(run(3, t + 2, 'c'), [1, 0]);
    const denied = run(3, t + 10, 'd');
    assert.equal(denied[0], 0);
    assert.equal(denied[1], 30000 - 10); // wait until the oldest call leaves the window
    assert.deepEqual(run(5, t + 11, 'e'), [1, 0]); // a higher tier still fits
    assert.deepEqual(run(3, t + 30001, 'f'), [1, 0]); // window slid
  } finally { server.kill(); }
});
