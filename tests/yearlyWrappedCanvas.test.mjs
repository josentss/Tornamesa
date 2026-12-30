import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { YEARLY_CARDS, YEARLY_THEMES } from '../src/lib/storyThemes.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const url = (code) => 'data:text/javascript,' + encodeURIComponent(code);
const logo = url(read('../src/lib/shareLogo.js'));
const primitives = url(read('../src/lib/monthlyWrappedImage.js')
  .replace("'./shareLogo'", JSON.stringify(logo)));
const engine = await import(url(read('../src/lib/yearlyWrappedCanvas.js')
  .replace("'./monthlyWrappedImage'", JSON.stringify(primitives))
  .replace("'./shareLogo'", JSON.stringify(logo))));

// Records the text drawn; every other canvas call is accepted.
function recorder() {
  const texts = [];
  const target = { globalAlpha: 1 };
  target.createLinearGradient = () => ({ addColorStop() {} });
  const ctx = new Proxy(target, {
    get(obj, key) {
      if (key === 'fillText') return (text) => texts.push(String(text));
      if (key === 'measureText') return (text) => ({ width: String(text).length * 10 });
      return key in obj ? obj[key] : () => {};
    },
    set(obj, key, value) { obj[key] = value; return true; },
  });
  return { ctx, texts };
}

const data = {
  username: 'ana', year: 2026,
  summary: { totalListens: 561, uniqueAlbums: 226, uniqueArtists: 145, discoveries: 20, repeatListens: 335 },
  monthly: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, listens: i + 1 })),
  albums: Array.from({ length: 9 }, (_, i) => ({ title: 'Album ' + i, artist: 'Artist', cover: null, count: 9 - i })),
  artists: [{ name: 'Radiohead', albums: 12, listens: 68, photo: null }],
  first: { title: 'Opening', artist: 'A', cover: null, date: '2026-01-02' },
  last: { title: 'Closing', artist: 'B', cover: null, date: '2026-12-31' },
};
const draw = (card, value = data, t = 1) => {
  const { ctx, texts } = recorder();
  engine.drawYearlyCard(ctx, { card, data: value, images: new Map(), theme: YEARLY_THEMES.night, logo: null, t });
  return texts;
};

test('every story draws at the start, middle and end of its entrance, full or empty', () => {
  const empty = { ...data, albums: [], artists: [], monthly: [], first: null, last: null,
    summary: { totalListens: 0, uniqueAlbums: 0, uniqueArtists: 0, discoveries: 0, repeatListens: 0 } };
  for (const card of Object.keys(YEARLY_CARDS)) {
    for (const value of [data, empty]) {
      for (const t of [0, 0.5, 1]) assert.ok(draw(card, value, t).some((text) => text.startsWith('@ana')), card);
    }
  }
});

test('the finished image shows the real totals, every month and the owner dates', () => {
  assert.ok(draw('summary').includes('561') && draw('intro').includes('561 times'));
  assert.deepEqual(Object.keys(YEARLY_CARDS).at(-1), 'summary');
  const insights = draw('insights');
  for (let i = 1; i <= 12; i++) assert.ok(insights.includes(String(i)), 'month ' + i);
  const bookends = draw('bookends');
  assert.ok(bookends.includes('SIDE A · JANUARY 2') && bookends.includes('SIDE B · DECEMBER 31'));
  assert.ok(draw('artists').includes('68 listens · 12 different albums'));
  assert.ok(draw('summary').includes('total album listens') && draw('summary').includes('different albums'));
  for (const card of ['intro', 'summary']) {
    // The welcome must not spoil what comes next.
    assert.equal(draw(card).includes('Album 0'), card === 'summary', 'only the last story names albums');
  }
});

test('the collage fills only complete grids', () => {
  assert.deepEqual([1, 4, 6, 9, 12].map((n) => engine.collageLayout(n).total), [1, 4, 6, 9, 9]);
  assert.equal(engine.collageLayout(8).total, 6);
});

test('the yearly data route checks privacy and quota first, and only the owner spends Spotify calls', () => {
  const route = read('../src/app/api/profiles/username/[username]/yearly-wrapped/route.js');
  const order = ["canViewWithFollows(supabase, viewer, profile, 'top')", 'await rateLimit(', "supabase.rpc('yearly_top_stats'", 'topArtistPhotos(supabase']
    .map((code) => route.indexOf(code));
  assert.ok(order.every((at, i) => at > (order[i - 1] ?? 0)));
  assert.match(route, /photos'\) === 'fetch' && viewer\?\.id === profile\.id/);
  assert.match(route, /private, no-store/);
});

test('both rankings order artists by listens', () => {
  const sql = read('../supabase/migrations/20261229_01_yearly_artists_by_listens.sql');
  assert.match(sql, /ORDER BY listens DESC, name ASC/);
  assert.doesNotMatch(sql, /albums DESC/);
});

test('the gallery shares a prepared PNG, can pause and respects reduced motion', () => {
  const gallery = read('../src/components/yearly/YearlyWrappedGallery.jsx');
  for (const code of ['toBlob', 'prefers-reduced-motion', '"Pause" : "Play"', 'navigator.canShare', 'AbortError', 'Download PNG', 'Share image']) {
    assert.ok(gallery.includes(code), code);
  }
});

test('the monthly artist covers are loaded with the normal time limit', () => {
  // Array.map would pass the index as the timeout and drop every cover.
  assert.doesNotMatch(read('../src/lib/monthlyWrappedImage.js'), /\.map\(loadImage\)/);
});

test('greetings shown while playing never reach the exported image', () => {
  const texts = (live) => {
    const { ctx, texts: out } = recorder();
    engine.drawYearlyCard(ctx, { card: 'intro', data, images: new Map(), theme: YEARLY_THEMES.night, logo: null, live });
    return out.join('|');
  };
  assert.match(texts(true), /WELCOME TO YOUR WRAPPED.*drop the needle/);
  assert.doesNotMatch(texts(false), /WELCOME|needle/);
});

test('cards carry a section label but never repeat the year around it', () => {
  for (const card of Object.keys(YEARLY_CARDS)) {
    const texts = draw(card);
    assert.ok(!texts.some((text) => text.includes('2026  ·') || text.includes('·  2026')), card);
  }
  assert.ok(draw('albums').includes('TOP ALBUMS'));
});

test('the record label follows the sleeve color', () => {
  assert.equal(engine.dominantColor([200, 30, 30, 255, 10, 10, 10, 255]), 'rgb(200, 30, 30)');
  assert.equal(engine.dominantColor([128, 128, 128, 255]), '#d6d3cd');
});
