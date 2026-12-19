"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import ReviewVote from "@/components/album/ReviewVote";
import AlbumDialog from "@/components/album/AlbumDialog";
import { averageAlbumRating } from "@/lib/albumPresentation.mjs";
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

function ReviewIdentity({ review, stacked = false }) {
  const date = formatReviewDate(review.createdAt);
  return (
    <div className="flex flex-1 min-w-0 items-center justify-between gap-2">
      <Link href={"/" + (review.user?.username || "")} className="flex items-center gap-2.5 min-w-0 group">
        <div className={`rounded-full overflow-hidden bg-[#1f2b3a] border border-[#2a3645] shrink-0 ${stacked ? "w-9 h-9" : "w-8 h-8 md:w-9 md:h-9"}`}>
          {review.user?.avatarUrl ? (
            <Image src={review.user.avatarUrl} alt="" width={36} height={36} sizes="36px" className="object-cover w-full h-full" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-sm font-bold text-[#7cc7e8]">{(review.user?.username || "?").charAt(0).toUpperCase()}</div>
          )}
        </div>
        <span className={`flex min-w-0 gap-x-2 gap-y-0.5 ${stacked ? "flex-col items-start" : "flex-wrap items-baseline"}`}>
          <span className={`font-semibold text-[#f0f9ff] group-hover:text-[#7cc7e8] break-words [overflow-wrap:anywhere] ${stacked ? "text-base" : "text-sm md:text-base"}`}>{review.user?.username || "User"}</span>
          {date && <time dateTime={review.createdAt} className={`text-stone-400 whitespace-nowrap ${stacked ? "text-sm" : "text-xs md:text-sm"}`}>{date}</time>}
        </span>
      </Link>
      <span className={`text-yellow-400 font-semibold shrink-0 tabular-nums ${stacked ? "text-base" : "text-sm md:text-base"}`}>★ {review.rating}/10</span>
    </div>
  );
}

// Always keep the feed compact. Detect actual clipping as well as the long
// text threshold so a narrow mobile card never hides content without a link.
function ReviewCard({ review, score, myVote, canVote, onVote, onError }) {
  const text = typeof review.reviewText === "string" ? review.reviewText.trim() : "";
  const [open, setOpen] = useState(false);
  const [clipped, setClipped] = useState(shouldCollapse(text));
  const [notice, setNotice] = useState("");
  const previewRef = useRef(null);
  const openedFromHash = useRef(false);
  const [voting, setVoting] = useState(false);
  const showVote = Boolean(text) && (canVote || score !== 0);
  useEffect(() => {
    const node = previewRef.current;
    if (!node) return;
    const measure = () => {
      const long = node.scrollHeight > node.clientHeight + 1 || shouldCollapse(text);
      setClipped(long);
      if (long && !openedFromHash.current && window.location.hash === "#review-" + review.id) {
        openedFromHash.current = true;
        setOpen(true);
      }
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [text, review.id]);

  const vote = (errorHandler) => (
    <ReviewVote reviewId={review.id} score={score} myVote={myVote} canVote={canVote}
      onChange={onVote} onError={errorHandler} pendingExternal={voting} onPendingChange={setVoting} />
  );
  return (
    <article id={"review-" + review.id} className="scroll-mt-24 border-b border-[#2a3645] py-2.5 md:py-3 min-w-0">
      <ReviewIdentity review={review} />
      {text && <p ref={previewRef} className="mt-2 md:mt-3 text-sm md:text-base text-stone-300 leading-normal md:leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] line-clamp-2">{text}</p>}
      {(showVote || (text && clipped)) && (
        <div className="mt-1.5 md:mt-3 flex items-center justify-between gap-3">
          {showVote ? vote(onError) : <span />}
          {text && clipped && <button type="button" onClick={() => { setNotice(""); setOpen(true); }}
            aria-haspopup="dialog" aria-expanded={open} className="min-h-[44px] text-sm font-semibold text-[#7cc7e8] hover:underline focus-visible:outline focus-visible:outline-[#7cc7e8]">
            Read more
          </button>}
        </div>
      )}
      {open && (
        <AlbumDialog title="Full review" wide onClose={() => setOpen(false)} heading={<ReviewIdentity review={review} stacked />}>
          <div className="pt-1">
            <p className="text-base leading-relaxed text-stone-200 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{text}</p>
            <div className="mt-4 pt-3 border-t border-[#2a3645] flex items-center justify-between gap-3">
              {showVote ? vote(setNotice) : <span />}
              <span className="hidden md:inline text-sm text-stone-400">Esc to close</span>
            </div>
            {notice && <p role="alert" className="text-red-300 text-sm mt-2">{notice}</p>}
          </div>
        </AlbumDialog>
      )}
    </article>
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
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-[#2a3645] pb-3 md:pb-2">
        <h2 className="text-xl md:text-2xl font-bold">Reviews ({reviews.length})</h2>
        {averageAlbumRating(reviews) && <span className="text-sm text-stone-400 tabular-nums whitespace-nowrap">★ {averageAlbumRating(reviews)} average</span>}
      </div>
      {reviews.length > 1 && <div className="flex justify-end py-2 md:py-1"><SortToggle value={sort} onChange={setSort} /></div>}

      {reviews.length === 0 ? (
        <div className="border-b border-[#2a3645] py-5 text-center">
          <p className="text-stone-400 text-sm">No reviews yet</p>
          <p className="text-stone-400 text-xs mt-1">
            Be the first to rate this album.
          </p>
        </div>
      ) : (
        <div className="min-w-0">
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
