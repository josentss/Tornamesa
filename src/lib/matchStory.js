// Comparison stories (1080×1920). Each one is shown in the viewer and shared as it is.
import { box, circle, cover, fitSize, loadFonts, loadImage, write, wrap, font } from './monthlyWrappedImage';
import { shareLogo } from './shareLogo';
import { YEARLY_THEMES } from './storyThemes.mjs';

export const STORY_WIDTH = 1080;
export const STORY_HEIGHT = 1920;
const MID = STORY_WIDTH / 2;
const theme = YEARLY_THEMES.night;

export async function loadMatchImages(match) {
  const sources = [match.yourFirst?.cover, match.theirFirst?.cover,
    ...match.records.slice(0, 5).map((album) => album.cover), shareLogo(theme.text).src].filter(Boolean);
  const [entries] = await Promise.all([
    Promise.all([...new Set(sources)].map(async (src) => [src, await loadImage(src)])),
    loadFonts(),
  ]);
  return new Map(entries);
}

function record(ctx, x, y, radius, label) {
  circle(ctx, x, y, radius, '#05080c', theme.border);
  for (const scale of [0.9, 0.78, 0.66, 0.54]) circle(ctx, x, y, radius * scale, '#05080c', '#2a3645');
  circle(ctx, x, y, radius * 0.4, theme.accent);
  write(ctx, label, x, y + radius * 0.07,
    { size: Math.round(radius * 0.15), weight: 800, color: theme.bg, align: 'center', max: radius * 0.74 });
}

function centered(ctx, text, y, size, color = theme.text, weight = 800) {
  write(ctx, text, MID, y, { size: fitSize(ctx, text, size, weight, 920), weight, color, align: 'center', max: 920 });
}

function title(ctx, text, y, size, width, x = MID, align = 'center') {
  font(ctx, size, 800);
  const rows = wrap(ctx, text, width, 2);
  rows.forEach((row, i) => write(ctx, row, x, y + i * size * 1.15, { size, weight: 800, color: theme.text, align }));
  return y + rows.length * size * 1.15;
}

function count(ctx, match) {
  centered(ctx, `${match.year}, side by side`, 340, 44, theme.accent, 600);
  record(ctx, MID - 190, 650, 230, `@${match.you}`);
  record(ctx, MID + 190, 650, 230, `@${match.them}`);
  centered(ctx, String(match.records.length), 1230, 300, theme.accent);
  centered(ctx, `${match.records.length === 1 ? 'record' : 'records'} in both top 50`, 1320, 48);
  if (match.artists.length) {
    centered(ctx, 'Artists you share', 1480, 34, theme.muted, 600);
    title(ctx, match.artists.slice(0, 4).join(' · '), 1545, 48, 920);
  }
}

function sides(ctx, match, images) {
  [[match.yourFirst, `Side A · @${match.you}`, 250], [match.theirFirst, `Side B · @${match.them}`, 1030]]
    .forEach(([album, label, top]) => {
      centered(ctx, label, top + 30, 36, theme.accent, 600);
      cover(ctx, images.get(album.cover), MID - 250, top + 70, 500, 16, theme);
      const end = title(ctx, album.title, top + 640, 48, 900);
      centered(ctx, `${album.artist} · ${album.count} listens`, end + 4, 32, theme.muted, 600);
    });
}

function records(ctx, match, images) {
  centered(ctx, 'On repeat for both', 330, 64);
  match.records.slice(0, 5).forEach((album, i) => {
    const y = 420 + i * 270;
    box(ctx, 80, y, 920, 240, 24, theme.surface);
    cover(ctx, images.get(album.cover), 104, y + 24, 192, 12, theme);
    const end = title(ctx, album.title, y + 72, 40, 640, 330, 'left');
    write(ctx, album.artist, 330, end + 4, { size: 30, color: theme.muted, max: 640 });
    write(ctx, `@${match.you} ${album.yours}  ·  @${match.them} ${album.count}`, 330, y + 205,
      { size: 30, weight: 800, color: theme.accent, max: 640 });
  });
}

const CARDS = { count, sides, records };

export function drawMatchCard(ctx, { card, match, images }) {
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  const logo = shareLogo(theme.text);
  const image = images.get(logo.src);
  if (image) ctx.drawImage(image, MID - logo.width * 0.575, 112 - logo.height * 0.575, logo.width * 1.15, logo.height * 1.15);
  else centered(ctx, 'Tornamesa', 140, 46);
  CARDS[card](ctx, match, images);
  centered(ctx, `tornamesa.app · @${match.you} and @${match.them}`, 1844, 28, theme.muted, 600);
}
