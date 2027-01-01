// Comparison stories (1080×1920), drawn like the yearly ones: t animates the entrance
// and the shared PNG is the same drawing at t = 1.
import { box, circle, cover, fitSize, loadFonts, loadImage, photo, write } from './monthlyWrappedImage';
import { enter, frame, kicker, record, step, STORY_WIDTH } from './yearlyWrappedCanvas';

const PAD = 80;
const INNER = STORY_WIDTH - PAD * 2;
const MID = STORY_WIDTH / 2;
const PAPER = '#d6d3cd';

export async function loadMatchImages(match) {
  const albums = [match.yourFirst, match.theirFirst, match.forYou, match.forThem, ...match.records, ...match.theirOnly];
  const sources = [...albums.map((album) => album?.cover), match.yourAvatar, match.theirAvatar].filter(Boolean);
  const [entries] = await Promise.all([
    Promise.all([...new Set(sources)].map(async (src) => [src, await loadImage(src)])),
    loadFonts(),
  ]);
  return new Map(entries);
}

function text(ctx, value, x, y, size, color, weight = 800, width = INNER, align = 'center') {
  write(ctx, value, x, y, { size: Math.max(size * 0.6, fitSize(ctx, value, size, weight, width)), weight, color, align, max: width });
}

// A profile picture inside a thin ring in its owner's color, initial as a fallback.
function face(ctx, images, data, who, x, y, size, theme) {
  const you = who === 'you';
  circle(ctx, x, y, size / 2 + 8, you ? theme.accent : PAPER);
  circle(ctx, x, y, size / 2 + 3, theme.bg);
  photo(ctx, images.get(you ? data.yourAvatar : data.theirAvatar), x - size / 2, y - size / 2, size, theme, you ? data.you : data.them);
}

// The two of you, fine grooves behind, and one calm line of verdict.
function verdict(ctx, data, images, theme, t, angle) {
  enter(ctx, step(t, 0), () => kicker(ctx, `${data.year} · THE VERDICT`, MID, 260, theme, 22));
  const y = 600;
  enter(ctx, step(t, 0.05, 0.6), () => {
    for (const radius of [250, 290, 330]) circle(ctx, MID, y, radius, 'transparent', theme.border);
    // One small mark travels the outer groove, like a needle.
    circle(ctx, MID + 330 * Math.cos(angle), y + 330 * Math.sin(angle), 7, theme.accent);
  }, 20);
  const near = step(t, 0.15, 0.6);
  face(ctx, images, data, 'them', MID + 110 + 140 * (1 - near), y, 250, theme);
  face(ctx, images, data, 'you', MID - 110 - 140 * (1 - near), y, 250, theme);
  enter(ctx, step(t, 0.4), () => {
    text(ctx, data.verdict, MID, 1090, 76, theme.text);
    text(ctx, `@${data.you} and @${data.them}`, MID, 1150, 32, theme.muted, 600);
    box(ctx, MID - 60, 1200, 120, 2, 1, theme.border);
  });
  const n = data.records.length;
  enter(ctx, step(t, 0.55), () => text(ctx, `${n} ${n === 1 ? 'record' : 'records'} in both top 50`, MID, 1290, 36, theme.accent, 600));
  const shown = data.records.slice(0, 5);
  const left = MID - (shown.length * 160 + (shown.length - 1) * 16) / 2;
  shown.forEach((album, i) => enter(ctx, step(t, 0.65 + i * 0.05), () =>
    cover(ctx, images.get(album.cover), left + i * 176, 1350, 160, 8, theme), 20));
}

// A quiet table: record in the middle, each count on its owner's side.
function duel(ctx, data, images, theme, t) {
  const list = data.records.slice(0, 5);
  enter(ctx, step(t, 0), () => {
    kicker(ctx, 'FACE-OFF', MID, 250, theme, 22);
    [['you', PAD + 150], ['them', STORY_WIDTH - PAD - 150]].forEach(([who, x]) => {
      face(ctx, images, data, who, x, 390, 120, theme);
      text(ctx, `@${data[who]}`, x, 510, 30, theme.text, 600, 300);
    });
    const wins = [list.filter((a) => a.yours > a.count).length, list.filter((a) => a.count > a.yours).length];
    text(ctx, `${wins[0]}  –  ${wins[1]}`, MID, 420, 64, theme.text);
    box(ctx, PAD, 570, INNER, 2, 1, theme.border);
  });
  list.forEach((album, i) => enter(ctx, step(t, 0.15 + i * 0.11), () => {
    const y = 604 + i * 232;
    cover(ctx, images.get(album.cover), MID - 70, y, 140, 8, theme);
    text(ctx, album.title, MID, y + 180, 28, theme.muted, 600, 620);
    [[album.yours, PAD + 150, theme.accent, album.yours > album.count],
      [album.count, STORY_WIDTH - PAD - 150, PAPER, album.count > album.yours]].forEach(([count, x, color, won]) => {
      text(ctx, String(count), x, y + 90, 60, won ? theme.text : theme.muted, won ? 800 : 400, 200);
      if (won) box(ctx, x - 30, y + 112, 60, 6, 3, color);
    });
    box(ctx, PAD, y + 208, INNER, 1, 0, theme.border);
  }, 30));
}

