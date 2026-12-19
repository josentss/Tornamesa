import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  parseVote,
  nextVote,
  applyVote,
  formatScore,
  sortReviews,
  shouldCollapse,
  formatReviewDate,
} from '../src/lib/reviewVotes.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('only 1, -1 and 0 are valid votes', () => {
  for (const ok of [1, -1, 0]) assert.equal(parseVote(ok), ok);
  for (const bad of [2, -2, '1', '-1', null, undefined, NaN, true, 0.5, {}]) {
    assert.equal(parseVote(bad), null, String(bad));
  }
});

test('pressing the same arrow clears the vote, the other arrow switches it', () => {
  assert.equal(nextVote(0, 1), 1);
  assert.equal(nextVote(1, 1), 0);
  assert.equal(nextVote(1, -1), -1);
  assert.equal(nextVote(-1, -1), 0);
  assert.equal(nextVote(-1, 1), 1);
});

test('the score follows the change of my vote', () => {
  assert.deepEqual(applyVote({ score: 3, myVote: 0 }, 1), { score: 4, myVote: 1 });
  assert.deepEqual(applyVote({ score: 4, myVote: 1 }, -1), { score: 2, myVote: -1 });
  assert.deepEqual(applyVote({ score: 2, myVote: -1 }, 0), { score: 3, myVote: 0 });
  assert.deepEqual(applyVote({}, -1), { score: -1, myVote: -1 });
  assert.equal(formatScore(-2), '-2');
  assert.equal(formatScore(undefined), '0');
});

test('sorting is stable, never mutates and breaks ties by newest', () => {
  const list = [
    { id: 1, createdAt: '2026-01-01T00:00:00Z', voteScore: 5 },
    { id: 2, createdAt: '2026-03-01T00:00:00Z', voteScore: 0 },
    { id: 3, createdAt: '2026-02-01T00:00:00Z', voteScore: 5 },
    { id: 4, createdAt: 'not a date' },
  ];
  const before = JSON.stringify(list);
  assert.deepEqual(sortReviews(list, 'recent').map((r) => r.id), [2, 3, 1, 4]);
  assert.deepEqual(sortReviews(list, 'helpful').map((r) => r.id), [3, 1, 2, 4]);
  assert.equal(JSON.stringify(list), before);
  assert.deepEqual(sortReviews(undefined, 'helpful'), []);
});

test('long reviews fold, short ones do not', () => {
  assert.equal(shouldCollapse('Short.'), false);
  assert.equal(shouldCollapse('a'.repeat(500)), false);
  assert.equal(shouldCollapse('a'.repeat(501)), true);
  assert.equal(shouldCollapse('a\n'.repeat(5)), false);
  assert.equal(shouldCollapse('a\n'.repeat(7)), true);
  assert.equal(shouldCollapse(null), false);
});

test('review dates are short and safe on bad input', () => {
  assert.equal(formatReviewDate('2026-12-09T12:00:00Z', 'UTC'), 'Dec 9, 2026');
  assert.equal(formatReviewDate('nope'), '');
  assert.equal(formatReviewDate(null), '');
});

// The incident this guards: a second foreign key from review_likes to a public
// table made PostgREST treat it as a join table between reviews and profiles,
// and every reviews + profiles embed failed with PGRST201.
test('review_likes has no foreign key into public tables other than reviews', () => {
  const sql = read('../supabase/migrations/20261209_01_review_likes.sql');
  const table = sql.match(/CREATE TABLE IF NOT EXISTS public\.review_likes \(([\s\S]*?)\n\);/);
  assert.ok(table, 'review_likes table definition found');
  const targets = [...table[1].matchAll(/REFERENCES (public\.\w+)/g)].map((m) => m[1]);
  assert.deepEqual(targets, ['public.reviews'], 'only reviews may be referenced in public');
  assert.match(table[1], /REFERENCES auth\.users\(id\)/);
  assert.doesNotMatch(read('../supabase/migrations/20261210_01_review_votes.sql'), /REFERENCES/);
});

