import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/lib/yearMatch.js', import.meta.url), 'utf8');
const { yearMatch, matchCards, verdict, gameRounds, countRounds, gameTitle } = await import('data:text/javascript,' + encodeURIComponent(source));

test('two years are compared by the records and artists both kept', () => {
  const theirs = { year: 2026, username: 'b', albums: [{ albumId: '1', count: 30 }, { albumId: '2', count: 9 }],
    topArtists: [{ name: 'X' }, { name: 'Y' }] };
  const own = { username: 'a', albums: [{ albumId: '2', count: 8 }, { albumId: '3', count: 2 }], topArtists: [{ name: 'Y' }] };
  const match = yearMatch(theirs, own);
  assert.deepEqual(match.records.map((r) => [r.albumId, r.yours, r.count]), [['2', 8, 9]]);
  assert.deepEqual(match.artists, ['Y']);
  assert.deepEqual([match.forYou.albumId, match.forThem.albumId], ['1', '3']);
  assert.deepEqual(Object.keys(matchCards(match)), ['verdict', 'duel', 'tape', 'swap', 'ticket', 'summary']);
  assert.deepEqual(Object.keys(matchCards(match, { guess: true, counts: true })),
    ['verdict', 'guess', 'duel', 'tape', 'counts', 'swap', 'ticket', 'summary']);
  assert.deepEqual(Object.keys(matchCards(yearMatch(theirs, { username: 'a', albums: [] }))), ['verdict', 'ticket', 'summary']);
});

test('the verdict follows the overlap and the game needs three clear winners', () => {
  assert.deepEqual([verdict(15, 50), verdict(8, 50), verdict(1, 50), verdict(0, 50), verdict(0, 0)],
    ['Same groove', 'Shared shelf', 'B-side friends', 'Opposite sides', 'Opposite sides']);
  const records = [[1, 2], [3, 3], [5, 4], [9, 1]].map(([yours, count]) => ({ yours, count }));
  assert.equal(gameRounds({ records }).length, 3);
  assert.deepEqual(gameRounds({ records: records.slice(0, 3) }), []);
});

test('each count question holds the real number among three different options', () => {
  const rounds = countRounds({ theirOnly: [1, 2, 9, 20, 31].map((count) => ({ count })) });
  assert.equal(rounds.length, 4);
  for (const round of rounds) {
    assert.equal(new Set(round.options).size, 3);
    assert.ok(round.options.includes(round.count) && round.options.every((n) => n > 0));
  }
  assert.deepEqual(countRounds({ theirOnly: [{ count: 3 }] }), []);
});

test('a game result gets a name from its score', () => {
  assert.deepEqual([gameTitle(5, 5), gameTitle(3, 5), gameTitle(1, 5), gameTitle(0, 5)],
    ['Mind reader', 'Good ear', 'Lucky guesses', 'Total stranger']);
});
