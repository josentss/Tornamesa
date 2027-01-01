// A name for the overlap, from the share of one top that also appears in the other.
export function verdict(shared, size) {
  const ratio = size ? shared / size : 0;
  if (ratio >= 0.3) return 'Same groove';
  if (ratio >= 0.15) return 'Shared shelf';
  return ratio > 0 ? 'B-side friends' : 'Opposite sides';
}

// Up to five shared records with a clear winner, for the guessing game. Fewer than three is no game.
export function gameRounds(match, random = Math.random) {
  const rounds = match.records.filter((album) => album.yours !== album.count)
    .map((album) => [random(), album]).sort((a, b) => a[0] - b[0]).slice(0, 5).map((pair) => pair[1]);
  return rounds.length >= 3 ? rounds : [];
}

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
    verdict: verdict(records.length, Math.min(theirs.albums?.length || 0, own.albums?.length || 0)),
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
  return {
    verdict: 'Your verdict',
    ...(match.records.length ? { duel: 'Face-off', tape: 'The shared tape' } : {}),
    ...(match.forYou && match.forThem ? { swap: 'Swap a record' } : {}),
    ticket: 'Your ticket',
  };
}
