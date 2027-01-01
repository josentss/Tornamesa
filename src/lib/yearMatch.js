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

// How many times did they play it? Their real count among two other plausible ones.
export function countRounds(match, random = Math.random) {
  const shuffle = (list) => list.map((item) => [random(), item]).sort((a, b) => a[0] - b[0]).map((pair) => pair[1]);
  const rounds = shuffle(match.theirOnly.filter((album) => album.count > 0)).slice(0, 4).map((album) => {
    const gap = Math.max(1, Math.round(album.count * 0.4));
    const others = [album.count - gap, album.count + gap, album.count + gap * 2].filter((n) => n > 0);
    return { ...album, options: shuffle([album.count, ...shuffle(others).slice(0, 2)]) };
  });
  return rounds.length >= 3 ? rounds : [];
}

export function gameTitle(score, total) {
  const ratio = total ? score / total : 0;
  if (ratio === 1) return 'Mind reader';
  if (ratio >= 0.6) return 'Good ear';
  return ratio > 0 ? 'Lucky guesses' : 'Total stranger';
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
    yourAvatar: own.avatar || null,
    theirAvatar: theirs.avatar || null,
    records,
    artists: (theirs.topArtists || []).filter((artist) => myArtists.has(artist.name)).map((artist) => artist.name),
    yourFirst: own.albums?.[0] || null,
    theirFirst: theirs.albums?.[0] || null,
    // Each one's highest record that the other does not have: something to play next.
    forThem: (own.albums || []).find((album) => !others.has(album.albumId)) || null,
    forYou: (theirs.albums || []).find((album) => !mine.has(album.albumId)) || null,
    // Records only they have: asking about these spoils nothing shown earlier.
    theirOnly: (theirs.albums || []).filter((album) => !mine.has(album.albumId))
      .slice(1),
    yourTop: (own.albums || []).slice(0, 5),
    theirTop: (theirs.albums || []).slice(0, 5),
    yourSummary: own.summary || {},
    theirSummary: theirs.summary || {},
  };
}

// Cards without anything to show are left out. In the order the story plays: each game
// comes before any card that would give its answers away.
export function matchCards(match, games = {}) {
  return {
    verdict: 'Your verdict',
    ...(games.guess ? { guess: 'Who played it more?' } : {}),
    ...(match.records.length ? { duel: 'Face-off', tape: 'The shared tape' } : {}),
    ...(games.counts ? { counts: 'How many times?' } : {}),
    ...(match.forYou && match.forThem ? { swap: 'Swap a record' } : {}),
    ticket: 'Your ticket',
    summary: 'Both years, one page',
  };
}