// The back of a tape: what both kept, written out like a tracklist.
function tape(ctx, data, images, theme, t, angle) {
  enter(ctx, step(t, 0), () => {
    box(ctx, PAD, 230, INNER, 520, 40, theme.surface);
    box(ctx, PAD + 50, 280, INNER - 100, 150, 16, PAPER);
    text(ctx, `${data.you} + ${data.them}`, MID, 355, 54, theme.bg, 800, INNER - 160);
    text(ctx, `the ${data.year} tape`, MID, 405, 30, theme.bg, 600, INNER - 160);
    box(ctx, MID - 330, 480, 660, 210, 105, theme.bg);
    face(ctx, images, data, 'you', PAD + 50, 250, 110, theme);
    face(ctx, images, data, 'them', STORY_WIDTH - PAD - 50, 250, 110, theme);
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
      face(ctx, images, data, color === PAPER ? 'them' : 'you', PAD + 70, y + 290, 110, theme);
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
    text(ctx, 'ADMIT TWO', MID, 330, 28, ink, 800);
    face(ctx, images, data, 'them', MID + 55, 420, 110, theme);
    face(ctx, images, data, 'you', MID - 55, 420, 110, theme);
    text(ctx, data.verdict, MID, 560, 68, ink, 800, INNER - 100);
    text(ctx, `@${data.you}  +  @${data.them}`, MID, 612, 32, ink, 600, INNER - 100);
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

// The result of a game: who answered about whom, and how each record went.
function result(ctx, data, images, theme, t, id, heading, line) {
  const outcome = data.results?.[id];
  enter(ctx, step(t, 0), () => kicker(ctx, heading, MID, 250, theme, 22));
  if (!outcome) return;
  enter(ctx, step(t, 0.05), () => {
    face(ctx, images, data, 'them', MID + 85, 470, 200, theme);
    face(ctx, images, data, 'you', MID - 85, 470, 200, theme);
  });
  enter(ctx, step(t, 0.25), () => {
    text(ctx, `${Math.round(outcome.score * step(t, 0.3, 0.5))} / ${outcome.hits.length}`, MID, 790, 150, theme.accent);
    text(ctx, line, MID, 870, 38, theme.text, 600);
  });
  outcome.albums.forEach((album, i) => enter(ctx, step(t, 0.4 + i * 0.08), () => {
    const y = 940 + i * 150;
    cover(ctx, images.get(album.cover), PAD, y, 124, 8, theme);
    text(ctx, album.title, PAD + 152, y + 55, 34, theme.text, 800, 600, 'left');
    text(ctx, album.artist, PAD + 152, y + 96, 26, theme.muted, 600, 600, 'left');
    const hit = outcome.hits[i];
    circle(ctx, STORY_WIDTH - PAD - 34, y + 62, 28, hit ? theme.accent : theme.surface);
    text(ctx, hit ? '✓' : '×', STORY_WIDTH - PAD - 34, y + 75, 36, hit ? theme.bg : theme.muted, 800, 50);
  }, 24));
  enter(ctx, step(t, 0.75), () => text(ctx, 'Think you can beat it?', MID, 1760, 32, theme.muted, 600));
}

const guess = (ctx, data, images, theme, t) =>
  result(ctx, data, images, theme, t, 'guess', 'WHO PLAYED IT MORE?', `@${data.you} called it against @${data.them}`);
const counts = (ctx, data, images, theme, t) =>
  result(ctx, data, images, theme, t, 'counts', 'HOW MANY TIMES?', `@${data.you} guessed @${data.them}’s plays`);

const CARDS = { verdict, guess, duel, tape, counts, swap, ticket };

export function drawMatchCard(ctx, { card, data, images, theme, logo, t = 1, angle = 0 }) {
  ctx.save();
  frame(ctx, data, theme, logo, `@${data.you} & @${data.them}  ·  tornamesa.app`);
  CARDS[card](ctx, data, images, theme, t, angle);
  ctx.restore();
}
