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

function intro(ctx, data, images, theme, t) {
  const s = data.summary;
  enter(ctx, step(t, 0), () => {
    write(ctx, 'YOUR YEAR IN MUSIC', PAD, 300, { size: 30, weight: 800, color: theme.accent, tracking: 5 });
    write(ctx, String(data.year), PAD - 10, 640, { size: fitSize(ctx, String(data.year), 400, 800, INNER),
      weight: 800, color: theme.text, tracking: -16 });
  });
  [[s.totalListens, word(s.totalListens, 'album listen')], [s.uniqueAlbums, word(s.uniqueAlbums, 'different album')],
    [s.uniqueArtists, word(s.uniqueArtists, 'artist')]].forEach(([value, label], i) => {
    const from = 0.2 + i * 0.16;
    enter(ctx, step(t, from), () => {
      const y = 800 + i * 310;
      box(ctx, PAD, y, INNER, 3, 1, theme.border);
      const total = fmt(value);
      write(ctx, fmt(value * step(t, from, 0.5)), PAD, y + 204,
        { size: fitSize(ctx, total, 190, 800, INNER), weight: 800, color: i ? theme.text : theme.accent, tracking: -7 });
      write(ctx, label, PAD, y + 264, { size: 40, weight: 600, color: theme.muted });
    });
  });
}

// The one image to share: covers, totals and both top fives.
function summary(ctx, data, images, theme, t) {
  const covers = data.albums;
  enter(ctx, step(t, 0), () => {
    const item = (i) => images.get(covers[i]?.cover);
    if (covers.length >= 3) {
      crop(ctx, item(0), PAD, 210, 610, 610, theme);
      crop(ctx, item(1), PAD + 620, 210, 300, 300, theme);
      crop(ctx, item(2), PAD + 620, 520, 300, 300, theme);
    } else {
      crop(ctx, item(0), MID - 305, 210, 610, 610, theme);
    }
  });
  enter(ctx, step(t, 0.2), () => {
    const total = fmt(data.summary.totalListens);
    const size = fitSize(ctx, total, 190, 800, 560);
    write(ctx, total, PAD - 4, 1024, { size, weight: 800, color: theme.accent, tracking: -7 });
    font(ctx, size, 800, -7);
    const x = PAD + ctx.measureText(total).width + 28;
    write(ctx, 'album', x, 958, { size: 40, weight: 800, color: theme.text });
    write(ctx, `${word(data.summary.totalListens, 'listen')} in ${data.year}`, x, 1010,
      { size: 34, color: theme.muted, max: STORY_WIDTH - PAD - x });
  });
  const column = (title, names, x, from) => enter(ctx, step(t, from), () => {
    box(ctx, x, 1090, 440, 3, 1, theme.border);
    write(ctx, title, x, 1152, { size: 24, weight: 800, color: theme.accent, tracking: 4 });
    names.slice(0, 5).forEach((name, i) => {
      write(ctx, String(i + 1), x, 1228 + i * 76, { size: 32, weight: 800, color: theme.muted });
      write(ctx, name, x + 48, 1228 + i * 76, { size: 34, weight: 800, color: theme.text, max: 392 });
    });
  });
  column('TOP ARTISTS', data.artists.map((a) => a.name), PAD, 0.35);
  column('TOP ALBUMS', covers.map((a) => a.title), PAD + 480, 0.45);
  enter(ctx, step(t, 0.6), () => {
    const entries = monthlyEntries(data.monthly);
    const peak = entries.reduce((best, m) => (m.listens > (best?.listens || 0) ? m : best), null);
    box(ctx, PAD, 1612, INNER, 160, 12, theme.surface);
    [[fmt(data.summary.uniqueAlbums), 'albums'], [fmt(data.summary.uniqueArtists), 'artists'],
      [peak ? MONTHS[peak.month - 1].slice(0, 3) : '—', 'top month']].forEach(([value, label], i) => {
      const x = PAD + INNER / 6 + (i * INNER) / 3;
      write(ctx, value, x, 1692, { size: 60, weight: 800, color: theme.text, align: 'center' });
      write(ctx, label, x, 1740, { size: 28, color: theme.muted, align: 'center' });
    });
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
  enter(ctx, step(t, 0), () => {
    const image = images.get(first.photo);
    crop(ctx, image, 0, 200, STORY_WIDTH, 850, theme);
    // Fade into the background so the name reads over any photo.
    const fade = ctx.createLinearGradient(0, 610, 0, 1052);
    fade.addColorStop(0, `${theme.bg}00`);
    fade.addColorStop(0.75, `${theme.bg}e6`);
    fade.addColorStop(1, theme.bg);
    ctx.fillStyle = fade;
    ctx.fillRect(0, 610, STORY_WIDTH, 442);
  }, 0);
  enter(ctx, step(t, 0.2), () => {
    write(ctx, 'YOUR TOP ARTIST', PAD, 870, { size: 28, weight: 800, color: theme.accent, tracking: 5 });
    write(ctx, first.name, PAD, 986, { size: fitSize(ctx, first.name, 116, 800, INNER), weight: 800,
      color: theme.text, max: INNER, tracking: -4 });
    write(ctx, `${plural(first.listens, 'listen')} · ${plural(first.albums, 'album')}`, PAD, 1044,
      { size: 34, weight: 600, color: theme.muted });
  });
  rest.forEach((artist, i) => enter(ctx, step(t, 0.35 + i * 0.1), () => {
    const y = 1096 + i * 170;
    box(ctx, PAD, y, INNER, 2, 1, theme.border);
    write(ctx, String(i + 2), PAD, y + 118, { size: 90, weight: 800, color: theme.accent, tracking: -4 });
    crop(ctx, images.get(artist.photo), PAD + 100, y + 22, 128, 128, theme);
    write(ctx, artist.name, PAD + 260, y + 82, { size: 44, weight: 800, color: theme.text, max: 660 });
    write(ctx, plural(artist.listens, 'listen'), PAD + 260, y + 130, { size: 30, color: theme.muted });
  }));
}

// Largest full grid that the year can fill: never an empty or repeated tile.
export function collageLayout(count) {
  if (count >= 12) return { columns: 3, total: 12, size: 360 };
  if (count >= 9) return { columns: 3, total: 9, size: 360 };
  if (count >= 6) return { columns: 3, total: 6, size: 360 };
  if (count >= 4) return { columns: 2, total: 4, size: 540 };
  return { columns: 1, total: Math.min(count, 1), size: 1080 };
}

function collage(ctx, data, images, theme, t, angle) {
  if (!data.albums.length) return empty(ctx, 'Your cover collage', theme, angle);
  const { columns, total, size } = collageLayout(data.albums.length);
  enter(ctx, step(t, 0), () => {
    write(ctx, 'Your year in covers', PAD, 258, { size: 68, weight: 800, color: theme.text, tracking: -3 });
    write(ctx, `${plural(data.summary.uniqueAlbums, 'different album')} · ${total === 1 ? 'your most played' : `your top ${total}`}`,
      PAD, 306, { size: 30, color: theme.muted, max: INNER });
  });
  const top = 340 + (1440 - (total / columns) * size) / 2;
  data.albums.slice(0, total).forEach((item, i) => {
    const p = step(t, 0.1 + i * 0.045);
    if (p <= 0) return;
    ctx.save();
    ctx.globalAlpha *= p;
    crop(ctx, images.get(item.cover), (i % columns) * size, top + Math.floor(i / columns) * size, size, size, theme);
    ctx.restore();
  });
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
