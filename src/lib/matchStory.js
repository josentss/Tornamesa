// Comparison stories (1080×1920), drawn like the yearly ones: t animates the entrance
// and the shared PNG is the same drawing at t = 1.
import { box, circle, cover, fitSize, loadFonts, loadImage, photo, write } from './monthlyWrappedImage';
import { dissolve, enter, fade, frame, kicker, record, step, STORY_WIDTH } from './yearlyWrappedCanvas';
import { gameTitle } from './yearMatch';

const PAD = 80;
const INNER = STORY_WIDTH - PAD * 2;
const MID = STORY_WIDTH / 2;
const PAPER = '#d6d3cd';

export async function loadMatchImages(match) {
  const albums = [match.yourFirst, match.theirFirst, match.forYou, match.forThem, ...match.records, ...match.theirOnly,
    ...match.yourTop, ...match.theirTop];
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
  const out = step(t, 0.35, 0.6);
  record(ctx, MID - 250 * out, y, 170, theme, angle, theme.accent);
  record(ctx, MID + 250 * out, y, 170, theme, -angle, PAPER);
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
    cover(ctx, images.get(album.cover), left + i * 176, 1360 + 14 * Math.sin(angle * 2 + i * 1.3), 160, 8, theme), 60));
}

// The cover stays upright and readable; only the record behind it turns.
// Cover and peeking record together are 1.28 × size, centered on x.
function sleeve(ctx, image, x, y, size, theme, angle) {
  const left = x - size * 0.64;
  record(ctx, left + size * 0.82, y, size * 0.46, theme, angle, theme.accent);
  cover(ctx, image, left, y - size / 2, size, 10, theme);
}

// The winner's face lands on the record it took.
function crown(ctx, images, data, album, x, y, size, theme, t, from) {
  const side = Math.sign(album.yours - album.count);
  const p = step(t, from, 0.25);
  if (!side || p <= 0) return;
  face(ctx, images, data, side > 0 ? 'you' : 'them', x, y - 40 * (1 - p), size * (1.5 - 0.5 * p), theme);
}

function versus(ctx, album, x, y, size, theme) {
  text(ctx, String(album.yours), x - size, y, size, album.yours >= album.count ? theme.accent : theme.muted, 800, size * 1.6, 'right');
  text(ctx, '·', x, y, size, theme.muted, 800, 40);
  text(ctx, String(album.count), x + size, y, size, album.count >= album.yours ? PAPER : theme.muted, 800, size * 1.6, 'left');
}

