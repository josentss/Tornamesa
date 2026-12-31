// Comparison stories (1080×1920), drawn like the yearly ones: t animates the entrance
// and the shared PNG is the same drawing at t = 1.
import { box, circle, cover, fitSize, loadFonts, loadImage, photo, write } from './monthlyWrappedImage';
import { enter, frame, kicker, record, step, STORY_WIDTH } from './yearlyWrappedCanvas';

const PAD = 80;
const INNER = STORY_WIDTH - PAD * 2;
const MID = STORY_WIDTH / 2;
const PAPER = '#d6d3cd';
const fmt = (value) => new Intl.NumberFormat('en').format(Math.round(Number(value) || 0));
const listens = (count) => `${fmt(count)} ${Math.round(count) === 1 ? 'listen' : 'listens'}`;

export async function loadMatchImages(match, photos = {}) {
  const albums = [match.yourFirst, match.theirFirst, match.forYou, match.forThem, ...match.records.slice(0, 9)];
  const sources = [...albums.map((album) => album?.cover), ...Object.values(photos)].filter(Boolean);
  const [entries] = await Promise.all([
    Promise.all([...new Set(sources)].map(async (src) => [src, await loadImage(src)])),
    loadFonts(),
  ]);
  return new Map(entries);
}

function text(ctx, value, x, y, size, color, weight = 800, width = INNER, align = 'center') {
  write(ctx, value, x, y, { size: Math.max(size * 0.6, fitSize(ctx, value, size, weight, width)), weight, color, align, max: width });
}

// A record with its owner's name under it.
function owner(ctx, name, x, y, radius, theme, angle, label) {
  record(ctx, x, y, radius, theme, angle, label);
  text(ctx, `@${name}`, x, y + radius + 70, 44, theme.text, 800, 440);
}

function intro(ctx, data, images, theme, t, angle) {
  enter(ctx, step(t, 0), () => {
    kicker(ctx, 'YOUR LINER NOTES, TOGETHER', MID, 270, theme);
    text(ctx, `${data.year}, side by side`, MID, 390, 84, theme.text);
  });
  const near = step(t, 0.1, 0.7);
  owner(ctx, data.you, -200 + 500 * near, 860, 260, theme, angle, theme.accent);
  owner(ctx, data.them, STORY_WIDTH + 200 - 500 * near, 1340, 260, theme, -angle, PAPER);
  enter(ctx, step(t, 0.65), () => text(ctx, 'Two turntables, one year.', MID, 1750, 36, theme.muted, 600));
}

function numbers(ctx, data, images, theme, t) {
  enter(ctx, step(t, 0), () => kicker(ctx, 'TWO YEARS IN NUMBERS', MID, 250, theme, 24));
  text(ctx, `@${data.you}`, PAD, 370, 40, theme.accent, 800, 420, 'left');
  text(ctx, `@${data.them}`, STORY_WIDTH - PAD, 370, 40, PAPER, 800, 420, 'right');
  [['totalListens', 'listens'], ['uniqueAlbums', 'different albums'], ['uniqueArtists', 'artists'], ['discoveries', 'first-time albums']]
    .forEach(([key, label], i) => {
      const a = Number(data.yourSummary[key]) || 0;
      const b = Number(data.theirSummary[key]) || 0;
      const top = Math.max(a, b, 1);
      const y = 450 + i * 320;
      const grow = step(t, 0.12 + i * 0.12, 0.55);
      enter(ctx, step(t, 0.1 + i * 0.12), () => {
        text(ctx, label, MID, y + 30, 32, theme.muted, 600);
        text(ctx, fmt(a * grow), PAD, y + 140, 96, theme.text, 800, 420, 'left');
        text(ctx, fmt(b * grow), STORY_WIDTH - PAD, y + 140, 96, theme.text, 800, 420, 'right');
        const half = INNER / 2 - 8;
        box(ctx, PAD, y + 180, half, 20, 10, theme.surface);
        box(ctx, MID + 8, y + 180, half, 20, 10, theme.surface);
        if (a * grow) box(ctx, MID - 8 - Math.max(20, half * (a / top) * grow), y + 180, Math.max(20, half * (a / top) * grow), 20, 10, theme.accent);
        if (b * grow) box(ctx, MID + 8, y + 180, Math.max(20, half * (b / top) * grow), 20, 10, PAPER);
      }, 30);
    });
}

