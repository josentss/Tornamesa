import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { artistQuery, matchScore, artistsFromSpotify, searchArtists } from '../src/lib/artistSearch.mjs';
import { rankArtists } from '../src/lib/artistRanking.mjs';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const id = c => c.repeat(22);
const photo = 'https://i.scdn.co/image/abc';
const row = (c, name, image_url = photo, count = 1) => ({ spotify_id: id(c), name, image_url, album_artists: [{ count }] });

function database(rows) {
  const writes = [];
  const like = pattern => new RegExp('^' + pattern.replace(/\\(.)|(%)|([.*+?^${}()|[\]])/g,
    (m, escaped, any, special) => escaped ? '\\' + escaped : any ? '.*' : '\\' + special) + '$', 'i');
  return { writes, from: () => ({
    select: () => ({
      ilike: (_, pattern) => ({ limit: async () => ({ data: rows.filter(r => like(pattern).test(r.name)) }) }),
      in: async (_, ids) => ({ data: rows.filter(r => ids.includes(r.spotify_id)) }),
    }),
    upsert: async (values, options) => { writes.push({ values, options }); return {}; },
  }) };
}
function deps(rows, items = [], { status = 200, fetchRemote = true, recent = [] } = {}) {
  const calls = [], confirmed = [], supabase = database(rows);
  return { calls, confirmed, supabase,
    spotifyFetch: async (url, options) => { calls.push({ url, options });
      return { ok: status === 200, status, json: async () => ({ artists: { items } }) }; },
    freshness: { reserve: async () => ({ fetchRemote }), recentIds: async () => recent,
      confirm: async (_, ids) => confirmed.push(ids) } };
}
const spotifyArtist = (c, name, url = photo) => ({ id: id(c), name, images: url ? [{ url }] : [] });

test('links, IDs and one letter are not artist searches', () => {
  for (const value of ['a', 'https://open.spotify.com/album/x', 'spotify:artist:x', id('a')]) assert.equal(artistQuery(value), null);
  assert.equal(artistQuery('  Tyler,   The Creator '), 'Tyler, The Creator');
  assert.deepEqual(['Álvaro Díaz', 'Alvaro Diaz Trio', 'DJ Alvaro Diaz', 'Otro'].map(n => matchScore('alvaro diaz', n)), [3, 2, 1, 0]);
});

test('a saved artist with a photo is answered without Spotify; homonyms by saved releases', async () => {
  const d = deps([row('a', 'Nirvana', photo, 1), row('b', 'Nirvana', photo, 9), row('c', 'Nirvana UK')]);
  const { artists } = await searchArtists(d, 'nirvana');
  assert.deepEqual(artists.map(a => a.id), [id('b'), id('a'), id('c')]);
  assert.equal(d.calls.length, 0);
});

test('otherwise one medium priority Spotify call, saved before being shown', async () => {
  const d = deps([row('a', 'Radiohead Tribute')], [spotifyArtist('b', 'Radiohead'), spotifyArtist('c', 'Radio Dept', null),
    { id: 'bad', name: 'x' }]);
  const { artists } = await searchArtists(d, 'radiohead');
  assert.deepEqual(artists.map(a => a.name), ['Radiohead', 'Radio Dept', 'Radiohead Tribute']);
  assert.equal(d.calls.length, 1);
  assert.equal(d.calls[0].options.priority, 'medium');
  assert.match(d.calls[0].url, /type=artist&limit=5/);
  const [withPhoto, without] = d.supabase.writes;
  assert.equal(withPhoto.options.ignoreDuplicates, false);
  assert.ok(withPhoto.values[0].fetched_at);
  // No photo: never overwrite what is stored.
  assert.deepEqual(without, { values: [{ spotify_id: id('c'), name: 'Radio Dept' }], options: { onConflict: 'spotify_id', ignoreDuplicates: true } });
  assert.deepEqual(d.confirmed, [[id('b'), id('c')]]);
});

test('a recent search reuses its IDs; a failed one keeps saved artists and is not marked fresh', async () => {
  const cached = deps([row('b', 'Boris', null)], [], { fetchRemote: false, recent: [id('b')] });
  assert.deepEqual((await searchArtists(cached, 'bori')).artists.map(a => a.id), [id('b')]);
  assert.equal(cached.calls.length, 0);
  const down = deps([row('a', 'Boris', null)], [], { status: 429 });
  const result = await searchArtists(down, 'boris');
  assert.equal(result.failed, true);
  assert.deepEqual(result.artists.map(a => a.id), [id('a')]);
  assert.deepEqual(down.confirmed, []);
});

test('unsafe image links are dropped and search characters are literal', async () => {
  assert.equal(artistsFromSpotify({ artists: { items: [spotifyArtist('a', 'x', 'http://evil.test/a')] } })[0].imageUrl, null);
  const d = deps([row('a', '100 gecs'), row('b', '100% Pure')]);
  assert.deepEqual((await searchArtists(d, '100%')).artists.map(a => a.name), ['100% Pure']);
});

test('the search page shows artists apart from albums and the monthly tile counts like the ranking', () => {
  assert.match(read('../src/app/search/page.js'), /<ArtistResults artists=\{artists\} \/>/);
  assert.match(read('../src/app/api/search/artists/route.js'), /rateLimit\(clientKey\(request, 'artist-search'\)/);
  assert.match(read('../src/app/[username]/monthly-top/page.js'), /uniqueArtists: rankArtists\(list, Infinity\)\.length/);
  assert.equal(rankArtists([{ artist: 'Tyler, The Creator', count: 1 }, { artist: 'Simon & Garfunkel', count: 1 }], Infinity).length, 2);
});
