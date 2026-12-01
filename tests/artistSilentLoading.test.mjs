import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { autoResumeDelay, visitState, grantManualPages, MAX_AUTO_RESUMES, MAX_ERROR_RESUMES, MAX_RESUME_SECONDS, VISIT_MS } from '../src/lib/artistDiscography.mjs';
import { createArtistRemote } from '../src/lib/artistPage.mjs';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');

test('a quota pause resumes by itself: bounded delay, bounded count', () => {
  assert.equal(autoResumeDelay(25, 0), 25);
  assert.equal(autoResumeDelay(1, 0), 2);                       // never sooner than 2 s
  assert.equal(autoResumeDelay(1800, 0), MAX_RESUME_SECONDS);   // long cooldowns are re-checked cheaply
  for (const missing of [null, undefined, 0, -3, 'x']) assert.equal(autoResumeDelay(missing, 0), 15);
  assert.equal(autoResumeDelay(10, MAX_AUTO_RESUMES - 1), 10);
  assert.equal(autoResumeDelay(10, MAX_AUTO_RESUMES), null);    // exhausted: only then the person sees it
  assert.equal(autoResumeDelay(5, MAX_ERROR_RESUMES, MAX_ERROR_RESUMES), null);
});

test('visit allowance is shared per artist, expires, and manual Load more grants a few pages', () => {
  const visits = new Map();
  const a = visitState(visits, 'x', 1000);
  a.spotify = 12; a.resumes = 3;
  assert.equal(visitState(visits, 'x', 2000), a);               // same visit, same counters
  assert.equal(visitState(visits, 'y', 2000).spotify, 0);        // other artist is independent
  grantManualPages(a);
  assert.deepEqual([a.spotify, a.resumes], [2, 0]);
  grantManualPages(a);
  assert.equal(a.spotify, 0);                                    // never negative
  const fresh = visitState(visits, 'x', 1000 + VISIT_MS + 1);
  assert.notEqual(fresh, a);
  assert.equal(fresh.spotify, 0);
});

test('visit map stays bounded', () => {
  const visits = new Map();
  for (let i = 0; i < 80; i++) visitState(visits, 'a' + i);
  assert.ok(visits.size <= 50);
});

test('hook never shows the error for a quota pause until resumes are exhausted', () => {
  const hook = read('../src/components/artist/useArtistSection.js');
  assert.match(hook, /if \(!resume\(result\.retryAfter\)\) setStopped\(true\)/);
  assert.match(hook, /if \(!resumed\) \{ setError\(err\); setStopped\(true\); \}/);
  assert.match(hook, /clearTimeout\(deferredRef\.current\)/);
  assert.doesNotMatch(hook, /setInterval/);
  const releases = read('../src/components/artist/ArtistReleasesClient.jsx');
  assert.match(releases, /busy \|\| waiting/);
  assert.match(releases, /incomplete = shelf\.loaded && !busy && !waiting/);
});

// Identical in-flight requests are shared instead of reported as a pause.
test('a request that finds an identical one in flight reuses its result without a Spotify call', async () => {
  const store = new Map();
  const redis = { get: async k => store.get(k) ?? null, set: async (k, v, o = {}) => (o.nx && store.has(k) ? null : (store.set(k, v), 'OK')), ttl: async () => 20 };
  let reserved = 0;
  const remote = createArtistRemote({ redis, reserve: async () => { reserved++; return { allowed: true }; }, pollMs: 5, pollTries: 6 });
  const key = 'releases:v2:single:US:x:0';
  store.set('tornamesa:spotify:artist-page:v1:' + key + ':attempt', 'other-lease');
  setTimeout(() => store.set('tornamesa:spotify:artist-page:v1:' + key + ':data', { albums: [{ id: 'a' }], nextOffset: null }), 12);
  const waits = [];
  const page = await remote(key, async () => assert.fail('must not call Spotify'), s => waits.push(s));
  assert.deepEqual(page, { albums: [{ id: 'a' }], nextOffset: null });
  assert.equal(reserved, 0);
  assert.deepEqual(waits, []);
});

test('if the in-flight request never delivers, the short wait is reported as before', async () => {
  const store = new Map();
  const redis = { get: async k => store.get(k) ?? null, set: async (k, v, o = {}) => (o.nx && store.has(k) ? null : (store.set(k, v), 'OK')), ttl: async () => 9 };
  const remote = createArtistRemote({ redis, reserve: async () => ({ allowed: true }), pollMs: 1, pollTries: 3 });
  store.set('tornamesa:spotify:artist-page:v1:k:attempt', 'other');
  const waits = [];
  assert.equal(await remote('k', async () => assert.fail('no call'), s => waits.push(s)), null);
  assert.deepEqual(waits, [9]);
});
