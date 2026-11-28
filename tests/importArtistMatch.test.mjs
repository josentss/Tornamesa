import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const source = read('../src/lib/notesImport.js')
  .replace("import { CATALOG_EXTRAS } from '@/lib/catalog-extras';", 'const CATALOG_EXTRAS = [];')
  .replace("import { zonedLocalToUtc } from '@/lib/timezone';", '');
const notes = await import('data:text/javascript,' + encodeURIComponent(source));

// Run the real ranking and classification code from the preview route.
const route = read('../src/app/api/import/notes/preview/route.js');
const body = route.slice(route.indexOf('function toScoreable'), route.indexOf('function candidatesAllBad'));
const names = ['scoreAlbumMatch', 'isTitleExtension', 'titlesMatchLoose',
  'SUSPICIOUS_ALBUM_RE', 'artistsCompatible'];
const rank = new Function(...names, body + '\nreturn rank;')(...names.map((n) => notes[n]));
const classify = (title, written, found) =>
  rank({ title, artist: written }, [{ id: 'a'.repeat(22), title, artist: found }], 'local_db');

test('same title with another artist is sent to review, never matched', () => {
  for (const [title, written, found] of [
    ['Starless and Bible Black', 'King Crimson', 'The Doraemons'],
    ['In the Court of the Crimson King', 'King Crimson', 'The Doraemons'],
    ['Shades of Blue', 'Madlib', 'Kado'],
    ['April in Paris', 'Charlie Parker', 'Anna Niva'],
  ]) {
    const result = classify(title, written, found);
    assert.equal(result.status, 'ambiguous', `${written} -> ${found}`);
    assert.equal(result.matchSource, 'artist_mismatch_review');
    assert.equal(result.candidates.length, 1);
  }
});

test('legitimate artist variants still match automatically', () => {
  for (const [title, written, found] of [
    ['In Rainbows', 'Radiohead', 'Radiohead'],
    ['Abbey Road', 'Beatles', 'The Beatles'],
    ['Let Love In', 'Nick Cave', 'Nick Cave & The Bad Seeds'],
    ['a-sides', 'Adrianne Lenker, Buck Meek', 'Adrianne Lenker'],
    ['Long Live ASAP', 'ASAP Rocky', 'A$AP Rocky'],
  ]) {
    assert.equal(classify(title, written, found).status, 'matched', `${written} -> ${found}`);
  }
});

test('compatibility handles several credits and non-latin names', () => {
  assert.ok(notes.artistsCompatible('Madlib', ['MF DOOM', 'Madlib']));
  assert.ok(notes.artistsCompatible('Кино', 'Кино'));
  assert.ok(!notes.artistsCompatible('Кино', 'Ария'));
  assert.ok(!notes.artistsCompatible('Yes', 'Kanye West'));
});
