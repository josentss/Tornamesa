// Yearly Wrapped story cards (1080×1920), drawn in the browser with canvas.
// One function draws a card at any moment of its entrance: the gallery animates
// t from 0 to 1, and the shared PNG is the same drawing at t = 1.
import { box, circle, cover, ellipsize, fitSize, font, loadFonts, loadImage, photo, wrap, write }
  from './monthlyWrappedImage';
import { shareLogo } from './shareLogo';

export const STORY_WIDTH = 1080;
export const STORY_HEIGHT = 1920;
const PAD = 80;
const INNER = STORY_WIDTH - PAD * 2;
const MID = STORY_WIDTH / 2;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December'];
const fmt = (value) => new Intl.NumberFormat('en').format(Math.round(Number(value) || 0));
const word = (count, noun) => (Number(count) === 1 ? noun : noun + 's');
const plural = (count, noun) => `${fmt(count)} ${word(count, noun)}`;

const clamp = (v) => Math.max(0, Math.min(1, v));
const ease = (v) => 1 - (1 - clamp(v)) ** 3;
// Progress of one element that starts at `from` and lasts `span` of the entrance.
const step = (t, from, span = 0.45) => ease((t - from) / span);

// Fade and rise into place.
function enter(ctx, progress, draw, distance = 60) {
  if (progress <= 0) return;
  ctx.save();
  ctx.globalAlpha *= progress;
  ctx.translate(0, (1 - progress) * distance);
  draw();
  ctx.restore();
}

export async function loadYearlyImages(data) {
  const sources = [
    ...data.albums.map((a) => a.cover), data.first?.cover, data.last?.cover,
    ...data.artists.map((a) => a.photo),
  ].filter(Boolean);
  const [entries] = await Promise.all([
    Promise.all([...new Set(sources)].map(async (src) => [src, await loadImage(src)])),
    loadFonts(),
  ]);
  return new Map(entries);
}

const logos = new Map();
export async function loadYearlyLogo(theme) {
  if (!logos.has(theme.text)) logos.set(theme.text, await loadImage(shareLogo(theme.text).src));
  return logos.get(theme.text);
}

// The record: grooves, an accent label and two marks that show it turning.
function record(ctx, x, y, radius, theme, angle) {
  circle(ctx, x, y, radius, '#05080c', theme.border);
  for (const scale of [0.92, 0.82, 0.7, 0.58, 0.46]) circle(ctx, x, y, radius * scale, '#05080c', '#2a3645');
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = radius * 0.4;
  for (const start of [-0.35, Math.PI - 0.35]) {
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.69, start, start + 0.3);
    ctx.stroke();
  }
  circle(ctx, 0, 0, radius * 0.34, theme.accent);
  circle(ctx, 0, 0, radius * 0.24, theme.accent, theme.bg);
  circle(ctx, 0, 0, radius * 0.05, theme.bg);
  ctx.restore();
}

function crop(ctx, image, x, y, width, height, theme) {
  if (!image) {
    box(ctx, x, y, width, height, 0, theme.shade);
    return;
  }
  const scale = Math.max(width / image.width, height / image.height);
  const sw = width / scale;
  const sh = height / scale;
  ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, width, height);
}

function lines(ctx, text, x, y, { size, width, max = 2, color, align = 'left', weight = 800 }) {
  font(ctx, size, weight, -1);
  const rows = wrap(ctx, text, width, max);
  rows.forEach((row, i) => write(ctx, row, x, y + i * size * 1.14,
    { size, weight, color, align, tracking: -1 }));
  return y + rows.length * size * 1.14;
}

// Every card shares one frame: centered wordmark on top, signature at the bottom.
function frame(ctx, data, theme, logoImage) {
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  const logo = shareLogo(theme.text);
  const width = logo.width * 1.15;
  const height = logo.height * 1.15;
  if (logoImage) ctx.drawImage(logoImage, MID - width / 2, 124 - height / 2, width, height);
  else write(ctx, 'Tornamesa', MID, 140, { size: 46, weight: 800, color: theme.text, align: 'center' });
  write(ctx, `@${data.username}  ·  tornamesa.app`, MID, 1844,
    { size: 28, weight: 600, color: theme.muted, align: 'center', max: INNER });
}

function kicker(ctx, text, x, y, theme, size = 26) {
  write(ctx, text, x, y, { size, weight: 800, color: theme.accent, tracking: 5, align: 'center' });
}

