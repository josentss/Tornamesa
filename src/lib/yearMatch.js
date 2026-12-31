// What two years have in common. Both sides come from the yearly API, so privacy is already applied.
export function yearMatch(theirs, own) {
  const mine = new Map((own.albums || []).map((album) => [album.albumId, album]));
  const others = new Set((theirs.albums || []).map((album) => album.albumId));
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
    // Each one's highest record that the other does not have: something to play next.
    forThem: (own.albums || []).find((album) => !others.has(album.albumId)) || null,
    forYou: (theirs.albums || []).find((album) => !mine.has(album.albumId)) || null,
    yourSummary: own.summary || {},
    theirSummary: theirs.summary || {},
  };
}

// Cards without anything to show are left out. In the order the story plays.
export function matchCards(match) {
  const firsts = match.yourFirst && match.theirFirst;
  return {
    intro: 'Side by side',
    numbers: 'Two years in numbers',
    common: 'Records in common',
    ...(firsts ? { sides: 'Side A, Side B' } : {}),
    ...(match.records.length ? { repeat: 'On repeat for both' } : {}),
    ...(match.artists.length ? { artists: 'Shared artists' } : {}),
    ...(match.forYou && match.forThem ? { swap: 'Swap a record' } : {}),
    ...(firsts ? { poster: 'The match' } : {}),
  };
}
