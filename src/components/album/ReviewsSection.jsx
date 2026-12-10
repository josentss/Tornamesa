"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import ReviewVote from "@/components/album/ReviewVote";
import {
  formatReviewDate,
  shouldCollapse,
  sortReviews,
} from "@/lib/reviewVotes.mjs";

const SORTS = [
  { id: "recent", label: "Recent" },
  { id: "helpful", label: "Helpful" },
];

// A vote the viewer just cast wins over the number that came with the page.
function votesOf(review, overrides) {
  const own = overrides[review.id];
  return own
    ? { score: own.score, myVote: own.myVote }
    : { score: review.voteScore || 0, myVote: review.myVote || 0 };
}

// Small to look at, 44px to tap: the pseudo-element stretches the hit area
// without making the control taller.
function SortToggle({ value, onChange }) {
  return (
    <div role="group" aria-label="Sort reviews" className="flex items-center gap-1">
      {SORTS.map((item) => {
        const active = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            aria-pressed={active}
            className={
              "relative rounded-lg px-2.5 py-1 text-xs font-semibold normal-case tracking-normal transition-colors after:absolute after:inset-x-0 after:-inset-y-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7cc7e8]/60 " +
              (active
                ? "bg-[#1f2b3a] text-[#f0f9ff]"
                : "text-stone-400 hover:text-[#f0f9ff]")
            }
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

// One review. Long text folds to four lines, and the fold control shares a row
// with the vote so the card stays short. A link to #review-<id> opens it open.
function ReviewCard({ review, score, myVote, canVote, onVote, onError }) {
  const [open, setOpen] = useState(
    () =>
      typeof window !== "undefined" &&
      window.location.hash === "#review-" + review.id
  );
  const text = review.reviewText;
  const long = shouldCollapse(text);
  const date = formatReviewDate(review.createdAt);
  const showVote = Boolean(text) && (canVote || score !== 0);

  return (
    <div
      id={"review-" + review.id}
      className="scroll-mt-24 bg-[#131e2c]/60 border border-[#2a3645] rounded-xl px-3.5 py-3 sm:px-4 hover:border-[#3d5068] transition-colors"
    >
      <div className="flex items-center justify-between gap-3">
        <Link
          href={"/" + (review.user?.username || "")}
          className="flex items-center gap-2 min-w-0 group"
        >
          <div className="w-7 h-7 rounded-full overflow-hidden bg-[#1f2b3a] border border-[#2a3645] flex-shrink-0">
            {review.user?.avatarUrl ? (
              <Image
                src={review.user.avatarUrl}
                alt={review.user.username || "User"}
                width={28}
                height={28}
                sizes="28px"
                className="object-cover w-full h-full"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-xs font-bold text-stone-400">
                {(review.user?.username || "?").charAt(0).toUpperCase()}
              </div>
            )}
          </div>
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="truncate text-sm font-medium text-white group-hover:text-[#7cc7e8] transition-colors">
              {review.user?.username || "User"}
            </span>
            {date && (
              <time
                dateTime={review.createdAt}
                className="flex-shrink-0 text-xs text-stone-400"
              >
                {date}
              </time>
            )}
          </span>
        </Link>
        <span className="text-yellow-400 text-sm font-semibold flex-shrink-0">
          ★ {review.rating}/10
        </span>
      </div>

      {text && (
        <p
          className={
            "mt-2 text-sm text-stone-300 leading-relaxed whitespace-pre-wrap break-words" +
            (long && !open ? " line-clamp-4" : "")
          }
        >
          {text}
        </p>
      )}

      {(showVote || long) && (
        <div className="mt-2.5 flex items-center justify-between gap-3">
          {showVote && (
            <ReviewVote
              reviewId={review.id}
              score={score}
              myVote={myVote}
              canVote={canVote}
              onChange={onVote}
              onError={onError}
            />
          )}
          {long && (
            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-expanded={open}
              className="relative rounded text-xs font-semibold text-[#7cc7e8] hover:underline after:absolute after:-inset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7cc7e8]/60"
            >
              {open ? "Show less" : "Read more"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function ReviewsSection({ reviews, user, onToast }) {
  const [sort, setSort] = useState("recent");
  const [overrides, setOverrides] = useState({});
  const overridesRef = useRef(overrides);
  overridesRef.current = overrides;

  // Votes belong to who is looking: start clean when the viewer changes.
  useEffect(() => {
    setOverrides({});
  }, [user?.id]);

  // The order is set when the list or the sort changes, not on every vote, so a
  // card never jumps away from under the pointer while someone votes.
  const ordered = useMemo(
    () =>
      sortReviews(
        reviews.map((review) => ({
          ...review,
          voteScore: votesOf(review, overridesRef.current).score,
        })),
        sort
      ),
    [reviews, sort]
  );

  return (
    <section id="reviews" className="scroll-mt-24">
      <div className="mb-3 flex items-center justify-between gap-3 border-b border-[#2a3645] pb-2">
        <h3 className="text-xs font-bold text-stone-400 uppercase tracking-widest">
          Reviews ({reviews.length})
        </h3>
        {reviews.length > 1 && <SortToggle value={sort} onChange={setSort} />}
      </div>

      {reviews.length === 0 ? (
        <div className="bg-[#131e2c]/50 border border-[#2a3645] rounded-xl p-5 text-center">
          <p className="text-stone-400 text-sm">No reviews yet</p>
          <p className="text-stone-400 text-xs mt-1">
            Be the first to rate this album.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {ordered.map((review) => {
            const { score, myVote } = votesOf(review, overrides);
            return (
              <ReviewCard
                key={review.id}
                review={review}
                score={score}
                myVote={myVote}
                canVote={Boolean(user) && user.id !== review.user?.id}
                onVote={(next) =>
                  setOverrides((prev) => ({ ...prev, [review.id]: next }))
                }
                onError={(message) =>
                  onToast && onToast({ message, type: "error" })
                }
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
