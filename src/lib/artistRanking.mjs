// Pure helpers for the "top artists" flyers.

// Same grouping and order as yearly_top_stats: the primary artist saved with each
// album, case-insensitive; most different albums first, then listens, then name.
export function rankArtists(albums, limit = 5) {
  const byKey = new Map();
  for (const album of albums || []) {
    const name = String(album?.artist || '');
    if (!name.trim()) continue;
    const key = name.toLowerCase();
    const entry = byKey.get(key) || { name, listens: 0, albums: 0, albumIds: [], covers: [] };
    if (name < entry.name) entry.name = name;
    entry.listens += Number(album.count) || 0;
    entry.albums += 1;
    if (album.albumId) entry.albumIds.push(album.albumId);
    // Albums arrive ranked, so these are the artist's most played ones.
    if (album.cover && entry.covers.length < 4) entry.covers.push(album.cover);
    byKey.set(key, entry);
  }
  return [...byKey.values()]
    .sort((a, b) => b.albums - a.albums || b.listens - a.listens || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map((entry, index) => ({ rank: index + 1, ...entry }));
}

// The artist row behind a name, found only through the albums actually listened
// to (their first credit), never by searching the catalog by name.
export function matchArtist(name, albumIds, credits) {
  const wanted = String(name || '').trim().toLowerCase();
  const ids = new Set(albumIds || []);
  const found = new Map();
  for (const credit of credits || []) {
    const artist = credit?.artist;
    if (!ids.has(credit?.album_id) || !artist?.spotify_id ||
        String(artist.name || '').trim().toLowerCase() !== wanted) continue;
    const entry = found.get(artist.spotify_id) || { artist, count: 0 };
    entry.count += 1;
    found.set(artist.spotify_id, entry);
  }
  return [...found.values()].sort((a, b) => b.count - a.count)[0]?.artist || null;
}
