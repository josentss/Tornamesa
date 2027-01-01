// Comparison stories (1080×1920), drawn like the yearly ones: t animates the entrance
// and the shared PNG is the same drawing at t = 1.
import { box, circle, cover, fitSize, loadFonts, loadImage, write } from './monthlyWrappedImage';
import { enter, frame, kicker, record, step, STORY_WIDTH } from './yearlyWrappedCanvas';

const PAD = 80;
const INNER = STORY_WIDTH - PAD * 2;
const MID = STORY_WIDTH / 2;
const PAPER = '#d6d3cd';

export async function loadMatchImages(match) {
  const albums = [match.yourFirst, match.theirFirst, match.forYou, match.forThem, ...match.records];
  const sources = [...albums.map((album) => album?.cover)].filter(Boolean);
  const [entries] = await Promise.all([
    Promise.all([...new Set(sources)].map(async (src) => [src, await loadImage(src)])),
    loadFonts(),
  ]);
  return new Map(entries);
}

function text(ctx, value, x, y, size, color, weight = 800, width = INNER, align = 'center') {
  write(ctx, value, x, y, { size: Math.max(size * 0.6, fitSize(ctx, value, size, weight, width)), weight, color, align, max: width });
}

// One big record cut down the middle, half for each person.
function verdict(ctx, data, images, theme, t, angle) {
  enter(ctx, step(t, 0), () => kicker(ctx, 'THE VERDICT IS IN', MID, 260, theme, 24));
  const y = 860;
  record(ctx, MID, y, 440, theme, angle, theme.accent);
  const p = step(t, 0.15, 0.6);
  [[Math.PI / 2, theme.accent], [-Math.PI / 2, PAPER]].forEach(([from, color]) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(MID, y, 190 * p, from, from + Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  });
  if (p === 1) {
    box(ctx, MID - 4, y - 192, 8, 384, 0, theme.bg);
    text(ctx, `@${data.you}`, MID - 95, y + 12, 34, theme.bg, 800, 160);
    text(ctx, `@${data.them}`, MID + 95, y + 12, 34, theme.bg, 800, 160);
  }
  enter(ctx, step(t, 0.55), () => {
    text(ctx, data.verdict, MID, 1500, 118, theme.accent);
    const n = data.records.length;
    text(ctx, `${n} ${n === 1 ? 'record' : 'records'} in both top 50`, MID, 1580, 40, theme.text);
  });
  enter(ctx, step(t, 0.75), () => text(ctx, 'Which one would you get?', MID, 1720, 34, theme.muted, 600));
}

// A scoreboard: every shared record goes to whoever played it more.
function duel(ctx, data, images, theme, t) {
  const list = data.records.slice(0, 5);
  const wins = [list.filter((a) => a.yours > a.count).length, list.filter((a) => a.count > a.yours).length];
  enter(ctx, step(t, 0), () => {
    kicker(ctx, 'FACE-OFF', MID, 250, theme, 24);
    text(ctx, `@${data.you}`, PAD + 190, 330, 38, theme.accent, 800, 380);
    text(ctx, `@${data.them}`, STORY_WIDTH - PAD - 190, 330, 38, PAPER, 800, 380);
    text(ctx, 'vs', MID, 450, 54, theme.muted);
  });
  list.forEach((album, i) => enter(ctx, step(t, 0.15 + i * 0.13), () => {
    const y = 590 + i * 236;
    const side = Math.sign(album.yours - album.count);
    cover(ctx, images.get(album.cover), MID - 95, y, 190, 14, theme);
    [[album.yours, PAD + 190, theme.accent, side > 0], [album.count, STORY_WIDTH - PAD - 190, PAPER, side < 0]]
      .forEach(([count, x, color, won]) => {
        if (won) box(ctx, x - 150, y + 25, 300, 140, 70, color);
        text(ctx, String(count), x, y + 130, 96, won ? theme.bg : theme.muted, 800, 260);
      });
  }));
  // The score of these rounds, counting up at the end.
  const p = step(t, 0.75, 0.25);
  text(ctx, String(Math.round(wins[0] * p)), PAD + 190, 470, 130, theme.accent, 800, 300);
  text(ctx, String(Math.round(wins[1] * p)), STORY_WIDTH - PAD - 190, 470, 130, PAPER, 800, 300);
}

