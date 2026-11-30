import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { collectArtistCredits, persistArtistCredits } from '../src/lib/artistCredits.mjs';
const id = n => String(n).padStart(22, '0');
const raw = (n = 1) => ({ id: id(n), artists: [{id: id(100), name:'Méne'}, {id:id(101),name:'Nsqk'}] });

test('preserves ordered collaboration credits and distinct IDs of homonyms', () => {
  const album = raw();
  album.artists.push({id:id(102),name:'Nsqk'}, {id:id(101),name:'Nsqk'});
  assert.deepEqual(collectArtistCredits([album]), [{album_id:id(1), artists:[
    {id:id(100),name:'Méne'}, {id:id(101),name:'Nsqk'}, {id:id(102),name:'Nsqk'},
  ]}]);
});
test('rejects incomplete credits and never guesses IDs from names', () => {
  assert.deepEqual(collectArtistCredits([{...raw(), artists:[...raw().artists, {name:'Unknown'}]},
    {id:'wrong',artists:raw().artists}, {id:id(5),artists:[]}, {id:id(6),artist:'Nsqk'}]), []);
});
test('deduplicates albums and submits bounded batches without additional fetches', async () => {
  const batches = [];
  const db = {rpc: async (name, args) => {assert.equal(name,'persist_album_artist_credits'); batches.push(args.p_albums); return {error:null};}};
  const result = await persistArtistCredits(db, [...Array.from({length:12},(_,i)=>raw(i+1)),raw(1)]);
  assert.deepEqual(result,{saved:12,failed:0});
  assert.deepEqual(batches.map(b=>b.length),[10,2]);
});
test('does not call the RPC without valid raw artist credits', async () => {
  assert.deepEqual(await persistArtistCredits({rpc:()=>assert.fail('unexpected call')},[{id:id(1)}]),{saved:0,failed:0});
});
test('optional catalog indexing failure does not interrupt existing workflows', async () => {
  const db={rpc:async()=>({error:{code:'PGRST202'}})};
  assert.deepEqual(await persistArtistCredits(db,[raw()]),{saved:0,failed:1});
  assert.deepEqual(await persistArtistCredits({rpc:async()=>{throw Error('network');}},[raw()]),{saved:0,failed:1});
});
const read = path => readFileSync(new URL(path, import.meta.url),'utf8');
test('integrates search, complete/partial album details and direct listen', () => {
  const resolve=read('../src/lib/albumResolve.js');
  assert.match(resolve,/await persistArtistCredits\(supabase, rawAlbums\)/);
  assert.match(resolve,/await persistArtistCredits\(supabase, \[albumData\]\)/);
  assert.match(resolve,/await upsertAlbumsMapped\(mapped\.map\(\(\{ _noise, \.\.\.m \}\) => m\), items\)/);
  assert.match(resolve,/ignoreDuplicates: true/);
  assert.match(read('../src/app/api/albums/[id]/route.js'),/await upsertAlbumBasicFromSpotify\(album\)/);
  assert.match(read('../src/app/api/listen/route.js'),/await persistArtistCredits\(supabase, \[albumData\]\)/);
  assert.doesNotMatch(read('../src/lib/artistCredits.mjs'),/\bfetch\(|spotifyFetch\(/);
});
test('migration grants write/read only to service role and guards route names', () => {
  const sql=read('../supabase/migrations/20261130_01_artist_identities.sql');
  assert.match(sql,/ALTER TABLE public\.artists ENABLE ROW LEVEL SECURITY/);
  assert.match(sql,/ALTER TABLE public\.album_artists ENABLE ROW LEVEL SECURITY/);
  assert.match(sql,/REVOKE ALL ON FUNCTION public\.persist_album_artist_credits\(jsonb\) FROM PUBLIC, anon, authenticated/);
  assert.match(sql,/SECURITY INVOKER/);
  assert.doesNotMatch(sql,/SECURITY DEFINER|(?:UPDATE|DELETE FROM|INSERT INTO) public\.(?:listens|reviews)\b/i);
  for(const name of ['artist','diary','search','discover','compare','list','auth','onboarding','privacy','terms']) {
    assert.ok(sql.includes("'"+name+"'"));
    assert.ok(read('../src/lib/validators.js').includes("'"+name+"'"));
  }
});
