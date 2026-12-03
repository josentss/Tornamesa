// Groups a flat tracklist into discs. Albums with a single disc (or tracks
// without disc data, e.g. cached before A3.14) stay one plain list.
export function groupTracksByDisc(tracks) {
  const list = Array.isArray(tracks) ? tracks : [];
  const discOf = (t) => (Number.isInteger(t?.disc) && t.disc >= 1 ? t.disc : 1);
  const numbers = [...new Set(list.map(discOf))].sort((a, b) => a - b);
  const multi = numbers.length > 1;
  return {
    multi,
    discs: numbers.map((disc) => ({
      disc,
      tracks: list.filter((t) => discOf(t) === disc),
    })),
  };
}
