import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLiveSearch, readSearchSnapshot, saveSearchSnapshot, initialSearch,
  SEARCH_SNAPSHOT_KEY, LOCAL_DELAY_MS, REMOTE_DELAY_MS, REMOTE_SPACING_MS, SNAPSHOT_TTL_MS } from '../src/lib/liveSearch.mjs';

const flush = async () => { for (let i = 0; i < 15; i++) await Promise.resolve(); };
function fixture({ defer = false, rejectFull = false } = {}) {
  let now = 0, counter = 0, state = initialSearch();
  const tasks = new Map(), calls = [], deferred = [];
  const search = (kind) => (query, filter, opts) => {
    if (kind === 'artist') opts = filter;
    const call = { kind, query, scope: opts.localOnly ? 'local' : 'full', signal: opts.signal };
    calls.push(call);
    if (defer) return new Promise((resolve, reject) => deferred.push({ ...call, resolve, reject }));
    if (rejectFull && !opts.localOnly) return Promise.reject(new Error('temporarily unavailable'));
    return Promise.resolve([{ id: query + ':' + kind + ':' + call.scope }]);
  };
  const controller = createLiveSearch({
    searchAlbums: search('album'), searchArtists: search('artist'),
    onState: s => { state = s; }, now: () => now,
    schedule(fn, delay) { const id = ++counter; tasks.set(id, { fn, time: now + delay }); return id; },
    unschedule: id => tasks.delete(id),
  });
  async function tick(ms) {
    const end = now + ms;
    while (true) {
      const next = [...tasks].sort((a,b) => a[1].time - b[1].time)[0];
      if (!next || next[1].time > end) break;
      now = next[1].time;
      tasks.delete(next[0]);
      next[1].fn();
      await flush();
    }
    now = end;
    await flush();
  }
  return { controller, tick, calls, deferred, state: () => state };
}

test('fast typing does not query anything until settled; local results arrive before remote', async () => {
  const f = fixture();
  for (const query of ['g','go','god','gods','godsp','godspeed']) {
    f.controller.change(query); await f.tick(100);
  }
  assert.equal(f.calls.length, 0);
  await f.tick(LOCAL_DELAY_MS);
  assert.deepEqual(f.calls.map(c => [c.query,c.scope]), [['godspeed','local'],['godspeed','local']]);
  assert.equal(f.state().results[0].id, 'godspeed:album:local');
  await f.tick(REMOTE_DELAY_MS);
  assert.deepEqual(f.calls.map(c => c.scope), ['local','local','full','full']);
  assert.equal(f.state().results[0].id, 'godspeed:album:full');
  assert.equal(f.state().complete,true);
});

test('stale responses after editing, clear, or filter change cannot overwrite the current page', async () => {
  const f = fixture({ defer: true });
  f.controller.change('godspeed','all');
  await f.tick(LOCAL_DELAY_MS);
  f.controller.change('radiohead','artist');
  assert.ok(f.deferred.every(c => c.signal.aborted));
  for (const call of f.deferred) call.resolve([{id:'stale'}]);
  await flush();
  assert.deepEqual(f.state().artists, []);
  assert.deepEqual(f.state().results, []);
  await f.tick(LOCAL_DELAY_MS);
  const call = f.deferred.at(-1);
  assert.equal(call.kind,'artist');
  call.resolve([{id:'new'}]);
  await flush();
  assert.deepEqual(f.state().artists,[{id:'new'}]);
  f.controller.change('','artist');
  await f.tick(3000);
  assert.deepEqual(f.state().artists,[]);
  assert.equal(f.state().pending,false);
  assert.equal(f.calls.length,3);
});

test('Enter promotes the current request immediately and does not duplicate it', async () => {
  const f = fixture();
  f.controller.change('gds pee','album');
  f.controller.change('gds pee','album',{immediate:true});
  f.controller.change('gds pee','album',{immediate:true});
  await flush(); await f.tick(5000);
  assert.deepEqual(f.calls.map(c => c.scope),['full']);
  assert.equal(f.state().complete,true);
});

test('automatic full queries are spaced, while local previews remain responsive', async () => {
  const f = fixture();
  f.controller.change('radio','album');
  await f.tick(REMOTE_DELAY_MS);
  f.controller.change('radiohead','album');
  await f.tick(LOCAL_DELAY_MS);
  assert.deepEqual(f.calls.map(x => x.scope),['local','full','local']);
  await f.tick(REMOTE_SPACING_MS - LOCAL_DELAY_MS - 1);
  assert.equal(f.calls.length,3);
  await f.tick(1);
  assert.deepEqual(f.calls.map(x=>x.scope),['local','full','local','full']);
});

test('remote failure preserves local results and late local success never overwrites remote success', async () => {
  const f = fixture({ rejectFull: true });
  f.controller.change('gybe','album');
  await f.tick(REMOTE_DELAY_MS);
  assert.equal(f.state().results[0].id,'gybe:album:local');
  assert.equal(f.state().error,null);
  const g = fixture({ defer:true });
  g.controller.change('gybe','album');
  await g.tick(REMOTE_DELAY_MS);
  g.deferred[1].resolve([{id:'remote'}]);
  await flush();
  g.deferred[0].resolve([{id:'late local'}]);
  await flush();
  assert.deepEqual(g.state().results,[{id:'remote'}]);
  assert.equal(g.state().pending,false);
});

