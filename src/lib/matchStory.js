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
  enter(ctx, step(t, 0.55), () => text(ctx, `${n} ${n === 1 ? 'record' : 'records'} in both of your top 50`, MID, 1290, 36, theme.text, 600));
  const shown = data.records.slice(0, 5);
  const left = MID - (shown.length * 160 + (shown.length - 1) * 16) / 2;
  shown.forEach((album, i) => enter(ctx, step(t, 0.65 + i * 0.05), () =>
    cover(ctx, images.get(album.cover), left + i * 176, 1360 + 14 * Math.sin(angle * 2 + i * 1.3), 160, 8, theme), 60));
}

// One line that says what the numbers on a card mean.
function explain(ctx, value, y, theme) {
  text(ctx, value, MID, y, 30, theme.muted, 600, INNER);
}

// Who is who, once: left and your color is you, right and paper is them, on every row.
function sides(ctx, images, data, theme, y) {
  [['you', PAD + 80, theme.accent], ['them', STORY_WIDTH - PAD - 80, PAPER]].forEach(([who, x, color]) => {
    face(ctx, images, data, who, x, y, 130, theme);
    text(ctx, `@${data[who]}`, x, y + 118, 30, color, 800, 250);
  });
}

// Each record is one bar split by how much of its plays came from each of you.
function duel(ctx, data, images, theme, t) {
  const list = data.records.slice(0, 5);
  const wins = [list.filter((a) => a.yours > a.count).length, list.filter((a) => a.count > a.yours).length];
  enter(ctx, step(t, 0), () => {
    kicker(ctx, 'FACE-OFF', MID, 230, theme, 22);
    sides(ctx, images, data, theme, 360);
    const p = step(t, 0.6, 0.4);
    text(ctx, `${Math.round(wins[0] * p)} – ${Math.round(wins[1] * p)}`, MID, 400, 104, theme.text);
    explain(ctx, 'records each played more', 460, theme);
  });
  list.forEach((album, i) => enter(ctx, step(t, 0.12 + i * 0.1), () => {
    const y = 590 + i * 232;
    cover(ctx, images.get(album.cover), PAD, y, 180, 10, theme);
    write(ctx, album.title, PAD + 212, y + 48, { size: 36, weight: 800, color: theme.text, max: INNER - 212 });
    const grow = step(t, 0.25 + i * 0.1, 0.45);
    const left = PAD + 212;
    const width = INNER - 212;
    const total = album.yours + album.count || 1;
    const mine = Math.max(40, Math.min(width - 48, width * (album.yours / total)));
    box(ctx, left, y + 78, width, 28, 14, theme.surface);
    if (grow) {
      box(ctx, left, y + 78, Math.max(28, (mine - 4) * grow), 28, 14, theme.accent);
      const other = Math.max(28, (width - mine - 4) * grow);
      box(ctx, left + width - other, y + 78, other, 28, 14, PAPER);
    }
    text(ctx, `${album.yours} plays`, left, y + 158, 34, theme.accent, album.yours >= album.count ? 800 : 400, 300, 'left');
    text(ctx, `${album.count} plays`, left + width, y + 158, 34, PAPER, album.count >= album.yours ? 800 : 400, 300, 'right');
  }));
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
    explain(ctx, 'Albums in both of your top 50', 815, theme);
  });
  // The two reels turn.
  record(ctx, MID - 210, 585, 88, theme, angle, theme.accent);
  record(ctx, MID + 210, 585, 88, theme, angle, PAPER);
  data.records.slice(0, 9).forEach((album, i) => enter(ctx, step(t, 0.15 + i * 0.07, 0.35), () => {
    const y = 900 + i * 98;
    text(ctx, `${i < 5 ? 'A' : 'B'}${(i % 5) + 1}`, PAD, y, 34, theme.muted, 800, 80, 'left');
    text(ctx, album.title, PAD + 100, y, 38, theme.text, 800, 820, 'left');
    text(ctx, album.artist, PAD + 100, y + 38, 26, theme.muted, 600, 820, 'left');
  }, 24));
}