function common(ctx, data, images, theme, t, angle) {
  enter(ctx, step(t, 0), () => kicker(ctx, 'IN COMMON', MID, 250, theme, 24));
  const count = data.records.length;
  enter(ctx, step(t, 0.05), () => {
    text(ctx, fmt(count * step(t, 0.1, 0.6)), MID, 570, 300, theme.accent);
    text(ctx, `${count === 1 ? 'record' : 'records'} in both top 50`, MID, 660, 46, theme.text);
  });
  if (!count) {
    record(ctx, MID, 1200, 300, theme, angle);
    text(ctx, 'Two completely different years.', MID, 1620, 40, theme.muted, 600);
    return;
  }
  // Only complete grids, never an empty tile.
  const columns = count >= 6 ? 3 : count >= 4 ? 2 : 1;
  const shown = count >= 9 ? 9 : count >= 6 ? 6 : count >= 4 ? 4 : 1;
  const size = columns === 3 ? 290 : columns === 2 ? 400 : 700;
  const left = MID - (columns * size + (columns - 1) * 18) / 2;
  data.records.slice(0, shown).forEach((album, i) => enter(ctx, step(t, 0.3 + i * 0.05), () =>
    cover(ctx, images.get(album.cover), left + (i % columns) * (size + 18),
      760 + Math.floor(i / columns) * (size + 18), size, 8, theme)));
}

function sides(ctx, data, images, theme, t, angle) {
  enter(ctx, step(t, 0), () => kicker(ctx, 'THE NUMBER ONES', MID, 210, theme, 24));
  [[data.yourFirst, `SIDE A · @${data.you}`, PAD, 300, PAD + 520, 'left', PAD, theme.accent, 0.1],
    [data.theirFirst, `SIDE B · @${data.them}`, STORY_WIDTH - PAD - 500, 1070, STORY_WIDTH - PAD - 540, 'right', STORY_WIDTH - PAD, PAPER, 0.45]]
    .forEach(([album, label, x, y, vinylX, align, textX, color, from]) => {
      const p = step(t, from, 0.5);
      if (p <= 0) return;
      ctx.save();
      ctx.globalAlpha *= p;
      record(ctx, x + 250 + (vinylX - x - 250) * p, y + 250, 240, theme, angle, color);
      cover(ctx, images.get(album.cover), x, y, 500, 20, theme);
      text(ctx, label, textX, y + 560, 28, color, 800, 700, align);
      text(ctx, album.title, textX, y + 622, 52, theme.text, 800, 800, align);
      text(ctx, `${album.artist} · ${listens(album.count)}`, textX, y + 668, 30, theme.muted, 600, 800, align);
      ctx.restore();
    });
}

function repeat(ctx, data, images, theme, t) {
  enter(ctx, step(t, 0), () => {
    kicker(ctx, 'ON REPEAT FOR BOTH', MID, 250, theme, 24);
    text(ctx, 'The ones you both kept', MID, 350, 62, theme.text);
    // Names in their bar colors, so no legend is needed.
    text(ctx, `@${data.you}`, MID - 24, 408, 30, theme.accent, 800, 400, 'right');
    text(ctx, `@${data.them}`, MID + 24, 408, 30, PAPER, 800, 400, 'left');
  });
  const list = data.records.slice(0, 5);
  const top = Math.max(...list.flatMap((album) => [album.yours, album.count]), 1);
  list.forEach((album, i) => enter(ctx, step(t, 0.15 + i * 0.12), () => {
    const y = 450 + i * 262;
    cover(ctx, images.get(album.cover), PAD, y, 224, 12, theme);
    text(ctx, album.title, 334, y + 46, 40, theme.text, 800, 666, 'left');
    text(ctx, album.artist, 334, y + 88, 28, theme.muted, 600, 666, 'left');
    [[album.yours, theme.accent, 126], [album.count, PAPER, 182]].forEach(([count, color, offset]) => {
      const width = Math.max(20, 520 * (count / top) * step(t, 0.3 + i * 0.1, 0.5));
      box(ctx, 334, y + offset, width, 24, 12, color);
      text(ctx, fmt(count), 334 + width + 18, y + offset + 23, 32, color, 800, 110, 'left');
    });
  }));
}

