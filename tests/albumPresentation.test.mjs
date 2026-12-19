import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { coverAmbientColor, averageAlbumRating, albumShareUrl, copyAlbumLink, shareAlbumLink } from '../src/lib/albumPresentation.mjs';
import { scrollEdges } from '../src/lib/scrollEdges.mjs';

test('cover tint chooses the frequent hue, with a dark neutral fallback', () => {
  const pixels = new Uint8ClampedArray([...Array.from({length:80},()=>[30,150,65,255]).flat(), ...Array.from({length:20},()=>[245,245,245,255]).flat()]);
  assert.match(coverAmbientColor(pixels), /^hsl\(13[0-9] 45% 22%\)$/);
  assert.match(coverAmbientColor(new Uint8ClampedArray([200,200,200,255])), /^hsl\(216 12% /);
  assert.equal(coverAmbientColor(new Uint8ClampedArray([0,0,0,0])), null);
});
test('the average is computed consistently using the visible ratings', () => {
  assert.equal(averageAlbumRating([{rating:10},{rating:8}]), '9.0');
  assert.equal(averageAlbumRating([{rating:'8'},{rating:0},{rating:11},{rating:null}]), '8.0');
  assert.equal(averageAlbumRating([]), null);
});
test('share uses a clean canonical album URL with no hash or private data', () => {
  assert.equal(albumShareUrl('https://tornamesa.app/search?q=abc#review-1','abc'), 'https://tornamesa.app/album/abc');
});
test('copy prefers clipboard, falls back only when necessary, reports failure accurately', async () => {
  const calls = [];
  assert.equal(await copyAlbumLink('url', {clipboard:{writeText:async value=>calls.push(value)}},()=>{throw Error('unused')}), true);
  assert.deepEqual(calls,['url']);
  assert.equal(await copyAlbumLink('url', {clipboard:{writeText:async()=>{throw Error('rejected')}}},value=>value==='url'), true);
  assert.equal(await copyAlbumLink('url', {},()=>false), false);
});
test('native share uses OS share, cancellation never copies, unavailable share falls back to copy', async () => {
  const data = {title:'Album',url:'https://tornamesa.app/album/abc'};
  assert.equal(await shareAlbumLink(data,{share:async value=>assert.deepEqual(value,data)},()=>{throw Error('unused')}),'shared');
  assert.equal(await shareAlbumLink(data,{share:async()=>{throw Object.assign(Error('dismissed'),{name:'AbortError'})}},()=>{throw Error('unused')}),'cancelled');
  assert.equal(await shareAlbumLink(data,{},async url=>url===data.url),'copied');
  assert.equal(await shareAlbumLink(data,{share:async()=>{throw Error('blocked')}},async()=>false),'unavailable');
});
test('scroll hint only appears where additional content actually exists', () => {
  assert.deepEqual(scrollEdges({scrollLeft:0,scrollWidth:300,clientWidth:300}),{left:false,right:false});
  assert.deepEqual(scrollEdges({scrollLeft:0,scrollWidth:500,clientWidth:300}),{left:false,right:true});
  assert.deepEqual(scrollEdges({scrollLeft:100,scrollWidth:500,clientWidth:300}),{left:true,right:true});
  assert.deepEqual(scrollEdges({scrollLeft:199.6,scrollWidth:500,clientWidth:300}),{left:true,right:false});
});
test('album layout keeps cover, actions, tracklist and reviews in the agreed order', () => {
  const read = path=>readFileSync(new URL(path,import.meta.url),'utf8');
  const page=read('../src/app/album/[id]/page.js');
  assert.ok(page.indexOf('alt={album.title}') < page.indexOf('<h1 className='));
  assert.ok(page.indexOf('<h1 className=') < page.indexOf('onClick={handleQuickLog}'));
  assert.ok(page.indexOf('aria-label="Tracklist"') < page.indexOf('<ReviewsSection reviews='));
  assert.match(page,/api\.registerListen\(album\.id, user\.id, null, null\)/);
  assert.match(page,/api\.createReview\(/);
  assert.match(page,/groupTracksByDisc\(album\.tracks\)/);
  assert.match(page,/isTracklistPaused\(album\)/);
  assert.match(page,/href=\{album.spotifyUrl\}/);
  assert.match(page,/\[overflow-wrap:anywhere\]/);
  assert.doesNotMatch(page,/text-sm text-stone-200 truncate/);
  const dialog=read('../src/components/album/AlbumDialog.jsx');
  assert.match(dialog,/dialog\.showModal\(\)/);
  assert.match(dialog,/onCancel=/);
  assert.match(dialog,/safe-area-inset-bottom/);
  assert.match(dialog,/album-dialog-max,90dvh/);
  assert.match(dialog,/previousFocus\.focus/);
  const reviews=read('../src/components/album/ReviewsSection.jsx');
  assert.match(reviews,/line-clamp-2/);
  assert.match(reviews,/<AlbumDialog title="Full review"/);
  assert.match(reviews,/averageAlbumRating\(reviews\)/);
  const rail=read('../src/components/ScrollRail.jsx');
  assert.match(rail,/pointer-events-none/);
  assert.match(rail,/ResizeObserver/);
});


test('desktop tracks are denser, Spotify belongs to the tracklist, and mobile action sheets are inset without shrinking touch targets', () => {
  const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
  const page=read('../src/app/album/[id]/page.js');
  assert.match(page,/min-h-\[52px\] md:min-h-\[40px\]/);
  const tracklist=page.slice(page.indexOf('<section aria-label="Tracklist"'),page.indexOf('<ReviewsSection reviews='));
  assert.match(tracklist,/Open in Spotify/);
  assert.doesNotMatch(page.slice(page.indexOf('<ReviewsSection reviews=')),/Open in Spotify/);
  const modal=read('../src/components/album/AlbumDialog.jsx');
  assert.match(modal,/const mobileSurface = wide/);
  assert.match(modal,/w-\[calc\(100%_-_24px\)\] max-w-\[420px\] rounded-xl/);
  assert.match(modal,/max\(8px,env\(safe-area-inset-bottom\)\)/);
  assert.match(modal,/h-11 w-11/);
  assert.match(modal,/md:max-w-2xl/);
  assert.match(read('../src/components/album/AlbumOptions.jsx'),/min-h-\[48px\]/);
  assert.match(read('../src/components/album/SaveToListModal.jsx'),/min-h-\[52px\]/);
  assert.match(page,/w-full min-h-\[44px\] md:min-h-\[50px\]/);
});
