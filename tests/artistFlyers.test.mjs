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
