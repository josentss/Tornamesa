import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rankArtists, matchArtist } from '../src/lib/artistRanking.mjs';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');

test('artists accumulate the listens of their albums, case-insensitively', () => {
  const ranked = rankArtists([
    { albumId: 'a', artist: 'Nsqk', count: 3 }, { albumId: 'b', artist: 'nsqk', count: 4 },
    { albumId: 'c', artist: 'Tyler, The Creator', count: 5 }, { albumId: 'd', artist: '', count: 99 },
  ]);
  assert.deepEqual(ranked.map(a => [a.rank, a.name, a.listens, a.albums]),
    [[1, 'Nsqk', 7, 2], [2, 'Tyler, The Creator', 5, 1]]);
  assert.equal(rankArtists(Array.from({ length: 9 }, (_, i) => ({ artist: 'x' + i, count: 1 }))).length, 5);
});

test('the number one keeps up to four covers, in ranking order', () => {
  const ranked = rankArtists(Array.from({ length: 6 }, (_, i) => ({ artist: 'x', count: 6 - i, cover: i === 1 ? null : 'c' + i })));
  assert.deepEqual(ranked[0].covers, ['c0', 'c2', 'c3', 'c4']);
});

test('the yearly summary asks for one face and the ranking for five', () => {
  assert.match(read('../src/app/api/og/yearly/route.js'), /card === 'artists' \? 5 : card === 'summary' \? 1 : 0/);
});

test('a photo is matched through listened albums only, never by name alone', () => {
  const credit = (album_id, spotify_id, name) => ({ album_id, artist: { spotify_id, name } });
  const credits = [credit('other', 'wrong', 'Nirvana'), credit('mine', 'right', 'Nirvana'), credit('mine2', 'else', 'Otro')];
  assert.equal(matchArtist('nirvana', ['mine'], credits).spotify_id, 'right');
  assert.equal(matchArtist('Nirvana', ['mine2'], credits), null);
});

test('only the owner can spend Spotify calls on flyers', () => {
  assert.match(read('../src/app/api/og/yearly/route.js'), /allowSpotify: viewer\?\.id === profile\.id/);
  const monthly = read('../src/app/api/profiles/username/%5Busername%5D/monthly-top/artists/route.js');
  assert.ok(monthly.indexOf('profile.id !== viewer.id') < monthly.indexOf('topArtistPhotos(supabase'));
});

// The real module with its server dependencies replaced.
async function loadPhotos(profileResult) {
  const url = p => new URL(p, import.meta.url).href;
  globalThis.__flyer = profileResult;
  const source = read('../src/lib/topArtistPhotos.js')
    .replace("from '@/lib/artistPage.mjs'", `from '${url('../src/lib/artistPage.mjs')}'`)
    .replace("from '@/lib/artistRanking.mjs'", `from '${url('../src/lib/artistRanking.mjs')}'`)
    .replace(/import \{ spotifyFetch \}.*\n/, 'const spotifyFetch = async () => ({ ok: false });\n')
    .replace(/import \{ upsertAlbumFromSpotify \}.*\n/, 'const upsertAlbumFromSpotify = async () => {};\n')
    .replace(/import \{ createArtistDb \}.*\n/, 'const createArtistDb = () => ({});\n')
    .replace(/import \{ loadArtistPage, /, "const loadArtistPage = async (_, { id }) => globalThis.__flyer[id];\nimport { ")
    .replace(/import \{ sharedArtistRemote \}.*\n/, 'const sharedArtistRemote = () => null;\n');
  return (await import('data:text/javascript,' + encodeURIComponent(source + '\n//' + Math.random()))).topArtistPhotos;
}

test('photos left out by the Spotify allowance are reported as pending, answered ones are not', async () => {
  const rows = ['ok', 'denied', 'faceless'].map(spotify_id => ({ album_id: spotify_id, artist: { spotify_id, name: spotify_id, image_url: null, fetched_at: null } }));
  const supabase = { from: () => ({ select: () => ({ eq: () => ({ in: async () => ({ data: rows }) }) }) }) };
  const photos = await loadPhotos({
    ok: { artist: { imageUrl: 'https://i.scdn.co/image/a' } },
    denied: { artist: { imageUrl: null }, profilePending: true },
    faceless: { artist: { imageUrl: null } },
  });
  // The last one has no saved credits yet and its album lookup was refused.
  const artists = ['ok', 'denied', 'faceless', 'unknown'].map(name => ({ name, albumIds: [name] }));
  let pending;
  const result = await photos(supabase, artists, { allowSpotify: true, onPending: n => { pending = n; } });
  assert.deepEqual(result, ['https://i.scdn.co/image/a', null, null, null]);
  assert.equal(pending, 2);
});