test('session snapshot restores query, filter, cards, and scroll without remote requests; expires safely', () => {
  const values = new Map();
  const storage = { getItem: k=>values.get(k), setItem:(k,v)=>values.set(k,v), removeItem:k=>values.delete(k) };
  const state = {...initialSearch(), query:'gybe', filter:'album', complete:true, results:[{id:'album'}]};
  saveSearchSnapshot(storage,state,900,1000);
  const cached = readSearchSnapshot(storage,1001);
  assert.equal(cached.scrollY,900);
  assert.equal(cached.query,'gybe');
  assert.deepEqual(cached.results,state.results);
  const f = fixture();
  f.controller.restore(cached);
  assert.equal(f.calls.length,0);
  assert.equal(f.state().filter,'album');
  assert.equal(readSearchSnapshot(storage,1000+SNAPSHOT_TTL_MS+1),null);
  saveSearchSnapshot(storage,initialSearch());
  assert.equal(values.has(SEARCH_SNAPSHOT_KEY),false);
});

test('mobile rails scroll horizontally with full labels while album cards stay in a responsive grid', () => {
  const page = readFileSync(new URL('../src/app/search/page.js',import.meta.url),'utf8');
  const artists = readFileSync(new URL('../src/components/artist/ArtistResults.jsx',import.meta.url),'utf8');
  assert.match(page,/grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5/);
  assert.match(page,/max-w-xl mx-auto mb-7/);
  assert.match(page,/overflow-x-auto overscroll-x-contain/);
  assert.match(page,/flex flex-nowrap w-max min-w-full items-center justify-center/);
  assert.match(page,/aria-label=\{item.label\}/);
  assert.match(page,/label: "Compilations"/);
  assert.match(page,/label: "Singles \/ EPs"/);
  assert.doesNotMatch(page,/compactLabel/);
  assert.match(page,/whitespace-nowrap/);
  assert.match(page,/min-h-\[44px\] min-w-\[44px\] shrink-0/);
  assert.match(page,/aria-label="Clear search"/);
  assert.match(page,/overflow-wrap:anywhere/);
  assert.match(artists,/flex flex-nowrap/);
  assert.match(artists,/overflow-x-auto overscroll-x-contain/);
  assert.match(artists,/shrink-0 min-w-0 snap-start/);
  assert.match(artists,/md:grid-cols-6/);
  assert.match(artists,/overflow-wrap:anywhere/);
  assert.doesNotMatch(page + artists,/line-clamp-\d|truncate\b/);
  assert.doesNotMatch(page,/type="submit"/);
});

test('release heading follows the filter and metadata does not repeat the selected type', async () => {
  const { searchReleaseHeading, searchReleaseMetadata } = await import('../src/lib/searchPresentation.mjs');
  for (const [type, heading, label] of [
    ['album', 'Albums', 'Album'],
    ['single', 'Singles / EPs', 'Single / EP'],
    ['compilation', 'Compilations', 'Compilation'],
  ]) {
    const album = {releaseDate:'2021', albumType:type};
    assert.equal(searchReleaseHeading(type),heading);
    assert.equal(searchReleaseMetadata(album,'all'), '2021 · ' + label);
    assert.equal(searchReleaseMetadata(album,type),'2021');
    assert.equal(searchReleaseMetadata({...album,releaseDate:'N/A'},type),'');
    assert.equal(searchReleaseMetadata({...album,releaseDate:null},'all'),label);
  }
  assert.equal(searchReleaseHeading('all'),'Albums');
  assert.equal(searchReleaseMetadata({releaseDate:'2024',albumType:'unknown'},'all'),'2024');
  const page = readFileSync(new URL('../src/app/search/page.js',import.meta.url),'utf8');
  assert.match(page,/aria-label=\{releaseHeading\}/);
  assert.match(page,/\{releaseHeading\}<\/h2>/);
  assert.match(page,/album=\{album\} filter=\{filter\}/);
});

test('artist local preview explicitly bypasses remote and freshness with real route execution', async () => {
  const path = new URL('../src/app/api/search/artists/route.js',import.meta.url);
  const source = readFileSync(path,'utf8').replace(/\r\n/g,'\n').replace(/^import[\s\S]*?;\n/gm,'');
  const bindings = `
    const NextResponse = { json: (data, init) => new Response(JSON.stringify(data), init) };
    const createSupabaseServer = () => ({});
    const artistQuery = x => x;
    const rateLimit = async () => ({ok:true});
    const clientKey = () => 'test';
    const ARTIST_RESULTS = 6;
    const searchSavedArtists = async () => Array.from({length:10},(_,i)=>({id:String(i),name:'Artist',imageUrl:null,albums:1}));
    const searchArtists = () => { throw Error('remote on local preview'); };
  `;
  const { GET } = await import('data:text/javascript,' + encodeURIComponent(bindings + source));
  const response = await GET(new Request('https://example.test/api/search/artists?q=gybe&scope=local'));
  assert.equal(response.status,200);
  const result = await response.json();
  assert.equal(result.length,6);
  assert.deepEqual(Object.keys(result[0]),['id','name','imageUrl']);
});
