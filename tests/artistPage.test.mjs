import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseArtistRequest, safeImage, isArtistFresh, normalizeArtistAlbums, loadArtistPage, createArtistRemote, ARTIST_TTL_MS } from '../src/lib/artistPage.mjs';
import { attachAlbumArtistCredits } from '../src/lib/artistLinks.mjs';

const id = n => String(n).padStart(22, '0');
const artistId = id(1);
const now = Date.parse('2026-11-30T12:00:00Z');
const row = { spotify_id: artistId, name: 'Artist', image_url: null, fetched_at: null };
const rawAlbum = (n = 2) => ({ id: id(n), name: 'Album ' + n, artists: [{ id: artistId, name: 'Artist' }], images: [{ url: 'https://i.scdn.co/image/abc' }] });
const local = n => ({ spotify_id: id(n), title: 'Local ' + n, artist: 'Artist', cover_url: null });
const input = (offset = 0, source = 'spotify') => ({ id: artistId, offset, source });
const response = body => ({ ok: true, json: async () => body });
const cache = () => {
  const data = new Map();
  return { get: async key => data.get(key), set: async (key, value, opts) => { if (opts.nx && data.has(key)) return null; data.set(key,value); return 'OK'; } };
};

function fixture({ stored = { ...row }, reserve = async () => true, redis = cache(), fetcher, localRows = [] } = {}) {
  let calls = [], writes = [], persisted = [], localReads = [];
  const db = {
    getArtist: async () => stored,
    updateArtist: async item => { writes.push(item); stored = item; },
    getLocalAlbums: async (id, group, offset, limit) => { localReads.push([id, group, offset, limit]); return localRows; },
    getUnverifiedAlbums: async () => localRows,
  };
  const remote = createArtistRemote({ redis, reserve });
  const spotifyFetch = async url => {
    calls.push(url);
    if (fetcher) return fetcher(url);
    return url.includes('/albums?') ? response({ items: [rawAlbum()], next: 'https://example.com/untrusted' })
      : response({ id: artistId, name: 'Artist', images: [] });
  };
  const run = request => loadArtistPage({ db, remote, spotifyFetch, persistAlbums: async (...args) => persisted.push(args), now: () => now }, request);
  return { run, calls, writes, persisted, localReads };
}

test('rejects invalid IDs, unbounded or malformed offsets and invalid sources', () => {
  assert.deepEqual(parseArtistRequest(artistId, new URLSearchParams('offset=10&source=local')), input(10,'local'));
  for (const q of ['offset=-1','offset=1','offset=1e2','offset=1000','offset=10.5','source=arbitrary','group=arbitrary']) assert.equal(parseArtistRequest(artistId,new URLSearchParams(q)), null);
  assert.equal(parseArtistRequest('bad',new URLSearchParams()),null);
});
test('accepts only HTTPS allowed Spotify CDN image URLs', () => {
  assert.equal(safeImage('https://i.scdn.co/image/a'),'https://i.scdn.co/image/a');
  for (const url of ['http://i.scdn.co/a','https://i.scdn.co.evil.test/a','javascript:alert(1)','https://user@i.scdn.co/a','https://i.scdn.co:123/a',null]) assert.equal(safeImage(url),null);
});
test('partial A1 row is not a complete artist lookup; no-photo lookup can be fresh', () => {
  assert.equal(isArtistFresh(row, now),false);
  assert.equal(isArtistFresh({...row, fetched_at: new Date(now).toISOString()}, now),true);
  assert.equal(isArtistFresh({...row, fetched_at: new Date(now-ARTIST_TTL_MS).toISOString()}, now),false);
  assert.equal(isArtistFresh({...row, fetched_at: new Date(now+1000).toISOString()}, now),false);
});
test('discography uses verified credited IDs, keeps distinct editions, and bounds pages', () => {
  const payload = {items:[rawAlbum(2),rawAlbum(2),rawAlbum(3),{...rawAlbum(4),artists:[{id:id(8),name:'Artist'}]}],next:'https://untrusted.invalid'};
  const result = normalizeArtistAlbums(payload,0,artistId);
  assert.deepEqual(result.albums.map(x=>x.id),[id(2),id(3)]);
  assert.equal(result.nextOffset,10);
  assert.equal(normalizeArtistAlbums(payload,990,artistId).nextOffset,null);
  assert.equal(normalizeArtistAlbums({items:Array(11).fill(rawAlbum())},0,artistId),null);
});
test('first artist visit makes at most two remote calls; repeat uses shared cache and Supabase', async () => {
  const f=fixture();
  const profile=await f.run(input(0,'profile'));
  assert.equal(profile.metadataStale,false);
  const first=await f.run(input());
  assert.equal(first.source,'spotify'); assert.equal(first.metadataStale,false); assert.equal(first.nextOffset,10);
  assert.equal(f.calls.length,2); assert.match(f.calls[1],/include_groups=album,single&market=US&limit=10&offset=0/);
  assert.equal(f.writes.length,1); assert.equal(f.persisted.length,1);
  assert.equal(f.persisted[0][1][0].artists[0].id,artistId);
  assert.deepEqual(await f.run(input()),first);
  assert.equal(f.calls.length,2); assert.equal(f.persisted.length,1);
  await f.run(input(10)); assert.equal(f.calls.length,3); assert.match(f.calls[2],/offset=10$/);
});
test('known fresh artist needs only discography call; unknown artist never calls Spotify', async () => {
  const f=fixture({stored:{...row,fetched_at:new Date(now).toISOString()}});
  await f.run(input()); assert.equal(f.calls.length,1);
  const unknown=fixture({stored:null}); assert.equal(await unknown.run(input()),null); assert.equal(unknown.calls.length,0);
});
test('missing Redis, denied budget and Redis failures all return local albums without Spotify', async () => {
  for (const options of [{redis:null},{reserve:async()=>false},{redis:{get:async()=>{throw Error('Redis down')}}}]) {
    const f=fixture({...options,localRows:[local(2)]}); const result=await f.run(input());
    assert.equal(result.limited,true); assert.deepEqual(result.albums,[]); assert.equal(result.unverified[0].id,id(2)); assert.equal(result.nextOffset,0); assert.equal(f.calls.length,0);
  }
});
test('remote 429 preserves continuation cursor; local pages never fetch Spotify', async () => {
  const f=fixture({fetcher:async()=>({ok:false,status:429}),localRows:Array.from({length:11},(_,i)=>local(i+2))});
  const remote=await f.run(input(20)); assert.equal(remote.offset,20); assert.equal(remote.source,'spotify'); assert.deepEqual(remote.albums,[]); assert.equal(remote.nextOffset,20); assert.equal(remote.limited,true); assert.equal(remote.retryAfter,60); assert.equal(f.calls.length,1); assert.equal(f.localReads.length,0);
  await f.run(input(20)); assert.equal(f.calls.length,1);
  const next=await f.run(input(10,'local')); assert.equal(next.offset,10); assert.equal(next.nextOffset,20); assert.equal(f.calls.length,1);
});
test('distributed attempt reservation avoids duplicate simultaneous misses', async () => {
  const redis=cache(); const remote=createArtistRemote({redis,reserve:async()=>true});
  let release; let calls=0;
  const first=remote('same',()=>{calls++;return new Promise(r=>release=r)});
  while (!release) await Promise.resolve();
  assert.equal(await remote('same',()=>assert.fail('duplicate fetch')),null);
  release({value:1}); assert.deepEqual(await first,{value:1}); assert.deepEqual(await remote('same',()=>assert.fail('cache miss')),{value:1}); assert.equal(calls,1);
});

