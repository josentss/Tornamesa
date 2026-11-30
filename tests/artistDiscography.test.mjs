import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArtistRequest, normalizeArtistAlbums, loadArtistPage, createArtistRemote } from '../src/lib/artistPage.mjs';
import { appendArtistPage, releaseRows, releaseSubtitle } from '../src/lib/artistDiscography.mjs';
import { readFileSync } from 'node:fs';

const id = n => String(n).padStart(22, '0');
const artistId = id(1);
const album = (n, type, tracks, date) => ({ id: id(n), name: `Release ${n}`, album_type: type,
  total_tracks: tracks, release_date: date, artists: [{ id: artistId, name: 'Artist' }], images: [] });
const items = [album(2,'album',10,'2020-03-02'), album(3,'single',1,'2025-01-01'),
  album(4,'single',3,'2024-01'), album(5,'single',undefined,'2023'), album(6,'album',8,'2025'),
  album(7,'single',2,'2026-03-03'), album(8,'compilation',12,'2024')];

test('filter albums and multitrack singles independently; keep metadata and real release dates', () => {
  const albums = normalizeArtistAlbums({items},0,artistId,'album');
  assert.deepEqual(albums.albums.map(x=>x.id),[id(6),id(2)]);
  assert.equal(albums.albums[0].totalTracks,8);
  assert.equal(albums.albums[0].releaseDate,'2025');
  const singles = normalizeArtistAlbums({items},0,artistId,'single');
  assert.deepEqual(singles.albums.map(x=>x.id),[id(7),id(4)]);
  assert.deepEqual(singles.rawAlbums.map(x=>x.id).sort(),[id(4),id(7)]);
  assert.equal(releaseSubtitle(singles.albums[0]),'2026 · Single / EP · 2 tracks');
  assert.equal(releaseSubtitle({}), '');
});
test('empty filtered page retains the remote cursor; no hidden requests to fill the page', () => {
  const result = normalizeArtistAlbums({items:[items[1]],next:'https://example.invalid'},10,artistId,'single');
  assert.deepEqual(result.albums,[]); assert.equal(result.nextOffset,20); assert.deepEqual(result.rawAlbums,[]);
});
test('validates group and preserves existing API compatibility', () => {
  for (const group of ['album','single','all']) assert.equal(parseArtistRequest(artistId,new URLSearchParams({group})).group,group);
  assert.equal(parseArtistRequest(artistId,new URLSearchParams('group=popular')),null);
  assert.deepEqual(parseArtistRequest(artistId,new URLSearchParams()),{id:artistId,offset:0,source:'spotify'});
});
const page = (offset=0, ids=[2,3], extra={}) => ({group:'album', source:'spotify', offset,
  nextOffset:offset+10, limited:false, artist:{name:'Artist'}, metadataStale:false,
  albums:ids.map(n=>({id:id(n),releaseDate:'2024'})), ...extra});