function heading(ctx, data, label, title, theme, t) {
  enter(ctx, step(t, 0), () => {
    kicker(ctx, `${data.year}  ·  ${label}`, MID, 236, theme);
    write(ctx, title, MID, 318, { size: fitSize(ctx, title, 68, 800, INNER), weight: 800,
      color: theme.text, align: 'center', tracking: -2 });
  });
}

function empty(ctx, title, theme, angle) {
  record(ctx, MID, 800, 270, theme, angle);
  write(ctx, title, MID, 1220, { size: 66, weight: 800, color: theme.text, align: 'center', max: INNER });
  write(ctx, 'No listening activity recorded yet.', MID, 1286, { size: 32, color: theme.muted, align: 'center' });
}

function tile(ctx, x, y, width, height, value, label, theme) {
  box(ctx, x, y, width, height, 32, theme.surface);
  const text = typeof value === 'string' ? value : fmt(value);
  const mid = x + width / 2;
  write(ctx, text, mid, y + height / 2 + 18,
    { size: fitSize(ctx, text, 92, 800, width - 48), weight: 800, color: theme.text, align: 'center', tracking: -3 });
  write(ctx, label, mid, y + height - 38, { size: 26, color: theme.muted, align: 'center', max: width - 32 });
}

function intro(ctx, data, images, theme, t) {
  const s = data.summary;
  enter(ctx, step(t, 0), () => {
    kicker(ctx, 'YOUR YEAR IN MUSIC', MID, 300, theme, 32);
    write(ctx, String(data.year), MID, 626, { size: fitSize(ctx, String(data.year), 340, 800, INNER),
      weight: 800, color: theme.text, align: 'center', tracking: -14 });
  });
  enter(ctx, step(t, 0.18), () => {
    box(ctx, PAD, 716, INNER, 440, 48, theme.accent);
    const total = fmt(s.totalListens);
    write(ctx, fmt(s.totalListens * step(t, 0.18, 0.6)), MID, 1008,
      { size: fitSize(ctx, total, 270, 800, INNER - 112), weight: 800, color: theme.bg, align: 'center', tracking: -9 });
    write(ctx, `total album ${word(s.totalListens, 'listen')}`, MID, 1092,
      { size: 40, weight: 600, color: theme.bg, align: 'center' });
  });
  enter(ctx, step(t, 0.34), () => {
    tile(ctx, PAD, 1180, 448, 280, s.uniqueAlbums * step(t, 0.34, 0.5), 'different albums', theme);
    tile(ctx, PAD + 472, 1180, 448, 280, s.uniqueArtists * step(t, 0.34, 0.5), 'artists', theme);
  });
  // A shelf with the records that opened the door to this year.
  const shelf = data.albums.slice(0, 5);
  const start = MID - (shelf.length * 188 - 20) / 2;
  shelf.forEach((item, i) => enter(ctx, step(t, 0.5 + i * 0.05), () =>
    crop(ctx, images.get(item.cover), start + i * 188, 1530, 168, 168, theme)));
}

// The one image to share: the album and the artist of the year, then the totals.
function summary(ctx, data, images, theme, t) {
  heading(ctx, data, 'WRAPPED', 'My year in records', theme, t);
  const first = data.albums[0];
  const artist = data.artists[0];
  const column = (label, x, picture, names, from) => enter(ctx, step(t, from), () => {
    const mid = x + 220;
    picture(x);
    kicker(ctx, label, mid, 868, theme, 24);
    const top = names[0] || 'None yet';
    write(ctx, top, mid, 926, { size: fitSize(ctx, top, 46, 800, 620), weight: 800,
      color: theme.text, align: 'center', max: 440, tracking: -1 });
    // Places two to five continue under the picture of number one.
    names.slice(1, 5).forEach((name, i) => write(ctx, `${i + 2}. ${name}`, mid, 986 + i * 52,
      { size: 30, color: theme.muted, align: 'center', max: 430 }));
  });
  column('TOP ALBUM', PAD, (x) => cover(ctx, images.get(first?.cover), x, 374, 440, 24, theme),
    data.albums.map((a) => a.title), 0.1);
  column('TOP ARTIST', PAD + 480, (x) => photo(ctx, images.get(artist?.photo), x, 374, 440, theme, artist?.name || '?'),
    data.artists.map((a) => a.name), 0.2);
  enter(ctx, step(t, 0.4), () => {
    box(ctx, PAD, 1214, INNER, 290, 48, theme.accent);
    const total = fmt(data.summary.totalListens);
    write(ctx, total, MID, 1396, { size: fitSize(ctx, total, 200, 800, INNER - 112), weight: 800,
      color: theme.bg, align: 'center', tracking: -7 });
    write(ctx, `total album ${word(data.summary.totalListens, 'listen')}`, MID, 1462,
      { size: 34, weight: 600, color: theme.bg, align: 'center' });
  });
  enter(ctx, step(t, 0.55), () => {
    const entries = monthlyEntries(data.monthly);
    const peak = entries.reduce((best, m) => (m.listens > (best?.listens || 0) ? m : best), null);
    [[data.summary.uniqueAlbums, 'different albums'], [data.summary.uniqueArtists, 'artists'],
      [peak ? MONTHS[peak.month - 1].slice(0, 3) : '—', 'top month']].forEach(([value, label], i) =>
      tile(ctx, PAD + i * 312, 1528, 296, 216, value, label, theme));
  });
}