function artists(ctx, data, images, theme, t) {
  enter(ctx, step(t, 0), () => {
    kicker(ctx, 'SHARED ARTISTS', MID, 250, theme, 24);
    text(ctx, 'Same voices, both years', MID, 350, 62, theme.text);
  });
  const list = data.artists.slice(0, 5);
  const spots = [[MID, 450, 500], [310, 1060, 300], [770, 1060, 300], [310, 1440, 300], [770, 1440, 300]];
  list.forEach((name, i) => enter(ctx, step(t, 0.15 + i * 0.12), () => {
    // A single artist, or the odd one out, sits on the axis.
    const lonely = i > 0 && i === list.length - 1 && i % 2 === 1;
    const [spotX, top, size] = spots[i];
    const y = list.length === 1 ? 680 : top;
    const x = lonely ? MID : spotX;
    photo(ctx, images.get(data.photos?.[name]), x - size / 2, y, size, theme, name);
    text(ctx, name, x, y + size + (i ? 54 : 66), i ? 34 : 56, theme.text, 800, i ? 420 : INNER);
  }));
}

function swap(ctx, data, images, theme, t, angle) {
  enter(ctx, step(t, 0), () => {
    kicker(ctx, 'SWAP A RECORD', MID, 250, theme, 24);
    text(ctx, 'Play each other’s next', MID, 350, 62, theme.text);
  });
  [[data.forYou, `@${data.them} → @${data.you}`, 420, theme.accent, 0.1],
    [data.forThem, `@${data.you} → @${data.them}`, 1080, PAPER, 0.4]].forEach(([album, label, y, color, from]) =>
    enter(ctx, step(t, from), () => {
      text(ctx, label, MID, y + 20, 36, color);
      record(ctx, MID + 90 * step(t, from + 0.15, 0.5), y + 290, 230, theme, angle, color);
      cover(ctx, images.get(album.cover), MID - 340, y + 60, 460, 16, theme);
      text(ctx, album.title, MID, y + 580, 46, theme.text);
      text(ctx, album.artist, MID, y + 626, 30, theme.muted, 600);
    }));
}

function poster(ctx, data, images, theme, t, angle) {
  enter(ctx, step(t, 0), () => {
    kicker(ctx, `${data.year} · THE MATCH`, MID, 250, theme, 24);
    text(ctx, `@${data.you}  ×  @${data.them}`, MID, 360, 64, theme.text);
  });
  [[data.yourFirst, PAD, theme.accent], [data.theirFirst, STORY_WIDTH - PAD - 440, PAPER]].forEach(([album, x, color], i) =>
    enter(ctx, step(t, 0.15 + i * 0.15), () => {
      record(ctx, x + 220, 660, 232, theme, i ? -angle : angle, color);
      cover(ctx, images.get(album.cover), x + 60, 500, 320, 12, theme);
      circle(ctx, x + 220, 950, 10, color);
      text(ctx, album.title, x + 220, 1020, 36, theme.text, 800, 440);
      text(ctx, album.artist, x + 220, 1064, 28, theme.muted, 600, 440);
    }));
  enter(ctx, step(t, 0.45), () => {
    box(ctx, PAD, 1140, INNER, 2, 1, theme.border);
    text(ctx, String(data.records.length), MID, 1400, 230, theme.accent);
    text(ctx, `${data.records.length === 1 ? 'record' : 'records'} in both top 50`, MID, 1474, 40, theme.text);
  });
  if (data.artists.length) {
    enter(ctx, step(t, 0.6), () => {
      text(ctx, 'ARTISTS YOU SHARE', MID, 1600, 26, theme.muted, 800);
      text(ctx, data.artists.slice(0, 4).join(' · '), MID, 1668, 44, theme.text);
    });
  }
}

const CARDS = { intro, numbers, common, sides, repeat, artists, swap, poster };

export function drawMatchCard(ctx, { card, data, images, theme, logo, t = 1, angle = 0 }) {
  ctx.save();
  frame(ctx, data, theme, logo, `@${data.you} & @${data.them}  ·  tornamesa.app`);
  CARDS[card](ctx, data, images, theme, t, angle);
  ctx.restore();
}
