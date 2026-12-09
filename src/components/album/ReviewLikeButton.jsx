"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

function ThumbIcon({ filled }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 10v12" />
      <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
    </svg>
  );
}

// "Helpful" mark on a review: one icon and a count, no extra labels.
// Pressing it again removes the mark. The count moves at once and rolls back
// if the server refuses. Where marking isn't possible (logged out, or the
// viewer's own review) it shows the count alone, and nothing at zero.
export default function ReviewLikeButton({
  reviewId,
  count = 0,
  liked = false,
  canLike = false,
  onError,
}) {
  const [state, setState] = useState({ count, liked });
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setState({ count, liked });
  }, [count, liked]);

  if (!canLike) {
    if (state.count < 1) return null;
    return (
      <span
        className="inline-flex items-center gap-1.5 text-xs text-stone-400 tabular-nums"
        title="Helpful"
        aria-label={state.count + " marked this review as helpful"}
      >
        <ThumbIcon filled={false} />
        {state.count}
      </span>
    );
  }

  const toggle = async () => {
    if (pending) return;
    const previous = state;
    setState({
      liked: !previous.liked,
      count: Math.max(0, previous.count + (previous.liked ? -1 : 1)),
    });
    setPending(true);
    try {
      const result = previous.liked
        ? await api.unlikeReview(reviewId)
        : await api.likeReview(reviewId);
      setState({ liked: result.liked, count: result.likeCount });
    } catch (err) {
      setState(previous);
      if (onError) onError(err.message || "Could not update this review");
    } finally {
      setPending(false);
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-pressed={state.liked}
      aria-label={state.liked ? "Remove helpful mark" : "Mark review as helpful"}
      title={state.liked ? "Remove helpful mark" : "Helpful"}
      className={
        "inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7cc7e8]/60 disabled:opacity-60 " +
        (state.liked
          ? "border-[#7cc7e8]/50 bg-[#7cc7e8]/10 text-[#7cc7e8]"
          : "border-[#2a3645] text-stone-400 hover:border-[#3d5068] hover:text-[#f0f9ff]")
      }
    >
      <ThumbIcon filled={state.liked} />
      {state.count > 0 && state.count}
    </button>
  );
}
