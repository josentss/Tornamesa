import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase-server';
import { getRequestUser, unauthorized } from '@/lib/apiAuth';
import { rateLimit, clientKey, rateLimitResponse } from '@/lib/rateLimit';
import { canViewWithFollows } from '@/lib/visibilityAccess';
import { getVoteSummary } from '@/lib/reviewVoteState';
import { parseVote } from '@/lib/reviewVotes.mjs';

export const dynamic = 'force-dynamic';

function notFound() {
  return NextResponse.json({ error: 'Review not found' }, { status: 404 });
}

// Loads the review only if the authenticated viewer may see it. A hidden review
// answers 404, same as a missing one, so its existence is not leaked.
async function loadVisibleReview(supabase, viewer, reviewId) {
  const { data: review, error } = await supabase
    .from('reviews')
    .select('id, user_id, review_text')
    .eq('id', reviewId)
    .maybeSingle();
  if (error) throw error;
  if (!review) return null;

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, is_private, diary_public, show_activity')
    .eq('id', review.user_id)
    .maybeSingle();
  if (profileError) throw profileError;

  const allowed = await canViewWithFollows(supabase, viewer, profile, 'reviews');
  return allowed ? review : null;
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

// Body: { "value": 1 | -1 | 0 }. 0 removes the vote. Answers { score, myVote }.
export async function PUT(request, { params }) {
  // reviews.id is a bigint: anything else cannot be a review.
  const reviewId = String((await params)?.reviewId || '');
  if (!/^[1-9][0-9]{0,17}$/.test(reviewId)) return notFound();

  try {
    const viewer = await getRequestUser(request);
    if (!viewer) return unauthorized();

    const rl = await rateLimit(clientKey(request, 'review-vote', viewer.id), {
      limit: 60,
      windowMs: 60_000,
      name: 'review-vote',
    });
    if (!rl.ok) return rateLimitResponse(rl.retryAfterSec);

    const payload = await readJson(request);
    const value = parseVote(payload?.value);
    if (value === null) {
      return NextResponse.json(
        { error: 'Vote must be 1, -1 or 0' },
        { status: 400 }
      );
    }

    const supabase = createSupabaseServer();
    const review = await loadVisibleReview(supabase, viewer, reviewId);
    if (!review) return notFound();

    if (review.user_id === viewer.id) {
      return NextResponse.json(
        { error: 'You cannot vote on your own review' },
        { status: 400 }
      );
    }

    // Ratings without written reviews cannot receive votes. A removal is still
    // allowed so that an old vote can be cleared if the author removes the text.
    if (value !== 0 && !review.review_text?.trim()) {
      return NextResponse.json(
        { error: 'Only written reviews can receive votes' },
        { status: 400 }
      );
    }

    if (value === 0) {
      const { error } = await supabase
        .from('review_likes')
        .delete()
        .eq('review_id', review.id)
        .eq('user_id', viewer.id);
      if (error) throw error;
    } else {
      const { error } = await supabase
        .from('review_likes')
        .upsert(
          { review_id: review.id, user_id: viewer.id, value },
          { onConflict: 'review_id,user_id' }
        );
      if (error) throw error;
    }

    return NextResponse.json(await getVoteSummary(supabase, viewer.id, review.id));
  } catch (error) {
    console.error('review vote:', error);
    return NextResponse.json(
      { error: 'Could not update this review' },
      { status: 500 }
    );
  }
}
