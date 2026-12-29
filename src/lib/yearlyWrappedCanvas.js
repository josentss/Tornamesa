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
  if (logoImage) ctx.drawImage(logoImage, MID - width / 2, 112 - height / 2, width, height);
  else write(ctx, 'Tornamesa', MID, 140, { size: 46, weight: 800, color: theme.text, align: 'center' });
  write(ctx, `@${data.username}  ·  tornamesa.app`, MID, 1844,
    { size: 28, weight: 600, color: theme.muted, align: 'center', max: INNER });
}

function kicker(ctx, text, x, y, theme, size = 26) {
  write(ctx, text, x, y, { size, weight: 800, color: theme.accent, tracking: 5, align: 'center' });
}

// One small label right under the wordmark, so the content gets the room.
function heading(ctx, data, label, theme, t) {
  enter(ctx, step(t, 0), () => kicker(ctx, `${data.year}  ·  ${label}`, MID, 184, theme, 24), 20);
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

// A welcome without spoilers: no covers and no names yet.
// A welcome without spoilers. The greeting and the cue only exist while it
// plays (live): the exported image stays clean.
function intro(ctx, data, images, theme, t, angle, live) {
  const s = data.summary;
  const middle = (text, y, size, color, weight = 600) =>
    write(ctx, text, MID, y, { size: fitSize(ctx, text, size, weight, INNER), weight, color, align: 'center' });
  enter(ctx, step(t, 0), () => {
    if (live) kicker(ctx, 'WELCOME TO YOUR WRAPPED', MID, 270, theme);
    middle(`Your ${data.year}, on record`, 366, 78, theme.text, 800);
  });
  enter(ctx, step(t, 0.1), () => record(ctx, MID, 800, 340, theme, angle));
  enter(ctx, step(t, 0.3), () => {
    middle('You pressed play', 1270, 40, theme.muted);
    middle(plural(s.totalListens * step(t, 0.3, 0.5), 'time'), 1400, 130, theme.accent, 800);
  });
  enter(ctx, step(t, 0.5), () => {
    if (s.hours > 0) middle(`That is about ${plural(s.hours, 'hour')} of music,`, 1520, 38, theme.text);
    if (s.activeDays > 0) middle(`spread over ${plural(s.activeDays, 'different day')}.`, 1576, 38, theme.text);
  });
  if (live) enter(ctx, step(t, 0.65), () => middle('Let’s drop the needle.', 1710, 34, theme.muted));
}

// The image to share: the two winners face each other with their lists.
function summary(ctx, data, images, theme, t) {
  heading(ctx, data, 'WRAPPED', theme, t);
  const rule = (y) => box(ctx, PAD, y, INNER, 2, 1, theme.border);
  const list = (label, names, x, y) => {
    write(ctx, label, x, y + 36, { size: 24, weight: 800, color: theme.accent, tracking: 5 });
    names.slice(0, 5).forEach((name, i) => {
      const line = y + 112 + i * 66;
      write(ctx, String(i + 1), x, line, { size: 30, weight: 800, color: theme.muted });
      write(ctx, name, x + 44, line, { size: i ? 30 : 36, weight: i ? 600 : 800, color: theme.text, max: 436 });
    });
  };
  const artist = data.artists[0];
  enter(ctx, step(t, 0.1), () => {
    cover(ctx, images.get(data.albums[0]?.cover), PAD, 240, 400, 12, theme);
    list('TOP ALBUMS', data.albums.map((a) => a.title), PAD + 440, 240);
  });
  enter(ctx, step(t, 0.25), () => {
    list('TOP ARTISTS', data.artists.map((a) => a.name), PAD, 690);
    photo(ctx, images.get(artist?.photo), STORY_WIDTH - PAD - 400, 690, 400, theme, artist?.name || '?');
  });
  enter(ctx, step(t, 0.4), () => {
    rule(1150);
    const total = fmt(data.summary.totalListens);
    write(ctx, total, MID, 1370, { size: fitSize(ctx, total, 200, 800, INNER), weight: 800,
      color: theme.accent, align: 'center', tracking: -7 });
    write(ctx, `total album ${word(data.summary.totalListens, 'listen')}`, MID, 1434,
      { size: 34, color: theme.muted, align: 'center' });
    rule(1500);
  });
  enter(ctx, step(t, 0.55), () => {
    const figures = [[data.summary.uniqueAlbums, 'different albums'], [data.summary.uniqueArtists, 'artists'],
      ...(data.summary.hours > 0 ? [[data.summary.hours, 'hours of music']] : [])];
    figures.forEach(([value, label], i) => {
      const x = PAD + (INNER / figures.length) * (i + 0.5);
      write(ctx, fmt(value), x, 1644, { size: 84, weight: 800, color: theme.text, align: 'center', tracking: -2 });
      write(ctx, label, x, 1700, { size: 28, color: theme.muted, align: 'center' });
    });
  });
}

function album(ctx, data, images, theme, t, angle) {
  const first = data.albums[0];
  if (!first) return empty(ctx, 'Your album of the year', theme, angle);
  enter(ctx, step(t, 0), () => kicker(ctx, `${data.year}  ·  ALBUM OF THE YEAR`, MID, 184, theme, 24));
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

const centered = (ctx, text, x, y, size, color, weight, width) =>
  write(ctx, text, x, y, { size: fitSize(ctx, text, size, weight, width), weight, color, align: 'center', max: width });

// Records read as a chart: the winner beside its sleeve, then one line each.
function albums(ctx, data, images, theme, t, angle) {
  if (!data.albums.length) return empty(ctx, 'Your top albums', theme, angle);
  heading(ctx, data, 'TOP ALBUMS', theme, t);
  const [first, ...rest] = data.albums.slice(0, 5);
  enter(ctx, step(t, 0.1), () => {
    cover(ctx, images.get(first.cover), PAD, 260, 500, 12, theme);
    const x = PAD + 540;
    write(ctx, '1', x, 390, { size: 170, weight: 800, color: theme.accent, tracking: -8 });
    const y = lines(ctx, first.title, x, 480, { size: 52, width: 380, max: 3, color: theme.text });
    write(ctx, first.artist, x, y, { size: 30, color: theme.muted, max: 380 });
    write(ctx, plural(first.count, 'listen'), x, 750, { size: 34, weight: 800, color: theme.accent });
  });
  rest.forEach((item, i) => enter(ctx, step(t, 0.3 + i * 0.1), () => {
    const y = 800 + i * 244;
    box(ctx, PAD, y, INNER, 2, 1, theme.border);
    write(ctx, String(i + 2), PAD, y + 154, { size: 88, weight: 800, color: theme.muted, tracking: -4 });
    cover(ctx, images.get(item.cover), PAD + 100, y + 24, 196, 8, theme);
    write(ctx, item.title, PAD + 332, y + 96, { size: 42, weight: 800, color: theme.text, max: 588 });
    write(ctx, item.artist, PAD + 332, y + 144, { size: 30, color: theme.muted, max: 588 });
    write(ctx, plural(item.count, 'listen'), PAD + 332, y + 196, { size: 30, weight: 800, color: theme.accent });
  }));
}

// Artists are a leaderboard: the winner centered, then a measured race.
function artists(ctx, data, images, theme, t, angle) {
  if (!data.artists.length) return empty(ctx, 'Your top artists', theme, angle);
  heading(ctx, data, 'TOP ARTISTS', theme, t);
  const [first, ...rest] = data.artists.slice(0, 5);
  const detail = (a) => `${plural(a.listens, 'listen')} · ${plural(a.albums, 'different album')}`;
  enter(ctx, step(t, 0.1), () => {
    photo(ctx, images.get(first.photo), MID - 220, 240, 440, theme, first.name);
    circle(ctx, MID - 160, 300, 52, theme.accent);
    write(ctx, '1', MID - 160, 319, { size: 54, weight: 800, color: theme.bg, align: 'center' });
    write(ctx, first.name, MID, 772, { size: fitSize(ctx, first.name, 72, 800, INNER), weight: 800,
      color: theme.text, align: 'center', max: INNER, tracking: -2 });
    write(ctx, detail(first), MID, 826, { size: 32, weight: 600, color: theme.accent, align: 'center' });
  });
  rest.forEach((artist, i) => enter(ctx, step(t, 0.3 + i * 0.1), () => {
    const y = 870 + i * 226;
    box(ctx, PAD, y, INNER, 2, 1, theme.border);
    write(ctx, String(i + 2), PAD, y + 140, { size: 72, weight: 800, color: theme.muted });
    photo(ctx, images.get(artist.photo), PAD + 88, y + 28, 170, theme, artist.name);
    const x = PAD + 292;
    write(ctx, artist.name, x, y + 92, { size: 44, weight: 800, color: theme.text, max: 628 });
    write(ctx, detail(artist), x, y + 138, { size: 28, color: theme.muted, max: 628 });
    box(ctx, x, y + 164, 628, 8, 4, theme.surface);
    const share = (628 * artist.listens) / Math.max(1, first.listens) * step(t, 0.45 + i * 0.1, 0.35);
    if (share > 1) box(ctx, x, y + 164, share, 8, 4, theme.accent);
  }));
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
  heading(ctx, data, 'YOUR YEAR IN COVERS', theme, t);
  ctx.translate(0, -56);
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
  heading(ctx, data, 'MONTH BY MONTH', theme, t);
  ctx.translate(0, -48);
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
  heading(ctx, data, 'FIRST SPIN, LAST SPIN', theme, t);
  ctx.translate(0, -56);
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
export function drawYearlyCard(ctx, { card, data, images, theme, logo, t = 1, angle = 0, live = false }) {
  ctx.save();
  frame(ctx, data, theme, logo);
  CARDS[card](ctx, data, images, theme, t, angle, live);
  ctx.restore();
}
