// Shared pure presentation helpers. Do not replace already loaded pages
// with a fallback from another source, tab, or remote cursor.
export function appendArtistPage(previous, incoming) {
  if (!previous || !incoming || (incoming.limited && incoming.source === 'spotify') ||
      previous.source !== incoming.source || previous.group !== incoming.group ||
      previous.nextOffset !== incoming.offset || incoming.offset === 0) return previous;
  const seen = new Set(previous.albums.map(album => album.id));
  const albums = [...previous.albums];
  for (const album of incoming.albums) {
    if (seen.has(album.id)) continue;
    seen.add(album.id);
    albums.push(album);
  }
  // Keep the original header if a later page only has stale metadata.
  return { ...incoming, artist: incoming.metadataStale && !previous.metadataStale ? previous.artist : incoming.artist,
    metadataStale: incoming.metadataStale && previous.metadataStale,
    albums: incoming.source === 'spotify' ? albums.sort((a, b) => (b.releaseDate || '').localeCompare(a.releaseDate || '')) : albums };
}

export function releaseRows(albums, size = 5) {
  const rows = [];
  for (let i = 0; i < albums.length; i += size) rows.push(albums.slice(i, i + size));
  return rows;
}

export function releaseSubtitle(album) {
  const year = album.releaseDate?.slice(0, 4);
  const kind = album.albumType === 'album' ? 'Album' : album.albumType === 'single' ? 'Single / EP' : null;
  const tracks = Number.isInteger(album.totalTracks) && album.totalTracks > 0
    ? `${album.totalTracks} ${album.totalTracks === 1 ? 'track' : 'tracks'}` : null;
  return [year, kind, tracks].filter(Boolean).join(' · ');
}

// Show another row from the already fetched page before requesting Spotify.
export const RELEASE_ROW_SIZE = 5;
export function nextReleaseAction(page, visibleCount) {
  if (!page) return 'initial';
  if (visibleCount < page.albums.length) return 'reveal';
  if (page.nextOffset !== null && page.nextOffset !== undefined) return 'fetch';
  return 'done';
}

// Preserve every visible ID when a newly fetched page contains newer releases.
export function revealReleaseIds(page, previous = [], size = RELEASE_ROW_SIZE) {
  const available = new Set(page.albums.map(album => album.id));
  const visible = new Set(previous.filter(id => available.has(id)));
  let added = 0;
  for (const album of page.albums) {
    if (visible.has(album.id)) continue;
    if (added >= size) break;
    visible.add(album.id);
    added++;
  }
  return [...visible];
}
