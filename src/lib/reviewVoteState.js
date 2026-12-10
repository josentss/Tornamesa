const CHUNK = 500;

function toState(row) {
  return { score: Number(row.score) || 0, myVote: Number(row.my_vote) || 0 };
}

/**
 * Net score and the viewer's own vote for many reviews, in one query per chunk.
 * Fails soft: if the function is missing or errors, the album page still shows
 * its reviews, only without scores. Only totals leave the database, never who
 * voted what.
 */
export async function loadVoteState(supabase, viewerId, reviewIds) {
  const ids = [...new Set((reviewIds || []).filter((id) => id != null))];
  const state = new Map();
  if (!ids.length) return state;
  try {
    for (let i = 0; i < ids.length; i += CHUNK) {
      const { data, error } = await supabase.rpc('review_vote_summary', {
        p_review_ids: ids.slice(i, i + CHUNK),
        p_viewer: viewerId || null,
      });
      if (error) throw error;
      for (const row of data || []) state.set(row.review_id, toState(row));
    }
  } catch (err) {
    console.error('review votes unavailable:', err?.message || err);
    return new Map();
  }
  return state;
}

// Strict version for the vote route: an error here must not look like success.
export async function getVoteSummary(supabase, viewerId, reviewId) {
  const { data, error } = await supabase.rpc('review_vote_summary', {
    p_review_ids: [reviewId],
    p_viewer: viewerId || null,
  });
  if (error) throw error;
  const row = (data || [])[0];
  return row ? toState(row) : { score: 0, myVote: 0 };
}
