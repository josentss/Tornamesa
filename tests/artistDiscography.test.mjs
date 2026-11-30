import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArtistRequest, normalizeArtistAlbums, loadArtistPage, createArtistRemote } from '../src/lib/artistPage.mjs';
import { appendArtistPage, releaseRows, releaseSubtitle, nextReleaseAction, revealReleaseIds } from '../src/lib/artistDiscography.mjs';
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
test('groups use separate shared caches, no extra album detail lookups', async () => {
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
  assert.match(ui,/if \(previous\) return;/); assert.match(ui,/hideUnclassified/);
  assert.match(ui,/useArtistSection\(id, 'album'\)/); assert.match(ui,/useArtistSection\(id, 'single', !!albums.page\)/);
  assert.doesNotMatch(ui,/aria-pressed|More releases are temporarily unavailable/);
  assert.doesNotMatch(ui,/setTimeout\(/); assert.match(read('../src/app/api/artists/[id]/route.js'),/Ratelimit\.slidingWindow\(2, '30 s'\)/);
});
test('longer Spotify Retry-After survives the pagination response', async () => {
  const result=await loadArtistPage({db:{getArtist:async()=>({spotify_id:artistId,name:'Artist',fetched_at:null})},remote:async(key,load)=>load(),spotifyFetch:async()=>({ok:false,status:429,headers:new Headers({'Retry-After':'180'})})},{id:artistId,offset:10,source:'spotify',group:'album'});
  assert.equal(result.retryAfter,180); assert.equal(result.nextOffset,10); assert.equal(result.limited,true);
});


test('Show more reveals five cached releases before the next outbound page', () => {
  const first = page(0, [2,3,4,5,6,7,8,9,10,11]);
  let ids = revealReleaseIds(first);
  assert.equal(ids.length,5); assert.equal(nextReleaseAction(first, ids.length),'reveal');
  ids = revealReleaseIds(first, ids);
  assert.equal(ids.length,10); assert.equal(nextReleaseAction(first, ids.length),'fetch');
  const merged = appendArtistPage(first, page(10,[12,13,14,15,16,17,18,19,20,21]));
  const expanded = revealReleaseIds(merged,ids);
  assert.equal(expanded.length,15); assert.ok(ids.every(id=>expanded.includes(id)));
  assert.equal(nextReleaseAction(merged,expanded.length),'reveal');
  const all = revealReleaseIds(merged,expanded);
  assert.equal(all.length,20); assert.equal(nextReleaseAction({...merged,nextOffset:null},all.length),'done');
});
test('newer incoming releases cannot hide previously visible older IDs', () => {
  const first=page(0,[2,3,4,5,6]); const shown=revealReleaseIds(first);
  const incoming=page(10,[7,8,9,10,11,12],{albums:[7,8,9,10,11,12].map(n=>({id:id(n),releaseDate:'2026'}))});
  const merged=appendArtistPage(first,incoming); const after=revealReleaseIds(merged,shown);
  assert.equal(after.length,10); assert.ok(shown.every(id=>after.includes(id)));
  assert.equal(new Set(after).size,10);
});
test('empty filtered single pages advance their own cursor, not the album shelf', () => {
  const albumPage=page(0,[2,3]); const singlePage=page(0,[4,5],{group:'single'});
  const next=appendArtistPage(singlePage,page(10,[],{group:'single'}));
  assert.equal(next.nextOffset,20); assert.deepEqual(next.albums,singlePage.albums);
  assert.equal(albumPage.nextOffset,10); assert.equal(appendArtistPage(albumPage,next),albumPage);
});
test('denied shared quota releases its own lease and exposes the real retry interval', async () => {
  const values=new Map(); let allow=false, requests=0; const waits=[];
  const redis={ get:async k=>values.get(k), set:async(k,v,o)=>{if(o.nx&&values.has(k))return null;values.set(k,v);return 'OK';},
    ttl:async()=>30, eval:async(script,keys,args)=>{assert.match(script,/redis.call\('get'/); const [k]=keys; if(values.get(k)!==args[0])return 0;values.delete(k);return 1;} };
  const remote=createArtistRemote({redis,reserve:async()=>allow?{allowed:true}:{allowed:false,retryAfter:7}});
  const run=()=>remote('album:page:20',async()=>{requests++;return {albums:[],nextOffset:null};},n=>waits.push(n));
  assert.equal(await run(),null); assert.equal(requests,0); assert.deepEqual(waits,[7]);
  assert.equal([...values.keys()].filter(k=>k.endsWith(':attempt')).length,0);
  allow=true; assert.deepEqual(await run(),{albums:[],nextOffset:null}); assert.equal(requests,1);
  await run(); assert.equal(requests,1);
});
test('a denied reservation reports the limiter reset to the response, not a fixed minute', async () => {
  const redis={get:async()=>null,set:async()=> 'OK',eval:async()=>1};
  const remote=createArtistRemote({redis,reserve:async()=>({allowed:false,retryAfter:11})});
  const result=await loadArtistPage({db:{getArtist:async()=>({spotify_id:artistId,name:'Artist',fetched_at:null})},remote,spotifyFetch:()=>assert.fail('unexpected request')},{id:artistId,offset:10,source:'spotify',group:'single'});
  assert.equal(result.retryAfter,11); assert.equal(result.nextOffset,10); assert.equal(result.limited,true);
});
test('the singles initial shelf does not repeat an incomplete profile lookup', async () => {
  const calls=[];const db={getArtist:async()=>({spotify_id:artistId,name:'Artist',fetched_at:null})};
  const result=await loadArtistPage({db,remote:async(key,load)=>load(),spotifyFetch:async url=>{calls.push(url);return {ok:true,json:async()=>({items:[items[2]],next:null})};},persistAlbums:async()=>{}},{id:artistId,offset:0,source:'spotify',group:'single'});
  assert.equal(calls.length,1);assert.match(calls[0],/include_groups=single&/);assert.equal(result.albums.length,1);
});
test('artist header is a full circular avatar, muted artist link, no repeated card links or external extractor', () => {
  const ui=readFileSync(new URL('../src/components/artist/ArtistPageClient.jsx',import.meta.url),'utf8');
  assert.match(ui,/w-full h-full object-cover rounded-full/);assert.match(ui,/text-stone-400 hover:text-stone-200 hover:underline/);
  assert.doesNotMatch(ui,/album\.spotifyUrl|spotify\.pocapay|aria-pressed/);
  assert.match(ui,/href=\{artist\.spotifyUrl\}/);assert.match(ui,/Data and images from Spotify/);
});
test('global wrapper local gate does not keep an artificial lease or cache a denial', async () => {
  const values=new Map(); let gated=true, calls=0;
  const redis={get:async k=>values.get(k),set:async(k,v,o)=>{if(o.nx&&values.has(k))return null;values.set(k,v);return 'OK';},
    eval:async(script,keys,args)=>{const k=keys[0];if(values.get(k)!==args[0])return 0;values.delete(k);return 1;}};
  const remote=createArtistRemote({redis,reserve:async()=>({allowed:true})});
  const db={getArtist:async()=>({spotify_id:artistId,name:'Artist',fetched_at:null})};
  const run=()=>loadArtistPage({db,remote,spotifyFetch:async()=>{calls++;return gated?{ok:false,status:429,headers:new Headers({'Retry-After':'8','X-Tornamesa-Gate':'1'})}:{ok:true,json:async()=>({items:[items[2]],next:null})};},persistAlbums:async()=>{}},{id:artistId,offset:10,source:'spotify',group:'single'});
  const denied=await run(); assert.equal(denied.retryAfter,8); assert.equal(denied.nextOffset,10);assert.equal(values.size,0);
  gated=false;const successful=await run();assert.equal(successful.limited,false);assert.equal(successful.albums.length,1);assert.equal(calls,2);
});
