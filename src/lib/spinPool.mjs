// Candidates for the home's Spin card: albums friends rate highly that you have not logged recently.
// Pure on purpose, so it can be tested without the page.
export function buildSpinPool({ feed, friendsReviews, ownHistory, minRating = 8 } = {}) {
  const owned = new Set(
    (ownHistory || []).map((item) => item?.albums?.spotify_id).filter(Boolean)
  );
  const pool = new Map();

  const add = (id, entry) => {
    const rating = Number(entry.rating);
    if (!id || owned.has(id) || !entry.title) return;
    if (!Number.isFinite(rating) || rating < minRating) return;
    const next = { ...entry, id, rating };
    const prev = pool.get(id);
    if (!prev) {
      pool.set(id, next);
      return;
    }
    // Prefer the version with a written review, then the higher rating.
    const better =
      (!prev.text && next.text) ||
      (Boolean(prev.text) === Boolean(next.text) && next.rating > prev.rating);
    if (better) pool.set(id, next);
  };

  (friendsReviews || []).forEach((review) =>
    add(review?.album?.id, {
      title: review?.album?.title,
      artist: review?.album?.artist,
      cover: review?.album?.cover,
      username: review?.username,
      text: review?.reviewText || null,
      rating: review?.rating,
    })
  );
  (feed || []).forEach((item) =>
    add(item?.album_id, {
      title: item?.album_title,
      artist: item?.artist_name,
      cover: item?.album_cover,
      username: item?.username,
      text: null,
      rating: item?.rating,
    })
  );

  return [...pool.values()];
}
