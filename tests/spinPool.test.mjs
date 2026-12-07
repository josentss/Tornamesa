import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSpinPool } from '../src/lib/spinPool.mjs';

test('suggests only albums friends rate high and you have not logged', () => {
  const pool = buildSpinPool({
    ownHistory: [{ albums: { spotify_id: 'heard' } }],
    friendsReviews: [
      { album: { id: 'a', title: 'A', artist: 'X', cover: 'c' }, username: 'sosa', rating: 9, reviewText: 'great' },
      { album: { id: 'heard', title: 'H', artist: 'X' }, username: 'sosa', rating: 10 },
      { album: { id: 'low', title: 'L', artist: 'X' }, username: 'sosa', rating: 5 },
    ],
    feed: [
      { album_id: 'b', album_title: 'B', artist_name: 'Y', album_cover: 'c', username: 'teo', rating: 8 },
      { album_id: 'a', album_title: 'A', artist_name: 'X', username: 'teo', rating: 9 },
      { album_title: 'no id', rating: 9 },
    ],
  });
  assert.deepEqual(pool.map((x) => x.id).sort(), ['a', 'b']);
  // The version with a written review wins over the bare rating.
  assert.equal(pool.find((x) => x.id === 'a').text, 'great');
});

test('missing or unrated data gives an empty pool', () => {
  assert.deepEqual(buildSpinPool(), []);
  assert.deepEqual(
    buildSpinPool({ feed: [{ album_id: 'z', album_title: 'Z', rating: null }] }),
    []
  );
});