function swap(ctx, data, images, theme, t, angle) {
  enter(ctx, step(t, 0), () => {
    kicker(ctx, 'SWAP A RECORD', MID, 240, theme, 24);
    text(ctx, 'Play each other’s next', MID, 340, 62, theme.text);
    explain(ctx, 'A top album the other one is missing', 396, theme);
  });
  [[data.forYou, 'them', PAPER, 460, 0.1], [data.forThem, 'you', theme.accent, 1130, 0.4]]
    .forEach(([album, who, color, y, from]) => enter(ctx, step(t, from), () => {
      const arrive = (who === 'them' ? 1 : -1) * 500 * (1 - step(t, from, 0.45));
      face(ctx, images, data, who, MID - 190, y + 28, 72, theme);
      text(ctx, `@${data[who]} sends`, MID - 136, y + 40, 36, color, 800, 500, 'left');
      record(ctx, MID + 100 * step(t, from + 0.15, 0.5), y + 300, 220, theme, angle, color);
      cover(ctx, images.get(album.cover), MID - 340 + arrive, y + 80, 440, 16, theme);
      text(ctx, album.title, MID, y + 580, 44, theme.text);
      text(ctx, album.artist, MID, y + 624, 30, theme.muted, 600);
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

// The result of a game. Every cover stays solid: the label under it says what happened.
function result(ctx, data, images, theme, t, id, heading, meaning, truth) {
  const outcome = data.results?.[id];
  enter(ctx, step(t, 0), () => kicker(ctx, heading, MID, 230, theme, 22));
  if (!outcome) return;
  const total = outcome.hits.length;
  const sweep = step(t, 0.15, 0.6);
  enter(ctx, step(t, 0.05), () => {
    face(ctx, images, data, 'you', MID, 370, 170, theme);
    text(ctx, `${Math.round(outcome.score * sweep)} of ${total}`, MID, 590, 120, theme.text);
    text(ctx, gameTitle(outcome.score, total), MID, 670, 52, theme.accent);
    explain(ctx, meaning, 730, theme);
  });
  outcome.albums.forEach((album, i) => enter(ctx, step(t, 0.35 + i * 0.09), () => {
    const y = 790 + i * 190;
    const hit = outcome.hits[i];
    box(ctx, PAD, y, INNER, 172, 20, theme.surface);
    cover(ctx, images.get(album.cover), PAD + 16, y + 16, 140, 8, theme);
    write(ctx, album.title, PAD + 184, y + 54, { size: 34, weight: 800, color: theme.text, max: 520 });
    const [answer, said] = truth(album, outcome.picks[i], data);
    write(ctx, answer, PAD + 184, y + 104, { size: 30, weight: 600, color: theme.text, max: 520 });
    write(ctx, said, PAD + 184, y + 146, { size: 26, color: theme.muted, max: 520 });
    // Word and shape, not only color: filled for a hit, outlined for a miss.
    const x = STORY_WIDTH - PAD - 176;
    box(ctx, x, y + 58, 156, 56, 28, hit ? theme.accent : theme.border);
    if (!hit) box(ctx, x + 3, y + 61, 150, 50, 25, theme.surface);
    text(ctx, hit ? '✓ Got it' : '× Missed', x + 78, y + 96, 28, hit ? theme.bg : theme.muted, 800, 140);
  }, 24));
}

const times = (count) => `${count} ${count === 1 ? 'play' : 'plays'}`;
const guess = (ctx, data, images, theme, t) =>
  result(ctx, data, images, theme, t, 'guess', 'WHO PLAYED IT MORE?', 'Which of you played each album more',
    (album, pick) => {
      const winner = album.yours > album.count ? data.you : data.them;
      return [`@${winner} · ${times(Math.max(album.yours, album.count))} to ${Math.min(album.yours, album.count)}`,
        `Picked @${pick === 'you' ? data.you : data.them}`];
    });
const counts = (ctx, data, images, theme, t) =>
  result(ctx, data, images, theme, t, 'counts', 'HOW MANY TIMES?', `How often @${data.them} played each album`,
    (album, pick) => [`It was ${times(album.count)}`, `Guessed ${pick}`]);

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
    text(ctx, data.verdict, MID, 1030, 104, theme.text);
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
      text(ctx, `@${data[who]} · top 5`, x, 1396, 28, column ? PAPER : theme.accent, 800, 430, 'left');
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