function album(ctx, data, images, theme, t, angle) {
  const first = data.albums[0];
  if (!first) return empty(ctx, 'Your album of the year', theme, angle);
  enter(ctx, step(t, 0), () => kicker(ctx, `${data.year}  ·  ALBUM OF THE YEAR`, MID, 236, theme));
  // The record slides out of the sleeve, then keeps turning.
  record(ctx, MID, 910 - 340 * step(t, 0.25, 0.6), 296, theme, angle);
  enter(ctx, step(t, 0, 0.35), () => {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 60;
    ctx.shadowOffsetY = -18;
    box(ctx, MID - 350, 660, 700, 700, 28, theme.shade);
    ctx.restore();
    cover(ctx, images.get(first.cover), MID - 350, 660, 700, 28, theme);
  }, 40);
  enter(ctx, step(t, 0.45), () => {
    const y = lines(ctx, first.title, MID, 1466, { size: fitSize(ctx, first.title, 78, 800, INNER * 1.6), width: INNER, color: theme.text, align: 'center' });
    write(ctx, first.artist, MID, y, { size: 38, color: theme.muted, align: 'center', max: INNER });
  });
  enter(ctx, step(t, 0.6), () => {
    const text = plural(first.count, 'listen');
    font(ctx, 40, 800);
    const width = ctx.measureText(text).width + 100;
    box(ctx, MID - width / 2, 1666, width, 92, 46, theme.accent);
    write(ctx, text, MID, 1726, { size: 40, weight: 800, color: theme.bg, align: 'center' });
  });
}

// Albums and artists share one layout. Covers are square, artists are round.
function ranking(ctx, list, theme, t, picture) {
  const [first, ...rest] = list;
  enter(ctx, step(t, 0.12), () => {
    box(ctx, PAD, 374, INNER, 620, 48, theme.surface);
    picture(first, MID - 180, 410, 360);
    kicker(ctx, 'NUMBER ONE', MID, 822, theme, 22);
    write(ctx, first.name, MID, 884, { size: fitSize(ctx, first.name, 60, 800, INNER - 64), weight: 800,
      color: theme.text, align: 'center', max: INNER - 64, tracking: -1 });
    write(ctx, first.note, MID, 930, { size: 30, color: theme.muted, align: 'center', max: INNER - 64 });
    write(ctx, plural(first.value, 'listen'), MID, 976, { size: 32, weight: 800, color: theme.accent, align: 'center' });
  });
  rest.forEach((item, i) => enter(ctx, step(t, 0.3 + i * 0.09), () => {
    const y = 1014 + i * 180;
    box(ctx, PAD, y, INNER, 164, 32, theme.surface);
    write(ctx, String(i + 2), PAD + 56, y + 100, { size: 48, weight: 800, color: theme.accent, align: 'center' });
    picture(item, PAD + 112, y + 22, 120);
    write(ctx, item.name, PAD + 264, y + 74, { size: 38, weight: 800, color: theme.text, max: 470 });
    write(ctx, item.note, PAD + 264, y + 120, { size: 28, color: theme.muted, max: 470 });
    const value = fmt(item.value);
    write(ctx, value, STORY_WIDTH - PAD - 32, y + 80,
      { size: fitSize(ctx, value, 52, 800, 132), weight: 800, color: theme.text, align: 'right' });
    write(ctx, word(item.value, 'listen'), STORY_WIDTH - PAD - 32, y + 120, { size: 24, color: theme.muted, align: 'right' });
  }));
}

