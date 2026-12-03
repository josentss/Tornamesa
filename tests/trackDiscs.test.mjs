import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groupTracksByDisc } from '../src/lib/trackDiscs.mjs';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');

test('single-disc and legacy tracklists stay one plain list', () => {
  assert.equal(groupTracksByDisc([{ name: 'a' }, { name: 'b' }]).multi, false);
  assert.equal(groupTracksByDisc([{ name: 'a', disc: 1 }, { name: 'b', disc: 1 }]).discs.length, 1);
  assert.deepEqual(groupTracksByDisc(null), { multi: false, discs: [] });
});

test('two discs are split in order, keeping each track in its disc', () => {
  const g = groupTracksByDisc([{ name: 'a', disc: 1 }, { name: 'b', disc: 1 }, { name: 'c', disc: 2 }, { name: 'd', disc: 2 }]);
  assert.equal(g.multi, true);
  assert.deepEqual(g.discs.map(d => [d.disc, d.tracks.map(t => t.name)]), [[1, ['a', 'b']], [2, ['c', 'd']]]);
});

test('route, backup read and page carry the disc through', () => {
  assert.match(read('../src/app/api/albums/[id]/route.js'), /disc_number/);
  assert.match(read('../src/lib/albumTracks.mjs'), /select\('name, duration_ms, disc_number'\)/);
  assert.match(read('../src/app/album/[id]/page.js'), /groupTracksByDisc\(album\.tracks\)/);
});
