import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeText, searchTokens, FOLD_MAP } from '../src/lib/searchText.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const resolve = read('../src/lib/albumResolve.js');
const route = read('../src/app/api/search/route.js');
const migration = read('../supabase/migrations/20261214_01_local_album_search.sql');

// Run the real scoring code (albumResolve.js itself imports through the "@/" alias).
const noise = resolve.slice(resolve.indexOf('const NOISE_RE'), resolve.indexOf('function sanitizeIlike'));
const scoring = resolve.slice(resolve.indexOf('export function scoreLocalMatch'), resolve.indexOf('export function albumDedupeKey'));
const { scoreLocalMatch } = await import('data:text/javascript,' + encodeURIComponent(
  read('../src/lib/searchText.mjs') + '\n' + noise + '\n' + scoring));

test('normalizeText ignores case, accents and punctuation', () => {
  assert.equal(normalizeText('  Beyoncé  '), 'beyonce');
  assert.equal(normalizeText('Björk'), 'bjork');
  assert.equal(normalizeText('Hot Fuss (Deluxe)'), 'hot fuss deluxe');
  assert.equal(normalizeText('AC/DC'), 'ac dc');
  assert.equal(normalizeText('Nick Cave & The Bad Seeds'), 'nick cave and the bad seeds');
  assert.equal(normalizeText(''), '');
  assert.equal(normalizeText(null), '');
});

test('apostrophes disappear so "dont stop" finds "Don\u2019t Stop"', () => {
  assert.equal(normalizeText("Don't Stop"), 'dont stop');
  assert.equal(normalizeText('Don\u2019t Stop'), 'dont stop');
  assert.equal(normalizeText("Sgt. Pepper's"), 'sgt peppers');
});

test('letters that do not decompose are folded', () => {
  assert.equal(normalizeText('MØ'), 'mo');
  assert.equal(normalizeText('Straße'), 'strasse');
  assert.equal(normalizeText('Æon ŒUVRE Þor Łódź'), 'aeon oeuvre thor lodz');
});

test('non-Latin titles survive normalisation', () => {
  assert.equal(normalizeText('Кино'), 'кино');
  assert.equal(normalizeText('米津玄師'), '米津玄師');
  assert.equal(normalizeText('잔나비'), '잔나비');
  assert.equal(normalizeText('がんばれ'), 'がんばれ');
});

test('searchTokens: all words, no repeats, no lone ASCII characters, capped', () => {
  assert.deepEqual(searchTokens('Radiohead OK Computer'), ['radiohead', 'ok', 'computer']);
  assert.deepEqual(searchTokens('hot fuss (Deluxe)'), ['hot', 'fuss', 'deluxe']);
  assert.deepEqual(searchTokens('the the beatles'), ['the', 'beatles']);
  assert.deepEqual(searchTokens('a b'), []);
  assert.deepEqual(searchTokens('愛'), ['愛']);
  assert.deepEqual(searchTokens('% _ x\' or 1=1 --'), ['or']);
  assert.equal(searchTokens('one two three four five six seven eight').length, 6);
});

test('scoring: artist + title typed together beats a one-word overlap', () => {
  const ok = { title: 'OK Computer', artist: 'Radiohead' };
  const other = { title: 'Computer World', artist: 'Kraftwerk' };
  const full = scoreLocalMatch('radiohead ok computer', ok);
  assert.ok(full >= 100, `score ${full}`);
  assert.ok(full > scoreLocalMatch('radiohead ok computer', other));
  assert.ok(scoreLocalMatch('ok computer radiohead', ok) >= 100);
});

test('scoring: noise words only sink results the person did not ask for', () => {
  const tribute = { title: 'Tribute', artist: 'Tenacious D' };
  assert.ok(scoreLocalMatch('tenacious d', tribute) < 0);
  assert.ok(scoreLocalMatch('tenacious d tribute', tribute) > 0);
});

test('local search uses the RPC and degrades to a plain query on any RPC failure', () => {
  assert.match(resolve, /rpc\('search_albums_local'/);
  assert.doesNotMatch(resolve, /RPC_MISSING/);
  assert.match(resolve, /search_albums_local failed, using plain search/);
  assert.match(resolve, /const tokens = searchTokens\(query\)/);
  // The user's raw text is never interpolated into a PostgREST filter again.
  const fn = resolve.slice(resolve.indexOf('export async function searchLocalAlbums'),
    resolve.indexOf('export async function searchLocalByTitleArtist'));
  assert.doesNotMatch(fn, /sanitizeIlike/);
  assert.match(resolve, /const phrase = tokens\.join\(' '\)/);
});

test('the route searches the catalog and reserves freshness concurrently', () => {
  assert.match(route, /Promise\.all\(\[\s*searchLocalAlbums\(trimmed, 40, \{ type: searchType \}\),\s*reserveAlbumSearch\(trimmed\),?\s*\]\)/);
});

test('JS and SQL normalisers fold the same letters', () => {
  const translate = migration.match(/translate\(\s*normalize\([\s\S]*?\),\s*'([^']+)',\s*'([^']+)'\)/);
  assert.ok(translate, 'translate() not found in migration');
  const [from, to] = [Array.from(translate[1]), Array.from(translate[2])];
  assert.equal(from.length, to.length);
  const sqlMap = Object.fromEntries(from.map((ch, i) => [ch, to[i]]));
  for (const m of migration.matchAll(/'([ßæœþ])', '([a-z]+)'\)/g)) sqlMap[m[1]] = m[2];
  assert.deepEqual(sqlMap, FOLD_MAP);
});

