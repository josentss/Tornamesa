import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadArtistPage, parseArtistRequest, normalizeArtistAlbums, ARTIST_CALLS_PER_30S } from '../src/lib/artistPage.mjs';
import { emptyShelf, mergeReleasePage, nextAutoRequest, waitSeconds, MAX_LOCAL_PAGES, MAX_SPOTIFY_PAGES } from '../src/lib/artistDiscography.mjs';
const id = n => String(n).padStart(22, '0');
const artistId = id(1);
const row = { spotify_id: artistId, name: 'Artist', fetched_at: null };
const local = n => ({ spotify_id: id(n), title: `Saved ${n}`, artist: 'Artist', album_type: 'album', total_tracks: 8, release_date: '2020' });
const input = (source, offset = 0) => ({ id: artistId, source, offset, group: 'album' });
const remoteAlbum = n => ({ id: id(n), name: `New ${n}`, album_type: 'album', total_tracks: 8, release_date: '2026', artists: [{ id: artistId, name: 'Artist' }] });
const remotePage = (offset, albums, nextOffset, limited = false) => ({ source: 'spotify', offset, albums, nextOffset, limited });
const shelf = (extra = {}) => ({ ...emptyShelf(), loaded: true, ...extra });

test('cold local discography performs zero Spotify calls and returns saved albums', async () => {
  const result = await loadArtistPage({ db: { getArtist: async () => row, getLocalAlbums: async () => [local(2)] }, remote: () => assert.fail('remote'), spotifyFetch: () => assert.fail('Spotify') }, input('local'));
  assert.equal(result.albums[0].id, id(2)); assert.equal(result.remoteNextOffset, 0);
});
test('profile request is isolated from releases and rejects pagination', async () => {
  assert.equal(parseArtistRequest(artistId, new URLSearchParams('source=profile&offset=10')), null);
  assert.equal(parseArtistRequest(artistId, new URLSearchParams('source=profile')).source, 'profile');
  let calls = 0;
  const result = await loadArtistPage({ db: { getArtist: async () => row, updateArtist: async () => {} }, remote: async (key, load) => { assert.match(key, /^profile:/); return load(); }, spotifyFetch: async url => { calls++; assert.match(url, new RegExp('/artists/' + artistId + '$')); return { ok: true, json: async () => ({ id: artistId, name: 'Artist', images: [] }) }; } }, input('profile'));
  assert.equal(result.source, 'profile'); assert.equal(calls, 1); assert.equal(result.albums, undefined);
});
test('new remote releases are fetched without another profile lookup and persisted', async () => {
  let calls = 0, persisted = 0;
  const result = await loadArtistPage({ db: { getArtist: async () => row }, remote: async (key, load) => load(), spotifyFetch: async url => { calls++; assert.match(url, /\/albums\?/); return { ok: true, json: async () => ({ items: [remoteAlbum(3)], next: null }) }; }, persistAlbums: async (mapped, raw) => { persisted++; assert.equal(raw[0].id, id(3)); } }, input('spotify'));
  assert.equal(calls, 1); assert.equal(persisted, 1); assert.equal(result.albums[0].id, id(3));
});
test('cached and stored releases merge by ID and fill gaps without losing local values', async () => {
  const remote = () => assert.fail('outbound');
  const cached = { id: id(2), title: 'Cached', coverUrl: 'https://i.scdn.co/image/test', releaseDate: '2019' };
  remote.peek = async () => ({ albums: [cached, { id: id(3), title: 'New', releaseDate: '2026' }], nextOffset: null });
  const result = await loadArtistPage({ db: { getArtist: async () => row, getLocalAlbums: async () => [local(2)] }, remote, spotifyFetch: () => assert.fail('Spotify') }, input('local'));
  assert.deepEqual(result.albums.map(x => x.id), [id(3), id(2)]); assert.equal(result.albums[1].coverUrl, cached.coverUrl); assert.equal(result.albums[1].title, 'Saved 2'); assert.equal(result.albums[1].releaseDate, '2020'); assert.equal(result.remoteNextOffset, null);
});
test('transient local database failure never becomes an empty successful catalog', async () => {
  await assert.rejects(loadArtistPage({ db: { getArtist: async () => row, getLocalAlbums: async () => { throw Error('offline'); } }, remote: () => assert.fail('remote') }, input('local')), /offline/);
});
test('full listing exhausts local pages first and resumes remote pages within a bounded visit allowance', () => {
  assert.deepEqual(nextAutoRequest(shelf({ localNext: 10 }), 'all'), { source: 'local', offset: 10 });
  assert.equal(nextAutoRequest(shelf({ localNext: 200 }), 'all', { local: MAX_LOCAL_PAGES, spotify: 0 }), null);
  assert.equal(MAX_SPOTIFY_PAGES.all, 20); assert.equal(MAX_SPOTIFY_PAGES.preview, 2);
  assert.equal(nextAutoRequest(shelf({ remoteNext: 20 }), 'all', { local: 0, spotify: 20 }), null);
  assert.equal(nextAutoRequest(shelf({ remoteNext: 20 }), 'all', { local: 0, spotify: 2 })?.source, 'spotify');
  assert.deepEqual(nextAutoRequest(shelf({ remoteNext: 20 }), 'all'), { source: 'spotify', offset: 20 });
});
test('429 preserves results and cursor, empty filtered page advances and retry budget is bounded', () => {
  const a = mergeReleasePage(shelf(), remotePage(0, [{ id: id(2) }], 10));
  assert.deepEqual(mergeReleasePage(a, remotePage(10, [], 10, true)), a);
  const page = normalizeArtistAlbums({ items: [{ ...remoteAlbum(3), album_type: 'compilation', total_tracks: 12 }], next: 'next' }, 10, artistId, 'single');
  assert.deepEqual(page.albums, []); assert.equal(page.nextOffset, 20);
  assert.equal(mergeReleasePage(a, remotePage(10, page.albums, page.nextOffset)).remoteNext, 20);
  assert.equal(waitSeconds(30, 2), null); assert.equal(ARTIST_CALLS_PER_30S, 3);
});
