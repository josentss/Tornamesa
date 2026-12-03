import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { albumRowFromSpotify } from '../src/lib/albumMetadata.mjs';
import { persistArtistCredits } from '../src/lib/artistCredits.mjs';

const id = n => String(n).padStart(22, '0');
const album = { id: id(1), name: 'Album', artists: [{ id: id(2), name: 'Artist' }], tracks: { items: [] } };
// The real shared writer, with the database and credit helper injected.
const resolve = readFileSync(new URL('../src/lib/albumResolve.js', import.meta.url), 'utf8');
const writer = resolve.slice(resolve.indexOf('export async function upsertAlbumFromSpotify('), resolve.indexOf('// resolve por id')).replace('export ', '');
const makeWriter = (db, persist) => new Function('createSupabaseServer', 'persistArtistCredits', 'albumRowFromSpotify',
  `${writer}; return upsertAlbumFromSpotify;`)(() => db, persist, albumRowFromSpotify);
const paths = ['../src/app/api/lists/[listId]/route.js', '../src/app/api/lists/[listId]/items/route.js'];

for (const path of paths) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const helper = source.slice(source.indexOf('async function ensureAlbum('), source.indexOf('\nexport async function', source.indexOf('async function ensureAlbum(')));
  // Execute the actual helper with mocked dependencies, not a real Spotify or DB request.
  const make = new Function('spotifyFetch', 'upsertAlbumFromSpotify', 'console', `${helper}; return ensureAlbum;`);
  test(`${path}: existing album has no Spotify request or credit write`, async () => {
    const ensure = make(() => assert.fail('unexpected Spotify request'), () => assert.fail('unexpected write'), console);
    const row = { spotify_id: album.id };
    const db = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row }) }) }) }) };
    assert.ok(await ensure(db, album.id));
  });
  test(`${path}: one existing remote response supplies credits; optional failure is nonfatal`, async () => {
    let fetches = 0, upserts = 0, rpcCalls = 0;
    const ensure = make(async () => { fetches++; return { ok: true, json: async () => album }; }, data => makeWriter(db, persistArtistCredits)(data), console);
    const db = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }),
      upsert: async () => { upserts++; return { error: null }; } }),
      rpc: async (name, { p_albums }) => { rpcCalls++; assert.equal(name, 'persist_album_artist_credits');
        assert.deepEqual(p_albums, [{ album_id: album.id, artists: album.artists }]); return { error: { code: 'TEST' } }; } };
    assert.ok(await ensure(db, album.id));
    assert.deepEqual([fetches, upserts, rpcCalls], [1, 1, 1]);
  });
  test(`${path}: remote unavailable never writes credits`, async () => {
    const ensure = make(async () => ({ ok: false }), () => assert.fail('unexpected write'), console);
    const db = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }), upsert: () => assert.fail('unexpected upsert') }) };
    assert.ok(!await ensure(db, album.id));
  });
}
