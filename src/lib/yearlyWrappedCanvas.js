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
  circle(ctx, radius * 0.2, 0, radius * 0.035, theme.bg);
  circle(ctx, 0, 0, radius * 0.05, theme.bg);
  ctx.restore();
}

function lines(ctx, text, x, y, { size, width, max = 2, color, align = 'left', weight = 800 }) {
  font(ctx, size, weight, -1);
  const rows = wrap(ctx, text, width, max);
  rows.forEach((row, i) => write(ctx, row, x, y + i * size * 1.14,
    { size, weight, color, align, tracking: -1 }));
  return y + rows.length * size * 1.14;
}

function frame(ctx, data, theme, logoImage) {
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  const logo = shareLogo(theme.text);
  if (logoImage) ctx.drawImage(logoImage, PAD, 128 - logo.height / 2, logo.width, logo.height);
  else write(ctx, 'Tornamesa', PAD, 142, { size: 40, weight: 800, color: theme.text });
  const pill = `YEARLY TOP ${data.year}`;
  font(ctx, 22, 800, 3);
  const width = ctx.measureText(pill).width + 56;
  box(ctx, STORY_WIDTH - PAD - width, 98, width, 60, 30);
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 2;
  ctx.stroke();
  write(ctx, pill, STORY_WIDTH - PAD - width + 28, 136, { size: 22, weight: 800, color: theme.accent, tracking: 3 });
  write(ctx, `@${data.username}`, PAD, 1840, { size: 28, weight: 600, color: theme.text, max: 600 });
  write(ctx, 'tornamesa.app', STORY_WIDTH - PAD, 1840, { size: 28, color: theme.muted, align: 'right' });
}

function heading(ctx, title, note, theme, t) {
  enter(ctx, step(t, 0), () => {
    write(ctx, title, PAD, 300, { size: fitSize(ctx, title, 76, 800, INNER), weight: 800, color: theme.text, tracking: -3 });
    write(ctx, note, PAD, 354, { size: 32, color: theme.muted, max: INNER });
  });
}

function empty(ctx, title, theme, angle) {
  record(ctx, MID, 800, 270, theme, angle);
  write(ctx, title, MID, 1220, { size: 66, weight: 800, color: theme.text, align: 'center', max: INNER });
  write(ctx, 'No listening activity recorded yet.', MID, 1286, { size: 32, color: theme.muted, align: 'center' });
}

function tile(ctx, x, y, width, value, label, theme) {
  box(ctx, x, y, width, 176, 32, theme.surface);
  const text = fmt(value);
  write(ctx, text, x + 36, y + 100, { size: fitSize(ctx, text, 88, 800, width - 72), weight: 800, color: theme.text, tracking: -3 });
  write(ctx, label, x + 36, y + 146, { size: 28, color: theme.muted });
}

function summary(ctx, data, images, theme, t) {
  const s = data.summary;
  enter(ctx, step(t, 0), () => {
    box(ctx, PAD, 216, INNER, 464, 48, theme.accent);
    write(ctx, 'YOUR YEAR IN ALBUMS', PAD + 56, 300, { size: 26, weight: 800, color: theme.bg, tracking: 4 });
    const total = fmt(s.totalListens);
    write(ctx, fmt(s.totalListens * step(t, 0, 0.8)), PAD + 56, 548,
      { size: fitSize(ctx, total, 260, 800, INNER - 112), weight: 800, color: theme.bg, tracking: -9 });
    write(ctx, word(s.totalListens, 'album listen'), PAD + 56, 626, { size: 40, weight: 600, color: theme.bg });
  });
  enter(ctx, step(t, 0.2), () => {
    tile(ctx, PAD, 704, 448, s.uniqueAlbums * step(t, 0.2, 0.7), 'Different albums', theme);
    tile(ctx, PAD + 472, 704, 448, s.uniqueArtists * step(t, 0.2, 0.7), 'Artists', theme);
  });
  const first = data.albums[0];
  enter(ctx, step(t, 0.35), () => {
    box(ctx, PAD, 904, INNER, 432, 40, theme.surface);
    if (!first) {
      write(ctx, 'No albums logged this year', PAD + 48, 1134, { size: 34, color: theme.muted });
      return;
    }
    cover(ctx, images.get(first.cover), PAD + 36, 940, 360, 20, theme);
    const x = PAD + 432;
    write(ctx, 'TOP ALBUM', x, 1006, { size: 26, weight: 800, color: theme.accent, tracking: 4 });
    const y = lines(ctx, first.title, x, 1078, { size: 54, width: 452, color: theme.text, max: 3 });
    write(ctx, first.artist, x, y + 6, { size: 32, color: theme.muted, max: 452 });
    write(ctx, plural(first.count, 'listen'), x, 1286, { size: 34, weight: 800, color: theme.accent });
  });
  const artist = data.artists[0];
  if (!artist) return;
  enter(ctx, step(t, 0.5), () => {
    box(ctx, PAD, 1360, INNER, 248, 40, theme.surface);
    photo(ctx, images.get(artist.photo), PAD + 36, 1396, 176, theme, artist.name);
    const x = PAD + 248;
    write(ctx, 'TOP ARTIST', x, 1436, { size: 26, weight: 800, color: theme.accent, tracking: 4 });
    write(ctx, artist.name, x, 1516, { size: fitSize(ctx, artist.name, 68, 800, 636), weight: 800, color: theme.text, max: 636 });
    write(ctx, `${plural(artist.listens, 'listen')} · ${plural(artist.albums, 'album')}`, x, 1570,
      { size: 32, color: theme.muted, max: 636 });
  });
}