test('artist credit enrichment uses one local batch for normal search, preserves order and legacy fields', async () => {
  let queries=0;
  const data=[{album_id:id(2),position:2,artist:{spotify_id:id(4),name:'Same name'}},{album_id:id(2),position:1,artist:{spotify_id:id(3),name:'Same name'}}];
  const db={from: name=>{assert.equal(name,'album_artists');queries++;const chain={select:()=>chain,in:()=>chain,order:()=>chain,range:async()=>({data,error:null})};return chain;}};
  const original=[{id:id(2),artist:'Legacy'},{id:id(5),artist:'Unlinked'}];
  const result=await attachAlbumArtistCredits(db,original);
  assert.equal(queries,1); assert.equal(result[0].artist,'Legacy'); assert.deepEqual(result[0].artistCredits,[{id:id(3),name:'Same name'},{id:id(4),name:'Same name'}]); assert.deepEqual(result[1].artistCredits,[]); assert.equal(original[0].artistCredits,undefined);
});
test('local enrichment failure does not break existing album response',async()=>{
  const original=[{id:id(2),artist:'Legacy'}];
  assert.deepEqual(await attachAlbumArtistCredits({from:()=>{throw Error('offline')}},original),[{...original[0],artistCredits:[]}]);
});
test('enrichment paginates past PostgREST row cap instead of silently omitting collaborators',async()=>{
  const rows=Array.from({length:510},(_,i)=>({album_id:id(100+Math.floor(i/100)),position:(i%100)+1,artist:{spotify_id:id(1000+i),name:'Artist '+i}}));
  const queries=[]; const chain={select:()=>chain,in:()=>chain,order:()=>chain,range:async(a,b)=>{queries.push([a,b]);return {data:rows.slice(a,b+1),error:null}}};
  const result=await attachAlbumArtistCredits({from:()=>chain},Array.from({length:6},(_,i)=>({id:id(100+i),artist:'Legacy'})));
  assert.deepEqual(queries,[[0,499],[500,999]]); assert.equal(result[5].artistCredits.length,10);
});
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
test('artist links and remote requests use existing server gate; no statistics or private data exposed',()=>{
  const route=read('../src/app/api/artists/[id]/route.js');
  assert.match(read('../src/lib/artistRemote.js'),/Ratelimit\.slidingWindow\(artistCallBudget\(ARTIST_CALLS_PER_30S\), '30 s'\)/);
  assert.match(route,/const remote = sharedArtistRemote\(\);/);
  assert.match(route,/spotifyFetch/);
  assert.doesNotMatch(route,/from\(['"](?:profiles|listens|reviews|lists)['"]\)/);
  assert.match(read('../src/components/ArtistLinks.jsx'),/prefetch=\{false\}/);
  for (const path of ['../src/app/api/albums/[id]/route.js','../src/app/api/search/route.js','../src/app/api/lists/[listId]/route.js']) assert.match(read(path),/attachAlbumArtistCredits\(/);
  for (const path of ['../src/app/album/[id]/page.js','../src/app/search/page.js','../src/app/list/[listId]/page.js']) assert.match(read(path),/<ArtistLinks album=\{/);
});

const fresh = { ...row, fetched_at: new Date(now).toISOString() };
const saved = n => ({ ...local(n), album_type: 'album', total_tracks: 9, release_date: '2020-01-01' });
test('local releases are served from Supabase without consuming Spotify, per filter', async () => {
  for (const group of ['album', 'single']) {
    const f = fixture({ stored: fresh, localRows: [saved(2)] });
    const result = await f.run({ ...input(0, 'local'), group });
    assert.equal(f.calls.length, 0); assert.deepEqual(f.localReads, [[artistId, group, 0, 11]]);
    assert.equal(result.albums[0].totalTracks, 9); assert.equal(result.nextOffset, null); assert.equal(result.remoteNextOffset, 0);
  }
});
test('a cached remote first page is merged into the local page for free', async () => {
  const redis = cache();
  const f = fixture({ stored: fresh, redis, localRows: [saved(5)] });
  await f.run(input()); assert.equal(f.calls.length, 1);
  const result = await f.run(input(0, 'local'));
  assert.equal(f.calls.length, 1); assert.deepEqual(result.albums.map(a => a.id).sort(), [id(2), id(5)]);
  assert.equal(result.remoteNextOffset, 10);
});
test('pending migration or local read failure still answers and allows an explicit Spotify request', async () => {
  const result = await loadArtistPage({ db: { getArtist: async () => fresh, getLocalAlbums: async () => { throw { code: '42703' }; } },
    remote: async () => null, spotifyFetch: () => assert.fail('unexpected') }, input(0, 'local'));
  assert.deepEqual(result.albums, []); assert.equal(result.remoteNextOffset, 0);
});
test('local releases never fetch Spotify; the explicit profile request is cached', async () => {
  const f = fixture({ localRows: [saved(2)] });
  await f.run(input(0, 'local')); await f.run(input(0, 'local'));
  assert.equal(f.calls.length, 0);
  await f.run(input(0, 'profile')); await f.run(input(0, 'profile'));
  assert.equal(f.calls.length, 1); assert.doesNotMatch(f.calls[0], /albums/);
});
test('unverified releases are never offered as singles or EPs', async () => {
  const f = fixture({ reserve: async () => false, localRows: [local(2)] });
  const result = await f.run({ ...input(), group: 'single' });
  assert.deepEqual(result.unverified, []);
});
test('every consecutively cached remote page is merged for free and keeps the cursor', async () => {
  const redis = cache();
  const f = fixture({ stored: fresh, redis, localRows: [saved(2)],
    fetcher: url => response({ items: [rawAlbum(url.endsWith('offset=0') ? 3 : 4)], next: 'https://example.invalid' }) });
  assert.equal((await f.run(input(0, 'local'))).remoteCached, false);
  await f.run(input()); await f.run(input(10));
  const result = await f.run(input(0, 'local'));
  assert.equal(f.calls.length, 2); assert.equal(result.remoteCached, true);
  assert.deepEqual(result.albums.map(a => a.id).sort(), [id(2), id(3), id(4)]); assert.equal(result.remoteNextOffset, 20);
});
test('a postponed profile lookup is reported so the photo can be asked again', async () => {
  const redis = cache();
  const f = fixture({ redis, reserve: async () => ({ allowed: false, retryAfter: 7 }) });
  const result = await f.run(input(0, 'profile'));
  assert.equal(result.profilePending, true); assert.equal(result.profileRetryAfter, 30); assert.equal(f.calls.length, 0);
});
test('a profile without photo is retried after a day and never erases a stored one', async () => {
  const day = 24 * 60 * 60 * 1000;
  const old = new Date(now - day).toISOString();
  const photo = 'https://i.scdn.co/image/old';
  const missing = fixture({ stored: { ...row, fetched_at: old }, fetcher: async () => response({ id: artistId, name: 'Artist', images: [{ url: 'https://i.scdn.co/image/new' }] }) });
  assert.equal((await missing.run(input(0, 'profile'))).artist.imageUrl, 'https://i.scdn.co/image/new');
  const recent = fixture({ stored: { ...row, fetched_at: new Date(now - day + 1000).toISOString() } });
  await recent.run(input(0, 'profile')); assert.equal(recent.calls.length, 0);
  const kept = fixture({ stored: { ...row, image_url: photo, fetched_at: new Date(now - ARTIST_TTL_MS).toISOString() } });
  assert.equal((await kept.run(input(0, 'profile'))).artist.imageUrl, photo);
  assert.equal(kept.writes[0].image_url, photo);
});