function albums(ctx, data, images, theme, t, angle) {
  if (!data.albums.length) return empty(ctx, 'Your top albums', theme, angle);
  heading(ctx, data, 'TOP ALBUMS', 'Records on repeat', theme, t);
  ranking(ctx, data.albums.slice(0, 5).map((a) => ({ ...a, name: a.title, note: a.artist, value: a.count })), theme, t,
    (item, x, y, size) => cover(ctx, images.get(item.cover), x, y, size, size > 200 ? 24 : 12, theme));
}

function artists(ctx, data, images, theme, t, angle) {
  if (!data.artists.length) return empty(ctx, 'Your top artists', theme, angle);
  heading(ctx, data, 'TOP ARTISTS', 'Voices on repeat', theme, t);
  const list = data.artists.slice(0, 5)
    .map((a) => ({ ...a, note: plural(a.albums, 'different album'), value: a.listens }));
  ranking(ctx, list, theme, t,
    (item, x, y, size) => photo(ctx, images.get(item.photo), x, y, size, theme, item.name));
}

// Largest full grid that the year can fill: never an empty or repeated tile.
export function collageLayout(count) {
  if (count >= 9) return { columns: 3, total: 9, size: 360 };
  if (count >= 6) return { columns: 3, total: 6, size: 360 };
  if (count >= 4) return { columns: 2, total: 4, size: 540 };
  return { columns: 1, total: Math.min(count, 1), size: 1080 };
}

function collage(ctx, data, images, theme, t, angle) {
  if (!data.albums.length) return empty(ctx, 'Your cover collage', theme, angle);
  const { columns, total, size } = collageLayout(data.albums.length);
  heading(ctx, data, 'COLLAGE', 'Your year in covers', theme, t);
  const top = 390 + (1240 - (total / columns) * size) / 2;
  data.albums.slice(0, total).forEach((item, i) => {
    const p = step(t, 0.1 + i * 0.05);
    if (p <= 0) return;
    ctx.save();
    ctx.globalAlpha *= p;
    crop(ctx, images.get(item.cover), (i % columns) * size, top + Math.floor(i / columns) * size, size, size, theme);
    ctx.restore();
  });
  enter(ctx, step(t, 0.55), () => write(ctx,
    total === 1 ? 'Your most played album' : `Your ${total} most played, out of ${plural(data.summary.uniqueAlbums, 'different album')}`,
    MID, 1724, { size: 32, color: theme.muted, align: 'center', max: INNER }));
}

export function monthlyEntries(monthly) {
  return Array.from({ length: 12 }, (_, i) =>
    ({ month: i + 1, listens: Number(monthly?.find((m) => Number(m.month) === i + 1)?.listens) || 0 }));
}

function insights(ctx, data, images, theme, t) {
  const entries = monthlyEntries(data.monthly);
  const peak = entries.reduce((best, m) => (m.listens > (best?.listens || 0) ? m : best), null);
  const max = Math.max(1, ...entries.map((m) => m.listens));
  heading(ctx, data, 'IN NUMBERS', 'Month by month', theme, t);
  enter(ctx, step(t, 0.12), () => {
    box(ctx, PAD, 374, INNER, 380, 48, theme.accent);
    write(ctx, 'Most active month', MID, 456, { size: 32, weight: 600, color: theme.bg, align: 'center' });
    const month = peak ? MONTHS[peak.month - 1] : 'None yet';
    write(ctx, month, MID, 612, { size: fitSize(ctx, month, 150, 800, INNER - 112), weight: 800,
      color: theme.bg, align: 'center', tracking: -5 });
    write(ctx, peak ? plural(peak.listens, 'listen') : 'No listens this year', MID, 700,
      { size: 36, weight: 600, color: theme.bg, align: 'center' });
  });
  enter(ctx, step(t, 0.28), () => {
    tile(ctx, PAD, 778, 448, 210, data.summary.discoveries * step(t, 0.28, 0.6), 'first-time albums', theme);
    tile(ctx, PAD + 472, 778, 448, 210, data.summary.repeatListens * step(t, 0.28, 0.6), 'repeat listens', theme);
  });
  enter(ctx, step(t, 0.4), () => {
    box(ctx, PAD, 1012, INNER, 732, 40, theme.surface);
    write(ctx, 'Total listens per month', MID, 1094, { size: 32, weight: 800, color: theme.text, align: 'center' });
  });
  entries.forEach((item, i) => {
    const grow = step(t, 0.45 + i * 0.015, 0.3);
    const x = PAD + 28 + i * 72;
    const isPeak = peak && item.month === peak.month;
    const height = item.listens ? Math.max(14, (480 * item.listens) / max) * grow : 6;
    box(ctx, x + 12, 1652 - height, 48, height, Math.min(12, height / 2), isPeak ? theme.accent : theme.border);
    if (item.listens && grow === 1) {
      const count = fmt(item.listens);
      write(ctx, count, x + 36, 1638 - height, { size: fitSize(ctx, count, 24, 800, 68), weight: isPeak ? 800 : 400,
        color: isPeak ? theme.accent : theme.muted, align: 'center' });
    }
    write(ctx, MONTHS[i].slice(0, 3), x + 36, 1700, { size: 23, color: theme.muted, align: 'center' });
  });
}