// One headline record and the rest around it; each one leans to whoever played it more.
function duel(ctx, data, images, theme, t, angle) {
  const [hero, ...rest] = data.records.slice(0, 5);
  const list = [hero, ...rest];
  const wins = [list.filter((a) => a.yours > a.count).length, list.filter((a) => a.count > a.yours).length];
  enter(ctx, step(t, 0), () => {
    kicker(ctx, 'FACE-OFF', MID, 230, theme, 22);
    face(ctx, images, data, 'you', PAD + 80, 330, 130, theme);
    face(ctx, images, data, 'them', STORY_WIDTH - PAD - 80, 330, 130, theme);
    text(ctx, `@${data.you}`, PAD + 80, 450, 28, theme.muted, 600, 250);
    text(ctx, `@${data.them}`, STORY_WIDTH - PAD - 80, 450, 28, theme.muted, 600, 250);
    const p = step(t, 0.55, 0.45);
    text(ctx, `${Math.round(wins[0] * p)} – ${Math.round(wins[1] * p)}`, MID, 370, 120, theme.text);
  });
  enter(ctx, step(t, 0.08), () => {
    sleeve(ctx, images.get(hero.cover), MID, 720, 400, theme, angle);
    crown(ctx, images, data, hero, MID - 256, 520, 130, theme, t, 0.4);
    text(ctx, hero.title, MID, 1020, 44, theme.text);
    versus(ctx, hero, MID, 1100, 66, theme);
  });
  rest.forEach((album, i) => {
    const columns = rest.length === 1 ? [MID] : [310, 770];
    // The odd one out sits on the axis.
    const x = rest.length % 2 && i === rest.length - 1 ? MID : columns[i % columns.length];
    const y = 1275 + Math.floor(i / 2) * 290;
    const from = 0.2 + i * 0.1;
    const p = step(t, from, 0.4);
    if (p <= 0) return;
    const lean = Math.sign(album.count - album.yours) || 1;
    ctx.save();
    ctx.globalAlpha *= p;
    ctx.translate(lean * 220 * (1 - p), 0);
    sleeve(ctx, images.get(album.cover), x, y, 190, theme, (i % 2 ? -1 : 1) * angle);
    crown(ctx, images, data, album, x - 122, y - 95, 70, theme, t, from + 0.3);
    versus(ctx, album, x, y + 158, 42, theme);
    ctx.restore();
  });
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
  [[data.forYou, `@${data.them} sends`, 420, theme.accent, 0.1],
    [data.forThem, `@${data.you} sends`, 1080, PAPER, 0.4]].forEach(([album, label, y, color, from]) =>
    enter(ctx, step(t, from), () => {
      const arrive = (color === PAPER ? -1 : 1) * 500 * (1 - step(t, from, 0.45));
      text(ctx, label, MID, y + 20, 36, color);
      face(ctx, images, data, color === PAPER ? 'them' : 'you', PAD + 70, y + 290, 110, theme);
      record(ctx, MID + 90 * step(t, from + 0.15, 0.5), y + 290, 230, theme, angle, color);
      cover(ctx, images.get(album.cover), MID - 340 + arrive, y + 60, 460, 16, theme);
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
      face(ctx, images, data, i ? 'them' : 'you', x + 24, 662, 72, theme);
      text(ctx, album.title, x + 190, 1100, 34, ink, 800, 380);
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

// The result of a game: a ring that fills with the score and a record per question.
function result(ctx, data, images, theme, t, angle, id, heading, caption) {
  const outcome = data.results?.[id];
  enter(ctx, step(t, 0), () => kicker(ctx, heading, MID, 240, theme, 22));
  if (!outcome) return;
  const total = outcome.hits.length;
  const y = 560;
  const sweep = step(t, 0.15, 0.6);
  circle(ctx, MID, y, 250, 'transparent', theme.border);
  ctx.save();
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (outcome.score && sweep) ctx.arc(MID, y, 250, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (outcome.score / total) * sweep);
  ctx.stroke();
  ctx.restore();
  enter(ctx, step(t, 0.05), () => {
    face(ctx, images, data, 'them', MID + 75, y - 60, 170, theme);
    face(ctx, images, data, 'you', MID - 75, y - 60, 170, theme);
    text(ctx, `${Math.round(outcome.score * sweep)}/${total}`, MID, y + 150, 104, theme.text);
  });
  enter(ctx, step(t, 0.5), () => {
    text(ctx, gameTitle(outcome.score, total), MID, 940, 84, theme.accent);
    text(ctx, `@${data.you} on @${data.them}’s year`, MID, 1000, 34, theme.muted, 600);
  });
  outcome.albums.forEach((album, i) => {
    // Rows of three, each row centered.
    const row = Math.floor(i / 3);
    const inRow = Math.min(3, total - row * 3);
    const x = MID + (i % 3 - (inRow - 1) / 2) * 320;
    const top = 1180 + row * 320;
    const p = step(t, 0.35 + i * 0.09, 0.3);
    if (p <= 0) return;
    const hit = outcome.hits[i];
    ctx.save();
    ctx.globalAlpha *= p * (hit ? 1 : 0.45);
    sleeve(ctx, images.get(album.cover), x, top + 60 * (1 - p), 200, theme, angle);
    ctx.restore();
    enter(ctx, step(t, 0.55 + i * 0.07, 0.2), () => {
      circle(ctx, x + 66, top - 92, 32, hit ? theme.accent : theme.surface, theme.bg);
      text(ctx, hit ? '✓' : '×', x + 66, top - 78, 40, hit ? theme.bg : theme.muted, 800, 60);
      // Long names end in "…" at a readable size instead of shrinking.
      write(ctx, caption(album), x, top + 165, { size: 30, weight: 800, color: hit ? theme.text : theme.muted, align: 'center', max: 290 });
    }, 12);
  });
  enter(ctx, step(t, 0.75), () => text(ctx, 'Your turn: can you beat it?', MID, 1780, 32, theme.muted, 600));
}

const guess = (ctx, data, images, theme, t, angle) =>
  result(ctx, data, images, theme, t, angle, 'guess', 'WHO PLAYED IT MORE?', (album) => album.title);
const counts = (ctx, data, images, theme, t, angle) =>
  result(ctx, data, images, theme, t, angle, 'counts', 'HOW MANY TIMES?', (album) => `${album.count} ${album.count === 1 ? 'play' : 'plays'}`);

// The page to keep, built like the yearly one: the two number ones melt into a header.
function summary(ctx, data, images, theme, t) {
  const TOP = 190;
  const HEIGHT = 620;
  enter(ctx, step(t, 0), () => {
    cover(ctx, images.get(data.yourFirst?.cover), -40, TOP, HEIGHT, 0, theme);
    dissolve(ctx, images.get(data.theirFirst?.cover), 420, TOP, 660, HEIGHT, 240, theme);
    fade(ctx, theme, [0, TOP, STORY_WIDTH, 90], [[0, 'ff'], [1, '00']]);
    fade(ctx, theme, [0, TOP + HEIGHT - 280, STORY_WIDTH, 282], [[0, '00'], [1, 'ff']]);
  }, 0);
  enter(ctx, step(t, 0.15, 0.5), () => {
    face(ctx, images, data, 'them', MID + 90, 800, 200, theme);
    face(ctx, images, data, 'you', MID - 90, 800, 200, theme);
  });
  enter(ctx, step(t, 0.3), () => {
    text(ctx, data.verdict, MID, 1030, 104, theme.accent);
    text(ctx, String(data.year), MID, 1090, 32, theme.muted, 600);
    const both = (key) => (Number(data.yourSummary[key]) || 0) + (Number(data.theirSummary[key]) || 0);
    [[data.records.length, 'shared records'], [data.artists.length, 'shared artists'], [both('totalListens'), 'listens together']]
      .forEach(([value, label], i) => {
        const x = PAD + (INNER / 3) * (i + 0.5);
        text(ctx, String(Math.round(value * step(t, 0.35, 0.5))), x, 1220, 76, theme.text, 800, INNER / 3 - 20);
        text(ctx, label, x, 1266, 26, theme.muted, 600, INNER / 3 - 20);
      });
  });
  [['you', data.yourTop, PAD], ['them', data.theirTop, MID + 30]].forEach(([who, list, x], column) =>
    enter(ctx, step(t, 0.45 + column * 0.1), () => {
      box(ctx, x, 1330, 430, 2, 1, theme.border);
      text(ctx, `@${data[who]}`, x, 1396, 28, column ? PAPER : theme.accent, 800, 430, 'left');
      list.slice(0, 5).forEach((album, i) => {
        text(ctx, String(i + 1), x, 1478 + i * 68, 28, theme.muted, 800, 30, 'left');
        write(ctx, album.title, x + 42, 1478 + i * 68, { size: 30, weight: 700, color: theme.text, max: 388 });
      });
    }));
}

const CARDS = { verdict, guess, duel, tape, counts, swap, ticket, summary };

export function drawMatchCard(ctx, { card, data, images, theme, logo, t = 1, angle = 0 }) {
  ctx.save();
  // Every card already shows who it is about; the signature is only the address.
  frame(ctx, data, theme, logo, 'tornamesa.app');
  CARDS[card](ctx, data, images, theme, t, angle);
  ctx.restore();
}