test('the migration is server-only and cannot be fed raw SQL', () => {
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.search_albums_local\(text\[\], integer\) FROM PUBLIC, anon, authenticated/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.search_albums_local\(text\[\], integer\) TO service_role/);
  assert.match(migration, /format\(' AND %s LIKE %L'/);
  assert.match(migration, /gin_trgm_ops/);
});

test('the RPC returns text whatever the column types are (varchar columns broke it in production)', () => {
  const fix = readFileSync(new URL('../supabase/migrations/20261215_01_fix_search_albums_local_types.sql', import.meta.url), 'utf8');
  for (const col of ['spotify_id', 'title', 'artist', 'cover_url', 'release_date']) {
    assert.match(fix, new RegExp(`a\\.${col}::text`), `${col} must be cast to text`);
  }
  assert.match(fix, /REVOKE ALL ON FUNCTION public\.search_albums_local\(text\[\], integer\) FROM PUBLIC, anon, authenticated/);
  assert.match(fix, /GRANT EXECUTE ON FUNCTION public\.search_albums_local\(text\[\], integer\) TO service_role/);
});

test('type filter helpers and 20261215_02 migration handle album types, legacy nulls and catalog extras', async () => {
  const typeBlock = resolve.slice(resolve.indexOf('const VALID_SEARCH_TYPES'), resolve.indexOf('// mappers'));
  const { normalizeSearchType, matchesAlbumType } = await import(
    'data:text/javascript,' + encodeURIComponent(typeBlock)
  );

  assert.equal(normalizeSearchType(undefined), 'all');
  assert.equal(normalizeSearchType(''), 'all');
  assert.equal(normalizeSearchType('weird'), 'all');
  assert.equal(normalizeSearchType('ALBUM'), 'album');
  assert.equal(normalizeSearchType('single'), 'single');
  assert.equal(normalizeSearchType('compilation'), 'compilation');

  const album = { albumType: 'album' };
  const single = { albumType: 'single' };
  const comp = { albumType: 'compilation' };
  const legacy = { albumType: null };

  assert.ok([album, single, comp, legacy].every((a) => matchesAlbumType(a, 'all')));
  assert.equal(matchesAlbumType(album, 'album'), true);
  assert.equal(matchesAlbumType(legacy, 'album'), true);
  assert.equal(matchesAlbumType(single, 'album'), false);
  assert.equal(matchesAlbumType(single, 'single'), true);
  assert.equal(matchesAlbumType(legacy, 'single'), false);
  assert.equal(matchesAlbumType(comp, 'compilation'), true);
  assert.equal(matchesAlbumType(legacy, 'compilation'), false);

  const typeMig = read('../supabase/migrations/20261215_02_search_albums_local_type_filter.sql');
  assert.match(typeMig, /DROP FUNCTION IF EXISTS public\.search_albums_local\(text\[\], integer\)/);
  assert.match(typeMig, /p_type text DEFAULT NULL/);
  assert.match(typeMig, /\(a\.album_type IS NULL\) ASC/);
  for (const col of ['spotify_id', 'title', 'artist', 'cover_url', 'release_date', 'album_type']) {
    assert.match(typeMig, new RegExp(`a\\.${col}::text`), `${col} must be cast to text`);
  }
  assert.match(typeMig, /REVOKE ALL ON FUNCTION public\.search_albums_local\(text\[\], integer, text\) FROM PUBLIC, anon, authenticated/);
  assert.match(typeMig, /GRANT EXECUTE ON FUNCTION public\.search_albums_local\(text\[\], integer, text\) TO service_role/);

  assert.match(route, /if \(searchType === 'album'\)/);
  assert.match(route, /mergeVaried\(remoteConfirmed, extrasClean, localConfirmed\)/);
  assert.match(route, /resolveRemote: \(id\) => getAlbumByIdResolved\(id\)/);
  assert.match(route, /reserve: reserveCatalogExtra/);
  assert.match(route, /loadLocal: getLocalAlbumsByIds/);
});