// "2026-01-03" is already the owner's calendar day: no time zone conversion here.
export function shortDate(key) {
  const [, month, day] = String(key || '').split('-').map(Number);
  return month && day ? `${MONTHS[month - 1]} ${day}` : '';
}

function side(ctx, item, image, theme, angle, { t, from, label, x, y, textX, align, vinylX }) {
  const SIZE = 460;
  const p = step(t, from, 0.5);
  if (p <= 0) return;
  ctx.save();
  ctx.globalAlpha *= p;
  // The record slides out from behind the sleeve.
  record(ctx, x + SIZE / 2 + (vinylX - x - SIZE / 2) * p, y + SIZE / 2, 210, theme, angle);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 18;
  box(ctx, x, y, SIZE, SIZE, 24, theme.shade);
  ctx.restore();
  cover(ctx, image, x, y, SIZE, 24, theme);
  write(ctx, `${label} · ${shortDate(item.date).toUpperCase()}`, textX, y + SIZE + 62,
    { size: 26, weight: 800, color: theme.accent, tracking: 3, align });
  write(ctx, item.title, textX, y + SIZE + 120,
    { size: fitSize(ctx, item.title, 52, 800, 760), weight: 800, color: theme.text, align, max: 760, tracking: -1 });
  write(ctx, item.artist, textX, y + SIZE + 164, { size: 30, color: theme.muted, align, max: 760 });
  ctx.restore();
}

function bookends(ctx, data, images, theme, t, angle) {
  if (!data.first || !data.last) return empty(ctx, 'Your first and last record', theme, angle);
  heading(ctx, data, 'FIRST AND LAST', 'First spin, last spin', theme, t);
  side(ctx, data.first, images.get(data.first.cover), theme, angle,
    { t, from: 0.1, label: 'SIDE A', x: PAD, y: 390, textX: PAD, align: 'left', vinylX: PAD + 540 });
  side(ctx, data.last, images.get(data.last.cover), theme, angle,
    { t, from: 0.45, label: 'SIDE B', x: STORY_WIDTH - PAD - 460, y: 1130,
      textX: STORY_WIDTH - PAD, align: 'right', vinylX: STORY_WIDTH - PAD - 540 });
  const between = data.summary.totalListens - 2;
  if (between > 0) {
    // A divider between both sides carries what happened in the middle.
    enter(ctx, step(t, 0.35), () => {
      const text = `${plural(between, 'listen')} in between`;
      font(ctx, 32, 800);
      const width = ctx.measureText(text).width + 72;
      box(ctx, PAD, 1074, INNER, 2, 1, theme.border);
      box(ctx, MID - width / 2, 1040, width, 70, 35, theme.accent);
      write(ctx, text, MID, 1086, { size: 32, weight: 800, color: theme.bg, align: 'center' });
    });
  }
}

const CARDS = { intro, insights, artists, collage, albums, album, bookends, summary };

// t: entrance progress, 0 to 1. angle: rotation of the records, in radians.
export function drawYearlyCard(ctx, { card, data, images, theme, logo, t = 1, angle = 0 }) {
  ctx.save();
  frame(ctx, data, theme, logo);
  CARDS[card](ctx, data, images, theme, t, angle);
  ctx.restore();
}
