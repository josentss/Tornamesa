/**
 * Helpful-mark counts for a set of reviews.
 * Fails soft: if review_likes is missing (migration not applied yet) or the
 * query errors, the album page keeps working and simply shows no counts.
 * Only counts and the viewer's own marks are returned, never who liked what.
 */
export async function loadLikeState(supabase, viewerId, reviewIds) {
  const counts = new Map();
  const mine = new Set();
  const ids = [...new Set((reviewIds || []).filter((id) => id != null))];
  if (!ids.length) return { counts, mine };

  try {
    for (let i = 0; i < ids.length; i += 150) {
      const chunk = ids.slice(i, i + 150);
      const { data, error } = await supabase
        .from('review_likes')
        .select('review_id, user_id')
        .in('review_id', chunk);
      if (error) throw error;
      for (const row of data || []) {
        counts.set(row.review_id, (counts.get(row.review_id) || 0) + 1);
        if (viewerId && row.user_id === viewerId) mine.add(row.review_id);
      }
    }
  } catch (err) {
    console.error('review likes unavailable:', err?.message || err);
    return { counts: new Map(), mine: new Set() };
  }
  return { counts, mine };
}

export async function countLikes(supabase, reviewId) {
  const { count, error } = await supabase
    .from('review_likes')
    .select('review_id', { count: 'exact', head: true })
    .eq('review_id', reviewId);
  if (error) throw error;
  return count || 0;
}