test('the votes migration is additive, service-role-only and ends on a statement', () => {
  const sql = read('../supabase/migrations/20261210_01_review_votes.sql');
  assert.match(sql, /ADD COLUMN IF NOT EXISTS value smallint NOT NULL DEFAULT 1/);
  assert.match(sql, /CHECK \(value IN \(-1, 1\)\)/);
  const code = sql.split('\n').filter((line) => !line.trim().startsWith('--')).join('\n');
  assert.doesNotMatch(code, /\b(DROP|TRUNCATE|DELETE FROM)\b/);
  assert.match(sql, /SECURITY DEFINER/);
  assert.match(sql, /SET search_path = ''/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.review_vote_summary\(bigint\[\], uuid\)\s+FROM PUBLIC, anon, authenticated/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.review_vote_summary\(bigint\[\], uuid\)\s+TO service_role/);
  // Notes stay at the top: nothing but SQL after the last statement.
  const last = sql.trim().split('\n').pop();
  assert.match(last, /;\s*$/);
  assert.doesNotMatch(last, /^\s*--/);
});

test('the vote route is authenticated, rate limited and respects review privacy', () => {
  const route = read('../src/app/api/reviews/[reviewId]/vote/route.js');
  assert.match(route, /getRequestUser\(request\)/);
  assert.match(route, /if \(!viewer\) return unauthorized\(\)/);
  assert.match(route, /rateLimit\(clientKey\(request, 'review-vote', viewer\.id\)/);
  assert.match(route, /canViewWithFollows\(supabase, viewer, profile, 'reviews'\)/);
  assert.match(route, /review\.user_id === viewer\.id/);
  assert.match(route, /\^\[1-9\]\[0-9\]\{0,17\}\$/);
  assert.match(route, /parseVote\(payload\?\.value\)/);
  assert.match(route, /\.select\('id, user_id, review_text'\)/);
  assert.match(route, /value !== 0 && !review\.review_text\?\.trim\(\)/);
  assert.ok(route.indexOf('if (!review) return notFound();') < route.indexOf('if (value !== 0 && !review.review_text?.trim())'));
  assert.ok(route.indexOf('if (value !== 0 && !review.review_text?.trim())') < route.indexOf(".upsert("));
  // The viewer comes from the token, never from the body or the URL.
  assert.doesNotMatch(route, /payload\??\.(userId|user_id|viewer)/);
});

test('the reviews list attaches votes only after the privacy filter', () => {
  const route = read('../src/app/api/albums/[id]/reviews/route.js');
  const filter = route.indexOf("canView(viewer, r.profiles, 'reviews'");
  const votes = route.indexOf('loadVoteState(');
  assert.ok(filter > 0 && votes > filter, 'votes are loaded after canView filtered the rows');
  assert.match(route, /r\.voteScore = /);
  assert.match(route, /r\.myVote = /);
});

test('the album page delegates to ReviewsSection and keeps its anchors', () => {
  const page = read('../src/app/album/[id]/page.js');
  assert.match(page, /import ReviewsSection from "@\/components\/album\/ReviewsSection"/);
  assert.match(page, /<ReviewsSection reviews=\{reviews\} user=\{user\} onToast=\{setToast\}/);
  assert.doesNotMatch(page, /ReviewLikeButton/);
  assert.match(page, /voteScore: previous\?\.voteScore \?\? 0/);
  const section = read('../src/components/album/ReviewsSection.jsx');
  assert.match(section, /<section id="reviews" className="scroll-mt-24">/);
  assert.match(section, /id=\{"review-" \+ review\.id\}/);
  assert.match(section, /aria-expanded=\{open\}/);
  // Compact cards: two-line preview with a separate full review dialog, and 44px tap areas around smaller controls.
  assert.match(section, /line-clamp-2/);
  assert.match(section, /after:-inset-y-2\.5/);
  assert.match(section, /aria-pressed=\{active\}/);
  assert.match(read('../src/components/album/ReviewVote.jsx'), /after:-inset-1/);
  const vote = read('../src/components/album/ReviewVote.jsx');
  assert.match(vote, /aria-pressed=\{myVote === 1\}/);
  assert.match(vote, /aria-label="Upvote review"/);
  assert.match(vote, /aria-label="Downvote review"/);
});
