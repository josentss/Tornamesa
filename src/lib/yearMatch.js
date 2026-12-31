// What two years have in common. Both sides come from the yearly API, so privacy is already applied.
export function yearMatch(theirs, own) {
  const mine = new Map((own.albums || []).map((album) => [album.albumId, album]));
  const records = (theirs.albums || [])
    .filter((album) => mine.has(album.albumId))
    .map((album) => ({ ...album, yours: mine.get(album.albumId).count }))
    .sort((a, b) => Math.min(b.yours, b.count) - Math.min(a.yours, a.count));
  const myArtists = new Set((own.topArtists || []).map((artist) => artist.name));
  return {
    year: theirs.year,
    you: own.username,
    them: theirs.username,
    records,
    artists: (theirs.topArtists || []).filter((artist) => myArtists.has(artist.name)).map((artist) => artist.name),
    yourFirst: own.albums?.[0] || null,
    theirFirst: theirs.albums?.[0] || null,
  };
}

// Cards without anything to show are left out.
export function matchCards(match) {
  return ['count', match.yourFirst && match.theirFirst && 'sides', match.records.length > 0 && 'records'].filter(Boolean);
}
