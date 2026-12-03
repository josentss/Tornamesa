import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isTracklistPaused, tracklistRetryDelay, tracklistRetryJitter, MAX_TRACKLIST_RETRIES } from '../src/lib/tracklistRetry.mjs';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');

test('basic details with a pause hint count as paused; real tracklists, 404s and plain fallbacks do not', () => {
  assert.equal(isTracklistPaused({ metadataStatus: 'basic', retryAfter: 12, tracks: [] }), true);
  assert.equal(isTracklistPaused({ metadataStatus: 'basic', retryAfter: 12 }), true);
  assert.equal(isTracklistPaused({ metadataStatus: 'basic', tracks: [] }), false);          // e.g. 404: nothing to wait for
  assert.equal(isTracklistPaused({ metadataStatus: 'complete', retryAfter: 12, tracks: [{}] }), false);
  assert.equal(isTracklistPaused({ metadataStatus: 'basic', retryAfter: 12, tracks: [{ name: 'a' }] }), false);
  assert.equal(isTracklistPaused(null), false);
});

test('retry delay follows the announced pause within 3-30 s and stops after the allowance', () => {
  assert.equal(tracklistRetryDelay(9, 0), 9);
  assert.equal(tracklistRetryDelay(1, 0), 3);
  assert.equal(tracklistRetryDelay(1800, 0), 30);
  for (const bad of [null, undefined, 0, -4, 'x']) assert.equal(tracklistRetryDelay(bad, 0), 5);
  assert.equal(tracklistRetryDelay(5, MAX_TRACKLIST_RETRIES - 1), 5);
  assert.equal(tracklistRetryDelay(5, MAX_TRACKLIST_RETRIES), null);
});

test('album route marks quota pauses and timeouts as retryable, but not a 404', () => {
  const route = read('../src/app/api/albums/[id]/route.js');
  assert.match(route, /res\.status === 429\) return fallback\(pauseSeconds\(res\.headers\.get\('Retry-After'\), 15\)\)/);
  assert.match(route, /return fallback\(res\.status >= 500 \? 5 : null\)/);
  assert.match(route, /album detail fallback[\s\S]*return fallback\(5\)/);
  // The explicit offline mode stays a plain fallback (no retry hint).
  assert.match(route, /searchParams\.get\('local'\) === '1'\) return fallback\(\)/);
});

test('album page retries by itself, boundedly, and says so instead of announcing a failure', () => {
  const page = read('../src/app/album/[id]/page.js');
  assert.match(page, /isTracklistPaused\(data\)/);
  assert.match(page, /tracklistRetryDelay\(data\.retryAfter, n\)/);
  assert.match(page, /Loading tracklist…/);
  assert.doesNotMatch(page, /setInterval/);
});

test('retries are not cut short by one failed request, bypass HTTP caches and are spread out', () => {
  const page = read('../src/app/album/[id]/page.js');
  assert.doesNotMatch(page, /catch \{\s*break;/);
  assert.match(page, /tracklistRetryJitter\(seconds\)/);
  assert.match(read('../src/lib/api.js'), /getAlbumDetails: \(id\) => fetchApi\(`\/api\/albums\/\$\{id\}`, \{ cache: 'no-store' \}\)/);
  assert.equal(MAX_TRACKLIST_RETRIES, 12);
  assert.equal(tracklistRetryJitter(10, () => 1), 5);
  assert.equal(tracklistRetryJitter(2, () => 1), 2);
  assert.equal(tracklistRetryJitter(10, () => 0), 0);
});
