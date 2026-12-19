"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { applyVote, formatScore, nextVote } from "@/lib/reviewVotes.mjs";

function Chevron({ direction }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={direction === "up" ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} />
    </svg>
  );
}

// 36px to look at, 44px to tap: the pseudo-element adds 4px of hit area per side.
const arrow =
  "relative flex h-9 w-9 items-center justify-center rounded-lg transition-colors after:absolute after:-inset-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7cc7e8]/60 disabled:opacity-60";

// Up and down arrows around one net score. The parent owns the numbers, so the
// order and the totals stay in one place. Pressing an arrow again clears the
// vote. The change shows at once and is undone if the server refuses.
export default function ReviewVote({
  reviewId,
  score,
  myVote,
  canVote,
  onChange,
  onError,
  pendingExternal = false,
  onPendingChange,
}) {
  const [localPending, setPending] = useState(false);
  const pending = localPending || pendingExternal;

  // Logged out, or your own review: the score alone, and nothing at zero.
  if (!canVote) {
    if (!score) return null;
    return (
      <span
        className="text-xs font-semibold tabular-nums text-stone-400"
        title="Score"
        aria-label={"Score " + formatScore(score)}
      >
        {formatScore(score)}
      </span>
    );
  }

  const press = async (pressed) => {
    if (pending) return;
    const target = nextVote(myVote, pressed);
    const previous = { score, myVote };
    onChange(applyVote(previous, target));
    setPending(true);
    onPendingChange?.(true);
    try {
      const result = await api.voteReview(reviewId, target);
      onChange({ score: result.score, myVote: result.myVote });
    } catch (err) {
      onChange(previous);
      if (onError) onError(err.message || "Could not save your vote");
    } finally {
      setPending(false);
      onPendingChange?.(false);
    }
  };

  const scoreColor =
    myVote === 1 ? "text-[#7cc7e8]" : myVote === -1 ? "text-[#d99a9a]" : "text-stone-300";

  return (
    <div
      role="group"
      aria-label="Review score"
      className="inline-flex items-center rounded-lg border border-[#2a3645]"
    >
      <button
        type="button"
        onClick={() => press(1)}
        disabled={pending}
        aria-pressed={myVote === 1}
        aria-label="Upvote review"
        className={
          arrow +
          (myVote === 1 ? " text-[#7cc7e8]" : " text-stone-400 hover:text-[#f0f9ff]")
        }
      >
        <Chevron direction="up" />
      </button>
      <span
        className={"min-w-[2rem] px-1 text-center text-xs font-semibold tabular-nums " + scoreColor}
        aria-live="polite"
      >
        {formatScore(score)}
      </span>
      <button
        type="button"
        onClick={() => press(-1)}
        disabled={pending}
        aria-pressed={myVote === -1}
        aria-label="Downvote review"
        className={
          arrow +
          (myVote === -1 ? " text-[#d99a9a]" : " text-stone-400 hover:text-[#f0f9ff]")
        }
      >
        <Chevron direction="down" />
      </button>
    </div>
  );
}
