import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase-server';
import { getRequestUser, unauthorized } from '@/lib/apiAuth';
import { rateLimit, clientKey, rateLimitResponse } from '@/lib/rateLimit';
import { canViewWithFollows } from '@/lib/visibilityAccess';
import { countLikes } from '@/lib/reviewLikes';

export const dynamic = 'force-dynamic';

function notFound() {
  return NextResponse.json({ error: 'Review not found' }, { status: 404 });
}

// Loads the review only if the authenticated viewer is allowed to see it.
// A hidden review answers 404, same as a missing one, so its existence is not leaked.
async function loadVisibleReview(supabase, viewer, reviewId) {
  const { data: review, error } = await supabase
    .from('reviews')
    .select('id, user_id')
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

async function handle(request, params, mode) {
  // reviews.id is a bigint: anything else cannot be a review.
  const reviewId = String(params?.reviewId || '');
  if (!/^[1-9][0-9]{0,17}$/.test(reviewId)) return notFound();

  try {
    const viewer = await getRequestUser(request);
    if (!viewer) return unauthorized();

    const rl = await rateLimit(clientKey(request, 'review-like', viewer.id), {
      limit: 60,
      windowMs: 60_000,
      name: 'review-like',
    });
    if (!rl.ok) return rateLimitResponse(rl.retryAfterSec);

    const supabase = createSupabaseServer();
    const review = await loadVisibleReview(supabase, viewer, reviewId);
    if (!review) return notFound();

    if (mode === 'like') {
      if (review.user_id === viewer.id) {
        return NextResponse.json(
          { error: 'You cannot mark your own review' },
          { status: 400 }
        );
      }
      const { error } = await supabase
        .from('review_likes')
        .insert([{ review_id: review.id, user_id: viewer.id }]);
      // 23505: already marked. Treat as success so retries are harmless.
      if (error && error.code !== '23505') throw error;
    } else {
      const { error } = await supabase
        .from('review_likes')
        .delete()
        .eq('review_id', review.id)
        .eq('user_id', viewer.id);
      if (error) throw error;
    }

    const likeCount = await countLikes(supabase, review.id);
    return NextResponse.json({ liked: mode === 'like', likeCount });
  } catch (error) {
    console.error('review like:', error);
    return NextResponse.json(
      { error: 'Could not update this review' },
      { status: 500 }
    );
  }
}

export async function POST(request, { params }) {
  return handle(request, params, 'like');
}

export async function DELETE(request, { params }) {
  return handle(request, params, 'unlike');
}
