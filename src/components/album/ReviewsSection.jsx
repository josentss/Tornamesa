"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import Segmented from "@/components/Segmented";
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

// Long reviews fold to six lines. A link to #review-<id> opens that one open.
function ReviewBody({ reviewId, text }) {
  const [open, setOpen] = useState(
    () =>
      typeof window !== "undefined" &&
      window.location.hash === "#review-" + reviewId
  );
  const long = shouldCollapse(text);

  return (
    <div className="mt-1">
      <p
        className={
          "text-sm text-stone-300 leading-relaxed whitespace-pre-wrap break-words" +
          (long && !open ? " line-clamp-6" : "")
        }
      >
        {text}
      </p>
      {long && (
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="mt-1.5 rounded text-xs font-semibold text-[#7cc7e8] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7cc7e8]/60"
        >
          {open ? "Show less" : "Read more"}
        </button>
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
      <h3 className="text-xs font-bold text-stone-400 uppercase tracking-widest mb-4 sm:mb-5 pb-2 border-b border-[#2a3645]">
        Reviews ({reviews.length})
      </h3>

      {reviews.length === 0 ? (
        <div className="bg-[#131e2c]/50 border border-[#2a3645] rounded-xl p-6 sm:p-8 text-center">
          <p className="text-stone-400 text-sm">No reviews yet</p>
          <p className="text-stone-400 text-xs mt-1">
            Be the first to rate this album.
          </p>
        </div>
      ) : (
        <>
          {reviews.length > 1 && (
            <div className="mb-3 flex justify-end">
              <Segmented
                items={SORTS}
                value={sort}
                onChange={setSort}
                label="Sort reviews"
                className="min-w-[200px]"
              />
            </div>
          )}
          <div className="space-y-3 sm:space-y-4">
            {ordered.map((review) => {
              const { score, myVote } = votesOf(review, overrides);
              const hasText = Boolean(review.reviewText);
              const canVote = Boolean(user) && user.id !== review.user?.id;
              const date = formatReviewDate(review.createdAt);

              return (
                <div
                  key={review.id}
                  id={"review-" + review.id}
                  className="scroll-mt-24 bg-[#131e2c]/60 border border-[#2a3645] rounded-xl p-4 sm:p-5 hover:border-[#3d5068] transition-colors"
                >
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <Link
                      href={"/" + (review.user?.username || "")}
                      className="flex items-center gap-2.5 min-w-0 group"
                    >
                      <div className="w-8 h-8 rounded-full overflow-hidden bg-[#1f2b3a] border border-[#2a3645] flex-shrink-0">
                        {review.user?.avatarUrl ? (
                          <Image
                            src={review.user.avatarUrl}
                            alt={review.user.username || "User"}
                            width={32}
                            height={32}
                            sizes="32px"
                            className="object-cover w-full h-full"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs font-bold text-stone-400">
                            {(review.user?.username || "?").charAt(0).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-white group-hover:text-[#7cc7e8] transition-colors">
                          {review.user?.username || "User"}
                        </span>
                        {date && (
                          <time
                            dateTime={review.createdAt}
                            className="block text-xs text-stone-400"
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

                  {hasText && (
                    <ReviewBody reviewId={review.id} text={review.reviewText} />
                  )}

                  {hasText && (canVote || score !== 0) && (
                    <div className="mt-3">
                      <ReviewVote
                        reviewId={review.id}
                        score={score}
                        myVote={myVote}
                        canVote={canVote}
                        onChange={(next) =>
                          setOverrides((prev) => ({ ...prev, [review.id]: next }))
                        }
                        onError={(message) =>
                          onToast && onToast({ message, type: "error" })
                        }
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
