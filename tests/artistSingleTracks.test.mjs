import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeArtistAlbums, loadArtistPage } from '../src/lib/artistPage.mjs';
import { createArtistDb } from '../src/lib/artistCatalog.mjs';

const id = n => String(n).padStart(22, '0');
const artistId = id(1);
const raw = (n, type, tracks, date) => ({ id: id(n), name: `R${n}`, album_type: type, total_tracks: tracks, release_date: date,
  artists: [{ id: artistId, name: 'Boris' }], images: [] });

test('a one-hour single-track single (Flood) is listed under Singles & EPs and All', () => {
  const items = [raw(2, 'single', 1, '2002'), raw(3, 'single', 4, '2003'), raw(4, 'compilation', 10, '2004'), raw(5, 'album', 8, '2005')];
  assert.deepEqual(normalizeArtistAlbums({ items }, 0, artistId, 'single').albums.map(a => a.id), [id(3), id(2)]);
  // 'all' requests only album,single from Spotify, so compilations never arrive there.
  assert.deepEqual(normalizeArtistAlbums({ items: items.filter(a => a.album_type !== 'compilation') }, 0, artistId, 'all').albums.map(a => a.id), [id(5), id(3), id(2)]);
  assert.deepEqual(normalizeArtistAlbums({ items }, 0, artistId, 'album').albums.map(a => a.id), [id(5)]);
});

test('single-track singles are persisted too, so local reads can find them', () => {
  const page = normalizeArtistAlbums({ items: [raw(2, 'single', 1, '2002')] }, 0, artistId, 'single');
  assert.deepEqual(page.rawAlbums.map(a => a.id), [id(2)]);
});

test('local query keeps every single and no longer filters by track count', async () => {
  const calls = [];
  const chain = new Proxy({}, { get: (_, name) => (...args) => { calls.push([name, ...args]); return name === 'range' ? Promise.resolve({ data: [], error: null }) : chain; } });
  const db = createArtistDb({ from: () => chain });
  await db.getLocalAlbums(artistId, 'single', 0, 11);
  await db.getLocalAlbums(artistId, 'all', 0, 11);
  assert.ok(calls.some(c => c[0] === 'eq' && c[1] === 'album_type' && c[2] === 'single'));
  assert.ok(calls.some(c => c[0] === 'in' && c[1] === 'album_type' && c[2].join() === 'album,single'));
  assert.ok(!calls.some(c => c[0] === 'gte' || c[0] === 'or'));
});

test('stale cached pages from before this change (v2 keys) are not reused', async () => {
  const requested = [];
  const remote = Object.assign(async () => null, {
    peek: async () => null,
    peekMany: async keys => { requested.push(...keys); return keys.map(() => null); },
    readCoverage: async () => null,
  });
  const db = { getArtist: async () => ({ spotify_id: artistId, name: 'Boris', fetched_at: new Date().toISOString() }), getLocalAlbums: async () => [] };
  await loadArtistPage({ db, remote, spotifyFetch: async () => assert.fail('no call'), persistAlbums: async () => ({}) }, { id: artistId, offset: 0, source: 'local', group: 'single' });
  assert.ok(requested.length > 0 && requested.every(k => k.startsWith('releases:v3:')));
});
