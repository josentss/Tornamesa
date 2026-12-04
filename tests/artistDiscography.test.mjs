import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArtistRequest, normalizeArtistAlbums, loadArtistPage, createArtistRemote } from '../src/lib/artistPage.mjs';
import { emptyShelf, mergeReleasePage, nextAutoRequest, hasMoreReleases, waitSeconds, releaseSubtitle, SECTIONS, MAX_SPOTIFY_PAGES } from '../src/lib/artistDiscography.mjs';
import { ambientColor, relativeLuminance } from '../src/lib/artistAmbient.mjs';
import { collectAlbumMetadata, persistAlbumMetadata } from '../src/lib/albumMetadata.mjs';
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
  // Single-track singles are kept (e.g. one-hour Flood); compilations are not singles.
  assert.deepEqual(singles.albums.map(x=>x.id),[id(7),id(3),id(4),id(5)]);
  assert.deepEqual(singles.rawAlbums.map(x=>x.id).sort(),[id(3),id(4),id(5),id(7)]);
  assert.equal(releaseSubtitle(singles.albums[0]),'2026 · Single / EP · 2 tracks');
  assert.equal(releaseSubtitle({}), '');
});
test('empty filtered page retains the remote cursor; no hidden requests to fill the page', () => {
  const result = normalizeArtistAlbums({items:[items[6]],next:'https://example.invalid'},10,artistId,'single');
  assert.deepEqual(result.albums,[]); assert.equal(result.nextOffset,20); assert.deepEqual(result.rawAlbums,[]);
});
test('validates group and preserves existing API compatibility', () => {
  for (const group of ['album','single','all']) assert.equal(parseArtistRequest(artistId,new URLSearchParams({group})).group,group);
  assert.equal(parseArtistRequest(artistId,new URLSearchParams('group=popular')),null);
  assert.deepEqual(parseArtistRequest(artistId,new URLSearchParams()),{id:artistId,offset:0,source:'spotify'});
});
test('groups use separate shared caches, no extra album detail lookups', async () => {
  let stored={spotify_id:artistId,name:'Artist',image_url:null,fetched_at:new Date().toISOString()};
  const db={getArtist:async()=>stored,updateArtist:async()=>{},getLocalAlbums:async()=>[]};
  const cache=new Map();const keys=[];const urls=[];const writes=[];
  const remote=async(key,load)=>{keys.push(key);if(!cache.has(key))cache.set(key,await load());return cache.get(key);};
  const run=group=>loadArtistPage({db,remote,spotifyFetch:async url=>{urls.push(url);return {ok:true,json:async()=>({items,next:null})};},persistAlbums:async(...args)=>writes.push(args)}, {id:artistId,offset:0,source:'spotify',group});
  const a=await run('album'); await run('album'); const b=await run('single'); await run('single');
  assert.equal(urls.length,2); assert.match(urls[0],/include_groups=album&/); assert.match(urls[1],/include_groups=single&/);
  assert.notEqual(keys[0],keys[2]); assert.equal(writes.length,2); assert.equal(a.albums.length,2); assert.equal(b.albums.length,4);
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
test('longer Spotify Retry-After survives the pagination response', async () => {
  const result=await loadArtistPage({db:{getArtist:async()=>({spotify_id:artistId,name:'Artist',fetched_at:null})},remote:async(key,load)=>load(),spotifyFetch:async()=>({ok:false,status:429,headers:new Headers({'Retry-After':'180'})})},{id:artistId,offset:10,source:'spotify',group:'album'});
  assert.equal(result.retryAfter,180); assert.equal(result.nextOffset,10); assert.equal(result.limited,true);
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

const release = (n, date, extra = {}) => ({ id: id(n), releaseDate: date, ...extra });
const localResult = (offset, albums, nextOffset, extra = {}) => ({ source: 'local', offset, albums, nextOffset, remoteNextOffset: 0, limited: false, ...extra });
const spotifyResult = (offset, albums, nextOffset, extra = {}) => ({ source: 'spotify', offset, albums, nextOffset, limited: false, ...extra });

test('a 429 keeps releases and cursors; saved pages stay next in line', () => {
  const shelf = mergeReleasePage(emptyShelf(), localResult(0, [release(2, '2024')], null));
  const limited = mergeReleasePage(shelf, spotifyResult(0, [], 0, { limited: true, unverified: [release(9, null)] }));
  assert.deepEqual(limited.albums, shelf.albums); assert.deepEqual(limited.unverified, []);
  assert.deepEqual(nextAutoRequest(limited, 'all'), { source: 'spotify', offset: 0 });
});
test('unverified saved releases are replaced by verified ones; nulls never erase values', () => {
  let shelf = mergeReleasePage(emptyShelf(), localResult(0, [], null));
  shelf = mergeReleasePage(shelf, spotifyResult(0, [], 0, { limited: true, unverified: [release(9, null)] }));
  assert.equal(shelf.unverified.length, 1);
  shelf = mergeReleasePage(shelf, spotifyResult(0, [release(2, '2024', { totalTracks: 8 })], 10));
  assert.deepEqual(shelf.unverified, []);
  shelf = mergeReleasePage(shelf, spotifyResult(10, [release(2, null, { totalTracks: null })], null));
  assert.equal(shelf.albums[0].releaseDate, '2024'); assert.equal(shelf.albums[0].totalTracks, 8);
});
test('ambient colour comes from the photo and always keeps white text readable', () => {
  for (const pixel of [[255, 255, 255, 255], [250, 220, 20, 255], [20, 200, 90, 255], [0, 0, 0, 255]]) {
    const color = ambientColor(Array(16).fill(pixel).flat());
    assert.ok(1.05 / (relativeLuminance(color) + 0.05) >= 7, String(color));
  }
  const [r, , b] = ambientColor([200, 30, 30, 255, 120, 120, 120, 255]);
  assert.ok(r > b);
  assert.equal(ambientColor([1, 2, 3, 0]), null);
});
test('release metadata is captured only from valid values; nulls are never written', async () => {
  assert.deepEqual(collectAlbumMetadata([items[0], { id: id(5), album_type: 'ep', total_tracks: 0, release_date: 'soon' }], 0),
    [{ id: id(2), fields: { album_type: 'album', total_tracks: 10, release_date: '2020-03-02', metadata_fetched_at: new Date(0).toISOString() } }]);
  const [partial] = collectAlbumMetadata([{ id: id(5), album_type: 'single' }]);
  assert.deepEqual(Object.keys(partial.fields), ['album_type', 'metadata_fetched_at']);
  const writes = [];
  const db = error => ({ from: () => ({ update: fields => ({ eq: async (column, value) => { writes.push(value); return { error }; } }) }) });
  await persistAlbumMetadata(db(null), items);
  assert.equal(writes.length, items.length);
  writes.length = 0;
  await persistAlbumMetadata(db({ code: 'PGRST204' }), items);
  assert.equal(writes.length, 1);
  await persistAlbumMetadata({}, items);
});
test('two five-release previews and a full grid; no countdown or blurred artwork', () => {
  const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
  const page = read('../src/components/artist/ArtistPageClient.jsx');
  const grid = read('../src/components/artist/ArtistReleasesClient.jsx');
  const card = read('../src/components/artist/AlbumCard.jsx');
  const hook = read('../src/components/artist/useArtistSection.js');
  const header = read('../src/components/artist/ArtistHeader.jsx');
  assert.match(page, /slice\(0, PREVIEW_SIZE\)/); assert.match(page, /md:grid-cols-5/); assert.match(page, /group-hover:!opacity-100/);
  assert.doesNotMatch(page, /Show more|Load more/);
  assert.match(grid, /lg:grid-cols-5/); assert.match(grid, /mode: 'all'/); assert.match(grid, /incomplete &&/);
  assert.doesNotMatch(page + grid, /Spotify is busy|in \$\{|spotify\.pocapay/);
  assert.doesNotMatch(card, /album\.spotifyUrl/); assert.doesNotMatch(hook, /setInterval/);
  assert.doesNotMatch(page, /SpotifyAttribution/); assert.doesNotMatch(grid, /SpotifyAttribution/);
  assert.match(header, /w-full h-full object-cover rounded-full/); assert.match(header, /href=\{artist\.spotifyUrl\}/);
  assert.doesNotMatch(header, /blur|url\(|filter:/);
  assert.match(read('../src/lib/artistRemote.js'), /Ratelimit\.slidingWindow\(artistCallBudget\(ARTIST_CALLS_PER_30S\), '30 s'\)/);
});

const loaded = (extra = {}) => ({ ...emptyShelf(), loaded: true, ...extra });
const albumsOf = n => Array.from({ length: n }, (_, i) => release(i + 2, '2020'));

test('saved releases first, then Spotify even when Supabase already has some', () => {
  assert.deepEqual(nextAutoRequest(emptyShelf(), 'preview'), { source: 'local', offset: 0 });
  const shelf = mergeReleasePage(emptyShelf(), localResult(0, albumsOf(10), 10));
  assert.deepEqual(nextAutoRequest(shelf, 'preview'), { source: 'spotify', offset: 0 });
  assert.deepEqual(nextAutoRequest(shelf, 'all'), { source: 'local', offset: 10 });
});
test('the full listing keeps the cursor and stops when the remote catalog ends', () => {
  let shelf = mergeReleasePage(emptyShelf(), localResult(0, albumsOf(1), null));
  shelf = mergeReleasePage(shelf, spotifyResult(0, albumsOf(10), 10));
  assert.deepEqual(nextAutoRequest(shelf, 'all'), { source: 'spotify', offset: 10 });
  shelf = mergeReleasePage(shelf, spotifyResult(10, [], null));
  assert.equal(nextAutoRequest(shelf, 'all'), null);
});
test('a catalog already cached to its end makes no Spotify request and no button', () => {
  const shelf = mergeReleasePage(emptyShelf(), localResult(0, albumsOf(4), null, { remoteNextOffset: null }));
  assert.equal(nextAutoRequest(shelf, 'preview'), null); assert.equal(nextAutoRequest(shelf, 'all'), null);
  assert.equal(hasMoreReleases(shelf, false), false);
});
test('preview continues only while short of five; both modes are bounded', () => {
  assert.deepEqual(nextAutoRequest(loaded({ remoteNext: 10 }), 'preview'), { source: 'spotify', offset: 10 });
  assert.equal(nextAutoRequest(loaded({ albums: albumsOf(5), remoteNext: 10 }), 'preview'), null);
  for (const mode of ['preview', 'all']) {
    assert.equal(nextAutoRequest(loaded({ remoteNext: 40 }), mode, { local: 0, spotify: MAX_SPOTIFY_PAGES[mode] }), null);
  }
});
test('the title links only when the listing has more', () => {
  assert.equal(hasMoreReleases(loaded({ albums: albumsOf(5), remoteNext: null }), false), false);
  assert.equal(hasMoreReleases(loaded({ albums: albumsOf(6), remoteNext: null }), false), true);
  assert.equal(hasMoreReleases(loaded({ albums: albumsOf(2), remoteNext: 10 }), false), true);
  assert.equal(hasMoreReleases(loaded({ albums: albumsOf(2), remoteNext: 10 }), true), false);
  assert.deepEqual(SECTIONS.map(x => [x.group, x.slug]), [['album', 'albums'], ['single', 'singles']]);
});
test('short waits are absorbed a limited number of times', () => {
  assert.equal(waitSeconds(12, 0), 12); assert.equal(waitSeconds(null, 1), 30);
  assert.equal(waitSeconds(600, 0), null); assert.equal(waitSeconds(12, 2), null);
});
test('same-date releases keep one order whatever source arrives first', () => {
  const a = release(2, '2024', { title: 'B side' }), b = release(3, '2024', { title: 'A side' });
  const first = mergeReleasePage(emptyShelf(), localResult(0, [a, b], null));
  const second = mergeReleasePage(first, spotifyResult(0, [a, b], null));
  assert.deepEqual(first.albums.map(x => x.id), [id(3), id(2)]);
  assert.deepEqual(second.albums.map(x => x.id), [id(3), id(2)]);
});
