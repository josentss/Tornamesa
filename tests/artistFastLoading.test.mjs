import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createArtistRemote, loadArtistPage } from '../src/lib/artistPage.mjs';
import { foregroundRetryDelay, deferredRetryDelay, emptyShelf, mergeReleasePage, nextAutoRequest } from '../src/lib/artistDiscography.mjs';

const id = n => String(n).padStart(22, '0');
const artistId = id(1);
const album = n => ({ id: id(n), title: `Release ${n}`, albumType: 'album', releaseDate: '2020' });
const key = offset => `tornamesa:spotify:artist-page:v1:releases:v2:album:US:${artistId}:${offset}:data`;
const input = { id: artistId, offset: 0, group: 'album', source: 'local' };
const db = { getArtist: async () => ({ spotify_id: artistId, name: 'Artist', fetched_at: null }), getLocalAlbums: async () => [] };
function fixture(values, error = false) {
  let batches = 0;
  const remote = createArtistRemote({ redis: {
    get: () => assert.fail('No serial Redis reads'),
    mget: async (...keys) => { batches++; assert.equal(keys.length, 20); if (error) throw Error('offline'); return keys.map(k => values[k] ?? null); },
  }, reserve: () => assert.fail('No outbound reservation') });
  return { run: () => loadArtistPage({ db, remote, spotifyFetch: () => assert.fail('No Spotify') }, input), batches: () => batches };
}
test('loads the contiguous cached discography with a single Redis round trip', async () => {
  const f = fixture({ [key(0)]: { albums: [album(2)], nextOffset: 10 }, [key(10)]: { albums: [album(3)], nextOffset: null } });
  const result = await f.run();
  assert.equal(f.batches(), 1); assert.deepEqual(result.albums.map(a => a.id), [id(2), id(3)]); assert.equal(result.remoteNextOffset, null);
});
test('cache gaps preserve the next remote offset instead of skipping unknown releases', async () => {
  const f = fixture({ [key(0)]: { albums: [album(2)], nextOffset: 10 }, [key(20)]: { albums: [album(3)], nextOffset: null } });
  const result = await f.run(); assert.equal(result.remoteNextOffset, 10); assert.deepEqual(result.albums.map(a => a.id), [id(2)]);
});
test('Redis batch failure does not trigger twenty serial reads or Spotify', async () => {
  const f = fixture({}, true); const result = await f.run(); assert.equal(f.batches(), 1); assert.equal(result.remoteNextOffset, 0); assert.deepEqual(result.albums, []);
});
test('malformed cached continuation is not mistaken for a complete catalog', async () => {
  const f = fixture({ [key(0)]: { albums: [album(2)], nextOffset: 20 } });
  const result = await f.run(); assert.equal(result.remoteNextOffset, 0);
});
test('foreground waits never exceed two seconds and only retry once', () => {
  assert.equal(foregroundRetryDelay(1.2, 0), 2); assert.equal(foregroundRetryDelay(2, 1), null);
  for (const n of [30, 60, 120, null, undefined, -1]) assert.equal(foregroundRetryDelay(n, 0), null);
});
test('quota denial preserves the list and Load more cursor', () => {
  const shelf = mergeReleasePage(emptyShelf(), { source: 'local', offset: 0, albums: [album(2)], nextOffset: null, remoteNextOffset: 10 });
  const denied = mergeReleasePage(shelf, { source: 'spotify', offset: 10, limited: true, nextOffset: 10, albums: [] });
  assert.deepEqual(denied, shelf); assert.deepEqual(nextAutoRequest(denied, 'all'), { source: 'spotify', offset: 10 });
});
test('full listing restores preview results and the photo starts without waiting for the release shelf', () => {
  const hook = readFileSync(new URL('../src/components/artist/useArtistSection.js', import.meta.url), 'utf8');
  assert.match(hook, /recall\(key\) \|\| \(mode === 'all' \? recall/);
  assert.match(hook, /if \(!enabled \|\| group !== 'album' \|\| mode !== 'preview'\) return/);
  assert.match(hook, /foregroundRetryDelay\(result.retryAfter, waits\+\+\)/);
  assert.match(hook, /finally \{[\s\S]*setBusy\(false\)/);
});

test('deferred retry respects the announced interval, is bounded and cancels on navigation', () => {
  assert.equal(deferredRetryDelay(15, true), 15);
  assert.equal(deferredRetryDelay(30, true), 30);
  assert.equal(deferredRetryDelay(31, true), null);
  assert.equal(deferredRetryDelay(15, false), null);
  assert.equal(deferredRetryDelay(null, true), null);
  const hook = readFileSync(new URL('../src/components/artist/useArtistSection.js', import.meta.url), 'utf8');
  assert.match(hook, /loadCycle\(false\)/);
  assert.match(hook, /clearTimeout\(deferredRef.current\)/);
});