function album(ctx, data, images, theme, t, angle) {
  const first = data.albums[0];
  if (!first) return empty(ctx, 'Your album of the year', theme, angle);
  enter(ctx, step(t, 0), () => write(ctx, 'ALBUM OF THE YEAR', MID, 262,
    { size: 30, weight: 800, color: theme.accent, tracking: 5, align: 'center' }));
  // The record slides out of the sleeve, then keeps turning.
  record(ctx, MID, 910 - 300 * step(t, 0.25, 0.6), 320, theme, angle);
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

// Shared by the album and artist rankings: a hero block and four rows.
function ranking(ctx, list, theme, t, { picture, hero }) {
  const [first, ...rest] = list;
  enter(ctx, step(t, 0.12), () => hero(first));
  rest.forEach((item, i) => enter(ctx, step(t, 0.3 + i * 0.09), () => {
    const y = 892 + i * 220;
    box(ctx, PAD, y, INNER, 200, 32, theme.surface);
    write(ctx, String(i + 2), PAD + 32, y + 118, { size: 48, weight: 800, color: theme.accent });
    picture(item, PAD + 104, y + 24, 152);
    write(ctx, item.name, PAD + 284, y + 90, { size: 38, weight: 800, color: theme.text, max: 448 });
    write(ctx, item.note, PAD + 284, y + 140, { size: 30, color: theme.muted, max: 448 });
    const value = fmt(item.value);
    write(ctx, value, STORY_WIDTH - PAD - 32, y + 96,
      { size: fitSize(ctx, value, 52, 800, 132), weight: 800, color: theme.text, align: 'right' });
    write(ctx, word(item.value, item.unit), STORY_WIDTH - PAD - 32, y + 138, { size: 24, color: theme.muted, align: 'right' });
  }));
}

function albums(ctx, data, images, theme, t, angle) {
  if (!data.albums.length) return empty(ctx, 'Your top albums', theme, angle);
  heading(ctx, 'Your top albums', 'The records you played most', theme, t);
  const list = data.albums.slice(0, 5).map((a) => ({ ...a, name: a.title, note: a.artist, value: a.count, unit: 'listen' }));
  ranking(ctx, list, theme, t, {
    picture: (item, x, y, size) => cover(ctx, images.get(item.cover), x, y, size, 16, theme),
    hero: (first) => {
      box(ctx, PAD, 396, INNER, 472, 40, theme.surface);
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 3;
      ctx.stroke();
      cover(ctx, images.get(first.cover), PAD + 36, 432, 400, 20, theme);
      const x = PAD + 472;
      write(ctx, '1', x, 540, { size: 110, weight: 800, color: theme.accent });
      const y = lines(ctx, first.title, x, 622, { size: 52, width: 414, color: theme.text });
      write(ctx, first.artist, x, y + 4, { size: 31, color: theme.muted, max: 414 });
      write(ctx, plural(first.count, 'listen'), x, 826, { size: 34, weight: 800, color: theme.accent });
    },
  });
}

function artists(ctx, data, images, theme, t, angle) {
  if (!data.artists.length) return empty(ctx, 'Your top artists', theme, angle);
  const [first, ...rest] = data.artists.slice(0, 5);
  const most = Math.max(1, first.listens);
  enter(ctx, step(t, 0), () => write(ctx, 'YOUR TOP ARTISTS', MID, 262,
    { size: 30, weight: 800, color: theme.accent, tracking: 5, align: 'center' }));

  // Number one stands alone, centered, with a record turning around the photo.
  enter(ctx, step(t, 0.08), () => {
    record(ctx, MID, 560, 250, theme, angle);
    photo(ctx, images.get(first.photo), MID - 180, 380, 360, theme, first.name);
  });
  enter(ctx, step(t, 0.25), () => {
    write(ctx, first.name, MID, 916, { size: fitSize(ctx, first.name, 92, 800, INNER), weight: 800,
      color: theme.text, align: 'center', max: INNER, tracking: -3 });
    write(ctx, `${plural(first.listens, 'listen')} · ${plural(first.albums, 'album')}`, MID, 976,
      { size: 34, weight: 600, color: theme.accent, align: 'center' });
  });

  // Two to five: open rows. The bar compares each one with number one.
  rest.forEach((artist, i) => {
    const from = 0.4 + i * 0.08;
    enter(ctx, step(t, from), () => {
      const y = 1040 + i * 176;
      box(ctx, PAD, y, INNER, 2, 1, theme.border);
      write(ctx, String(i + 2), PAD, y + 108, { size: 44, weight: 800, color: theme.muted });
      photo(ctx, images.get(artist.photo), PAD + 68, y + 28, 120, theme, artist.name);
      const x = PAD + 220;
      write(ctx, artist.name, x, y + 86, { size: 40, weight: 800, color: theme.text, max: 500 });
      box(ctx, x, y + 114, 500, 10, 5, theme.surface);
      const share = Math.max(0.02, artist.listens / most) * step(t, from + 0.1, 0.35);
      if (share > 0) box(ctx, x, y + 114, 500 * share, 10, 5, theme.accent);
      const value = fmt(artist.listens);
      write(ctx, value, STORY_WIDTH - PAD, y + 92,
        { size: fitSize(ctx, value, 56, 800, 160), weight: 800, color: theme.text, align: 'right' });
      write(ctx, word(artist.listens, 'listen'), STORY_WIDTH - PAD, y + 132,
        { size: 24, color: theme.muted, align: 'right' });
    });
  });
}

// Largest full grid that the year can fill: never an empty or repeated tile.
export function collageLayout(count) {
  if (count >= 9) return { columns: 3, total: 9, size: 296 };
  if (count >= 6) return { columns: 3, total: 6, size: 296 };
  if (count >= 4) return { columns: 2, total: 4, size: 450 };
  return { columns: 1, total: Math.min(count, 1), size: 920 };
}

function collage(ctx, data, images, theme, t, angle) {
  if (!data.albums.length) return empty(ctx, 'Your cover collage', theme, angle);
  const { columns, total, size } = collageLayout(data.albums.length);
  heading(ctx, 'Your year in covers',
    total === 1 ? 'Your most played album' : `Your top ${total} albums, by listens`, theme, t);
  const gap = size === 296 ? 16 : 20;
  const rows = total / columns;
  const top = 420 + (1220 - (rows * size + (rows - 1) * gap)) / 2;
  data.albums.slice(0, total).forEach((item, i) => {
    const p = step(t, 0.1 + i * 0.06);
    if (p <= 0) return;
    const x = PAD + (i % columns) * (size + gap);
    const y = top + Math.floor(i / columns) * (size + gap);
    ctx.save();
    ctx.globalAlpha *= p;
    ctx.translate(x + size / 2, y + size / 2);
    ctx.scale(0.85 + 0.15 * p, 0.85 + 0.15 * p);
    cover(ctx, images.get(item.cover), -size / 2, -size / 2, size, 24, theme);
    ctx.restore();
  });
  enter(ctx, step(t, 0.55), () => write(ctx, `${plural(data.summary.uniqueAlbums, 'different album')} this year`,
    PAD, 1720, { size: 34, color: theme.muted }));
}

export function monthlyEntries(monthly) {
  return Array.from({ length: 12 }, (_, i) =>
    ({ month: i + 1, listens: Number(monthly?.find((m) => Number(m.month) === i + 1)?.listens) || 0 }));
}

function insights(ctx, data, images, theme, t) {
  const entries = monthlyEntries(data.monthly);
  const peak = entries.reduce((best, m) => (m.listens > (best?.listens || 0) ? m : best), null);
  const max = Math.max(1, ...entries.map((m) => m.listens));
  heading(ctx, 'Your year in numbers', 'How your listening moved', theme, t);
  enter(ctx, step(t, 0.12), () => {
    box(ctx, PAD, 396, INNER, 372, 48, theme.accent);
    write(ctx, 'Most active month', PAD + 56, 476, { size: 32, weight: 600, color: theme.bg });
    const month = peak ? MONTHS[peak.month - 1] : 'None yet';
    write(ctx, month, PAD + 56, 626, { size: fitSize(ctx, month, 136, 800, INNER - 112), weight: 800, color: theme.bg, tracking: -5 });
    write(ctx, peak ? plural(peak.listens, 'album listen') : 'No listens this year', PAD + 56, 706,
      { size: 36, weight: 600, color: theme.bg });
  });
  enter(ctx, step(t, 0.28), () => {
    tile(ctx, PAD, 792, 448, data.summary.discoveries * step(t, 0.28, 0.6), 'First-time albums', theme);
    tile(ctx, PAD + 472, 792, 448, data.summary.repeatListens * step(t, 0.28, 0.6), 'Repeat listens', theme);
  });
  enter(ctx, step(t, 0.4), () => {
    box(ctx, PAD, 992, INNER, 716, 40, theme.surface);
    write(ctx, 'Album listens by month', PAD + 40, 1074, { size: 32, weight: 800, color: theme.text });
  });
  entries.forEach((item, i) => {
    const grow = step(t, 0.45 + i * 0.015, 0.3);
    const x = PAD + 28 + i * 72;
    const isPeak = peak && item.month === peak.month;
    const height = item.listens ? Math.max(14, (460 * item.listens) / max) * grow : 6;
    box(ctx, x + 12, 1620 - height, 48, height, Math.min(12, height / 2), isPeak ? theme.accent : theme.border);
    if (item.listens && grow === 1) {
      const count = fmt(item.listens);
      write(ctx, count, x + 36, 1606 - height, { size: fitSize(ctx, count, 24, 800, 68), weight: isPeak ? 800 : 400,
        color: isPeak ? theme.accent : theme.muted, align: 'center' });
    }
    write(ctx, MONTHS[i].slice(0, 3), x + 36, 1668, { size: 23, color: theme.muted, align: 'center' });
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
  heading(ctx, 'First spin, last spin', `Where your ${data.year} began and where it landed`, theme, t);
  side(ctx, data.first, images.get(data.first.cover), theme, angle,
    { t, from: 0.1, label: 'SIDE A', x: PAD, y: 420, textX: PAD, align: 'left', vinylX: PAD + 540 });
  side(ctx, data.last, images.get(data.last.cover), theme, angle,
    { t, from: 0.4, label: 'SIDE B', x: STORY_WIDTH - PAD - 460, y: 1100,
      textX: STORY_WIDTH - PAD, align: 'right', vinylX: STORY_WIDTH - PAD - 540 });
  const between = data.summary.totalListens - 2;
  if (between > 0) {
    enter(ctx, step(t, 0.6), () => {
      const value = fmt(between);
      write(ctx, value, PAD, 1326, { size: fitSize(ctx, value, 84, 800, 220), weight: 800, color: theme.text, tracking: -3 });
      write(ctx, word(between, 'listen'), PAD, 1374, { size: 30, color: theme.muted });
      write(ctx, 'in between', PAD, 1414, { size: 30, color: theme.muted });
    });
  }
}

const CARDS = { summary, album, albums, collage, artists, insights, bookends };

// t: entrance progress, 0 to 1. angle: rotation of the records, in radians.
export function drawYearlyCard(ctx, { card, data, images, theme, logo, t = 1, angle = 0 }) {
  ctx.save();
  frame(ctx, data, theme, logo);
  CARDS[card](ctx, data, images, theme, t, angle);
  ctx.restore();
}
