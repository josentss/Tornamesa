import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { albumRowFromSpotify, collectAlbumUpcs, persistAlbumMetadata } from '../src/lib/albumMetadata.mjs';

const ID = 'A'.repeat(22);
const tracks = n => Array.from({ length: n }, () => ({ duration_ms: 1000 }));
const album = (extra = {}) => ({ id: ID, name: 'Disco', artists: [{ name: 'Artista' }], images: [{ url: 'https://x/c.jpg' }], ...extra });

test('duration is stored only for a whole tracklist', () => {
  assert.equal(albumRowFromSpotify(album({ tracks: { items: tracks(3), total: 3, next: null } })).duration_ms, 3000);
  for (const page of [{ items: tracks(50), total: 80, next: 'https://api.spotify.com/next' },
    { items: tracks(2), total: 3, next: null }, { items: [] }, undefined]) {
    assert.equal(albumRowFromSpotify(album({ tracks: page })).duration_ms, 0);
  }
});

test('a missing cover is left out of the write instead of sent as null', () => {
  assert.equal('cover_url' in albumRowFromSpotify(album({ images: [] })), false);
  assert.equal(albumRowFromSpotify(album()).cover_url, 'https://x/c.jpg');
  assert.equal(albumRowFromSpotify(null), null);
});

test('only well-formed UPCs are collected', () => {
  assert.deepEqual(collectAlbumUpcs([album({ external_ids: { upc: '0123456789012' } })]), [{ id: ID, upc: '0123456789012' }]);
  for (const upc of [undefined, '', 'abc', '1234567', '1'.repeat(15), 123456789012]) {
    assert.deepEqual(collectAlbumUpcs([album({ external_ids: { upc } })]), []);
  }
});

test('a missing upc column does not lose or fail the rest of the metadata', async () => {
  const writes = [];
  const db = { from: () => ({ update: fields => ({ eq: async () => {
    writes.push(fields);
    return { error: 'upc' in fields ? { code: 'PGRST204' } : null };
  } }) }) };
  const ok = await persistAlbumMetadata(db, [album({ album_type: 'album', external_ids: { upc: '0123456789012' } })]);
  assert.equal(ok, true);
  assert.equal(writes[0].album_type, 'album');
  assert.equal('upc' in writes[0], false);
  assert.deepEqual(writes[1], { upc: '0123456789012' });
});

test('API routes never write albums on their own', () => {
  const root = new URL('../src/app/api/', import.meta.url);
  const routes = readdirSync(root, { recursive: true }).filter(f => f.endsWith('route.js'));
  assert.ok(routes.length > 20);
  for (const file of routes) {
    const source = readFileSync(new URL(file.split('\\').join('/').replace(/\[/g, '%5B').replace(/\]/g, '%5D'), root), 'utf8');
    assert.doesNotMatch(source, /from\('albums'\)\s*\.(insert|update|upsert|delete)\(/, file);
  }
});