// The back of a tape: what both kept, written out like a tracklist.
function tape(ctx, data, images, theme, t, angle) {
  enter(ctx, step(t, 0), () => {
    box(ctx, PAD, 230, INNER, 520, 40, theme.surface);
    box(ctx, PAD + 50, 280, INNER - 100, 150, 16, PAPER);
    text(ctx, `${data.you} + ${data.them}`, MID, 355, 54, theme.bg, 800, INNER - 160);
    text(ctx, `the ${data.year} tape`, MID, 405, 30, theme.bg, 600, INNER - 160);
    box(ctx, MID - 330, 480, 660, 210, 105, theme.bg);
  });
  // The two reels turn.
  record(ctx, MID - 210, 585, 88, theme, angle, theme.accent);
  record(ctx, MID + 210, 585, 88, theme, angle, PAPER);
  data.records.slice(0, 9).forEach((album, i) => enter(ctx, step(t, 0.15 + i * 0.07, 0.35), () => {
    const y = 870 + i * 100;
    text(ctx, `${i < 5 ? 'A' : 'B'}${(i % 5) + 1}`, PAD, y, 34, theme.accent, 800, 80, 'left');
    text(ctx, album.title, PAD + 100, y, 38, theme.text, 800, 820, 'left');
    text(ctx, album.artist, PAD + 100, y + 38, 26, theme.muted, 600, 820, 'left');
  }, 24));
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

// An admission ticket for the pair: the one to keep.
function ticket(ctx, data, images, theme, t) {
  enter(ctx, step(t, 0, 0.6), () => {
    const ink = theme.bg;
    box(ctx, PAD, 260, INNER, 1460, 36, PAPER);
    // Notches and the dashed line where the stub tears off.
    circle(ctx, PAD, 1330, 34, theme.bg);
    circle(ctx, STORY_WIDTH - PAD, 1330, 34, theme.bg);
    for (let x = PAD + 60; x < STORY_WIDTH - PAD - 60; x += 44) box(ctx, x, 1327, 24, 6, 3, ink);
    text(ctx, 'ADMIT TWO', MID, 360, 34, ink, 800);
    text(ctx, data.verdict, MID, 490, 96, ink, 800, INNER - 100);
    text(ctx, `@${data.you}  +  @${data.them}`, MID, 570, 42, ink, 600, INNER - 100);
    [data.yourFirst, data.theirFirst].forEach((album, i) => {
      if (!album) return;
      const x = i ? MID + 20 : PAD + 60;
      cover(ctx, images.get(album.cover), x, 650, 380, 12, theme);
      text(ctx, i ? data.them : data.you, x + 190, 1080, 26, ink, 600, 380);
      text(ctx, album.title, x + 190, 1128, 34, ink, 800, 380);
    });
    text(ctx, `${data.records.length} shared ${data.records.length === 1 ? 'record' : 'records'}  ·  ${data.artists.length} shared ${data.artists.length === 1 ? 'artist' : 'artists'}`, MID, 1240, 34, ink, 800, INNER - 100);
    // Bars drawn from both names, like a printed code.
    const seed = `${data.you}${data.them}${data.year}`;
    let x = PAD + 90;
    for (let i = 0; x < STORY_WIDTH - PAD - 100; i++) {
      const width = 4 + (seed.charCodeAt(i % seed.length) % 4) * 4;
      box(ctx, x, 1410, width, 180, 0, ink);
      x += width + 8;
    }
    text(ctx, `ONE YEAR ONLY · ${data.year}`, MID, 1660, 30, ink, 800);
  });
}

// The result of the guessing game.
function score(ctx, data, images, theme, t, angle) {
  enter(ctx, step(t, 0), () => kicker(ctx, 'WHO PLAYED IT MORE?', MID, 280, theme, 28));
  record(ctx, MID, 800, 360, theme, angle, theme.accent);
  text(ctx, `${data.score}/${data.total}`, MID, 1400, 240, theme.accent);
  text(ctx, `@${data.you} knows @${data.them}’s year`, MID, 1500, 44, theme.text);
  text(ctx, 'Think you know mine better?', MID, 1700, 36, theme.muted, 600);
}

const CARDS = { verdict, duel, tape, swap, ticket, score };

export function drawMatchCard(ctx, { card, data, images, theme, logo, t = 1, angle = 0 }) {
  ctx.save();
  frame(ctx, data, theme, logo, `@${data.you} & @${data.them}  ·  tornamesa.app`);
  CARDS[card](ctx, data, images, theme, t, angle);
  ctx.restore();
}