test('append success preserves every earlier release, deduplicates by ID and adds rows', () => {
  const before = page(0,[2,3,4,5,6,7,8,9,10,11]);
  const after = appendArtistPage(before,page(10,[11,12,13,14,15,16]));
  assert.equal(after.albums.length,15); assert.deepEqual(after.albums.slice(0,10),before.albums);
  assert.deepEqual(releaseRows(after.albums).map(x=>x.length),[5,5,5]);
  assert.equal(after.nextOffset,20);
});
test('denied budget, 429, local source switch, wrong group and wrong cursor cannot erase visible albums', () => {
  const before=page();
  for (const incoming of [page(10,[],{limited:true,nextOffset:10}),page(0,[6],{source:'local',limited:true}),
    page(10,[6],{group:'single'}),page(20,[6])]) assert.equal(appendArtistPage(before,incoming),before);
  const local=page(0,[2],{source:'local',limited:true});
  assert.equal(appendArtistPage(local,page(10,[3],{source:'local',limited:true})).albums.length,2);
});
test('empty valid filtered page advances cursor and keeps releases', () => {
  const before=page(); const after=appendArtistPage(before,page(10,[]));
  assert.deepEqual(after.albums,before.albums); assert.equal(after.nextOffset,20);
});
test('loaded releases maintain newest-first order even when upstream pages overlap', () => {
  const before=page(0,[2]);
  const incoming=page(10,[3],{albums:[{id:id(3),releaseDate:'2026'}],nextOffset:null});
  const after=appendArtistPage(before,incoming);
  assert.deepEqual(after.albums.map(a=>a.id),[id(3),id(2)]); assert.equal(after.nextOffset,null);
});
test('groups use separate shared caches, request only selected tab, no extra album detail lookups', async () => {
  let stored={spotify_id:artistId,name:'Artist',image_url:null,fetched_at:new Date().toISOString()};
  const db={getArtist:async()=>stored,updateArtist:async()=>{},getLocalAlbums:async()=>[]};
  const cache=new Map();const keys=[];const urls=[];const writes=[];
  const remote=async(key,load)=>{keys.push(key);if(!cache.has(key))cache.set(key,await load());return cache.get(key);};
  const run=group=>loadArtistPage({db,remote,spotifyFetch:async url=>{urls.push(url);return {ok:true,json:async()=>({items,next:null})};},persistAlbums:async(...args)=>writes.push(args)}, {id:artistId,offset:0,source:'spotify',group});
  const a=await run('album'); await run('album'); const b=await run('single'); await run('single');
  assert.equal(urls.length,2); assert.match(urls[0],/include_groups=album&/); assert.match(urls[1],/include_groups=single&/);
  assert.notEqual(keys[0],keys[2]); assert.equal(writes.length,2); assert.equal(a.albums.length,2); assert.equal(b.albums.length,2);
});
test('quota after first page does not substitute local data; later explicit retry succeeds', async () => {
  const now=Date.now(); let clock=now, calls=0, localReads=0, allow=false;
  const values=new Map();const redis={get:async k=>values.get(k)?.expires>clock?values.get(k).value:null,
    set:async(k,value,o)=>{if(o.nx&&values.get(k)?.expires>clock)return null;values.set(k,{value,expires:clock+o.ex*1000});return 'OK';}};
  const remote=createArtistRemote({redis,reserve:async()=>allow});
  const db={getArtist:async()=>({spotify_id:artistId,name:'Artist',fetched_at:new Date(now).toISOString()}),getLocalAlbums:async()=>{localReads++;return [];}};
  const run=()=>loadArtistPage({db,remote,spotifyFetch:async()=>{calls++;return {ok:true,json:async()=>({items:[items[0]],next:null})};},persistAlbums:async()=>{},now:()=>clock},{id:artistId,offset:10,source:'spotify',group:'album'});
  const denied=await run(); assert.equal(denied.nextOffset,10); assert.equal(denied.limited,true); assert.equal(calls,0); assert.equal(localReads,0);
  allow=true; await run();assert.equal(calls,0);clock+=61000;
  const success=await run(); assert.equal(success.limited,false); assert.equal(success.albums[0].id,id(2)); assert.equal(calls,1);
});
test('mobile has horizontally scrollable rows and no automatic pagination or artist quota increase', () => {
  const read = p=>readFileSync(new URL(p,import.meta.url),'utf8');
  const ui=read('../src/components/artist/ArtistPageClient.jsx');
  assert.match(ui,/releaseRows\(albums\)/); assert.match(ui,/overflow-x-auto/); assert.match(ui,/md:grid-cols-5/);
  assert.match(ui,/setMoreError\(true\);\s*return;/); assert.match(ui,/isUnclassifiedSingles/);
  assert.doesNotMatch(ui,/setTimeout\(/); assert.match(read('../src/app/api/artists/[id]/route.js'),/Ratelimit\.slidingWindow\(2, '30 s'\)/);
});
test('longer Spotify Retry-After survives the pagination response', async () => {
  const result=await loadArtistPage({db:{getArtist:async()=>({spotify_id:artistId,name:'Artist',fetched_at:null})},remote:async(key,load)=>load(),spotifyFetch:async()=>({ok:false,status:429,headers:new Headers({'Retry-After':'180'})})},{id:artistId,offset:10,source:'spotify',group:'album'});
  assert.equal(result.retryAfter,180); assert.equal(result.nextOffset,10); assert.equal(result.limited,true);
});
