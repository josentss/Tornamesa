import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/lib/yearMatch.js', import.meta.url), 'utf8');
const { yearMatch, matchCards } = await import('data:text/javascript,' + encodeURIComponent(source));

test('two years are compared by the records and artists both kept', () => {
  const theirs = { year: 2026, username: 'b', albums: [{ albumId: '1', count: 30 }, { albumId: '2', count: 9 }],
    topArtists: [{ name: 'X' }, { name: 'Y' }] };
  const own = { username: 'a', albums: [{ albumId: '2', count: 8 }, { albumId: '3', count: 2 }], topArtists: [{ name: 'Y' }] };
  const match = yearMatch(theirs, own);
  assert.deepEqual(match.records.map((r) => [r.albumId, r.yours, r.count]), [['2', 8, 9]]);
  assert.deepEqual(match.artists, ['Y']);
  assert.deepEqual(matchCards(match), ['count', 'sides', 'records']);
  assert.deepEqual(matchCards(yearMatch(theirs, { username: 'a', albums: [] })), ['count']);
});
