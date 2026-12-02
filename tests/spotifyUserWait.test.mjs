import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const load = src => import('data:text/javascript,' + encodeURIComponent(src));

// Loads spotify.js with a scripted gate; records reservations, fetches and log lines.
async function setup(gates) {
  const log = { reserved: [], fetched: 0, lines: [] };
  globalThis.__g = {
    reserve: async priority => { log.reserved.push(priority); return gates[Math.min(log.reserved.length - 1, gates.length - 1)]; },
    record: async () => ({ reason: 'SPOTIFY_429', retryAfter: 60 }),
    log: f => log.lines.push(f),
  };
  globalThis.fetch = async url => {
    if (String(url).includes('accounts.spotify.com')) return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }), { status: 200 });
    log.fetched++;
    return new Response('{}', { status: 200 });
  };
  process.env.SPOTIFY_CLIENT_ID = 'a'; process.env.SPOTIFY_CLIENT_SECRET = 'b';
  const src = read('../src/lib/spotify.js').replace(/import \{[^}]*\} from '@\/lib\/spotifyQuota';/,
    `const reserveSpotifyRequest = p => globalThis.__g.reserve(p);
const recordSpotify429 = r => globalThis.__g.record(r);
const logicalSpotifyEndpoint = () => 'x'; const logSpotifyCall = f => globalThis.__g.log(f);`);
  return { mod: await load(src + `\n/*${Math.random()}*/`), log };
}
const busy = (retryAfter, reason = 'LOCAL_BUDGET') => ({ allowed: false, retryAfter, reason });
const url = 'https://api.spotify.com/v1/search?q=a';

test('a search or tracklist waits a moment for a momentarily full budget instead of failing', async () => {
  const { mod, log } = await setup([busy(1), { allowed: true }]);
  const started = Date.now();
  const res = await mod.spotifyFetch(url);
  assert.equal(res.status, 200);
  assert.equal(log.fetched, 1);
  assert.deepEqual(log.reserved, ['high', 'high']);
  assert.ok(Date.now() - started >= 1000);
  assert.ok(log.lines.some(l => l.reason === 'WAITED' && l.retryAfter === 1));
});

test('it waits only once: a second denial is returned, not looped', async () => {
  const { mod, log } = await setup([busy(1)]);
  const res = await mod.spotifyFetch(url);
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('X-Tornamesa-Gate'), '1');
  assert.equal(log.reserved.length, 2);
  assert.equal(log.fetched, 0);
});

test('no waiting for long pauses, cooldowns or background priorities', async () => {
  for (const [options, gate] of [[{}, busy(9)], [{}, busy(1, 'COOLDOWN')], [{ priority: 'medium' }, busy(1)], [{ priority: 'low' }, busy(1)]]) {
    const { mod, log } = await setup([gate]);
    const started = Date.now();
    const res = await mod.spotifyFetch(url, options);
    assert.equal(res.status, 429);
    assert.equal(log.reserved.length, 1);
    assert.ok(Date.now() - started < 500);
  }
});
