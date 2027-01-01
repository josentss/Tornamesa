"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { drawMatchCard, loadMatchImages } from "@/lib/matchStory";
import { STORY_HEIGHT, STORY_WIDTH, loadYearlyLogo } from "@/lib/yearlyWrappedCanvas";
import { YEARLY_THEMES } from "@/lib/storyThemes.mjs";
import { primaryButton, secondaryButton } from "@/components/ui";

// Who played each shared record more? A few taps, then a result to send back.
export default function MatchGame({ match, rounds, onClose }) {
  const dialog = useRef(null);
  const [turn, setTurn] = useState(0);
  const [pick, setPick] = useState(null);
  const [score, setScore] = useState(0);
  const [png, setPng] = useState(null);
  const done = turn >= rounds.length;
  const album = rounds[Math.min(turn, rounds.length - 1)];
  const winner = album.yours > album.count ? "you" : "them";

  useEffect(() => { dialog.current?.showModal(); }, []);

  // The result image is prepared ahead: sharing must start right on the tap (iOS).
  useEffect(() => {
    if (!done) return;
    let cancelled = false;
    const theme = YEARLY_THEMES.night;
    Promise.all([loadMatchImages(match), loadYearlyLogo(theme)]).then(([images, logo]) => {
      const canvas = document.createElement("canvas");
      canvas.width = STORY_WIDTH;
      canvas.height = STORY_HEIGHT;
      drawMatchCard(canvas.getContext("2d"), { card: "score", data: { ...match, score, total: rounds.length }, images, theme, logo });
      canvas.toBlob((blob) => { if (!cancelled) setPng(blob); }, "image/png");
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [done, match, rounds.length, score]);

  function choose(value) {
    if (pick) return;
    setPick(value);
    if (value === winner) setScore((current) => current + 1);
  }

  function next() {
    setPick(null);
    setTurn((current) => current + 1);
  }

  async function share() {
    const name = `tornamesa-game-${match.year}.png`;
    const file = new File([png], name, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (error) {
        if (error?.name === "AbortError") return;
      }
    }
    const url = URL.createObjectURL(png);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  const option = (value, label, count) => {
    const right = pick && value === winner;
    return (
      <button type="button" onClick={() => choose(value)} aria-pressed={pick === value}
        className={"min-h-[64px] min-w-0 flex-1 rounded-xl border px-2 py-2 text-sm font-semibold " +
          (right ? "border-[#7cc7e8] bg-[#7cc7e8] text-[#0a0f16]" : pick === value ? "border-stone-400 text-white" : "border-[#2a3645] text-stone-200")}>
        <span className="block truncate">{label}</span>
        {pick && <span className="block text-lg tabular-nums">{count}</span>}
      </button>
    );
  };

  return (
    <dialog ref={dialog} onClose={onClose} aria-label="Who played it more?"
      className="m-auto w-[min(380px,calc(100vw-24px))] rounded-xl border border-[#2a3645] bg-[#0a0f16] p-4 text-center text-[#f0f9ff] backdrop:bg-black/85">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#7cc7e8]">Who played it more?</p>
        <button type="button" onClick={() => dialog.current?.close()} aria-label="Close game" className="h-11 w-11 text-xl text-stone-300">×</button>
      </div>
      {!done ? (
        <>
          <p className="text-xs text-stone-400">Record {turn + 1} of {rounds.length} · {score} right</p>
          <div key={album.albumId} className="relative mx-auto mt-3 aspect-square w-[min(240px,60vw)] overflow-hidden rounded-xl bg-[#131e2c] motion-safe:animate-in motion-safe:zoom-in-95 motion-safe:fade-in">
            {album.cover && <Image src={album.cover} alt="" fill sizes="240px" className="object-cover" />}
          </div>
          <p className="mt-3 truncate text-base font-semibold">{album.title}</p>
          <p className="truncate text-xs text-stone-400">{album.artist}</p>
          <div className="mt-4 flex gap-2">
            {option("you", "You", album.yours)}
            {option("them", `@${match.them}`, album.count)}
          </div>
          <p role="status" className="mt-3 min-h-[20px] text-sm text-stone-300">
            {pick ? (pick === winner ? "You got it." : "Not this one.") : ""}
          </p>
          <button type="button" onClick={next} disabled={!pick} className={primaryButton + " mt-2 w-full disabled:opacity-40"}>
            {turn === rounds.length - 1 ? "See my score" : "Next record"}
          </button>
        </>
      ) : (
        <>
          <p className="mt-4 text-6xl font-extrabold tabular-nums text-[#7cc7e8]">{score}/{rounds.length}</p>
          <p className="mt-2 text-sm text-stone-300">You know @{match.them}’s year.</p>
          <div className="mt-5 flex gap-2">
            <button type="button" onClick={share} disabled={!png} className={primaryButton + " flex-1 disabled:opacity-40"}>Share result</button>
            <button type="button" onClick={() => dialog.current?.close()} className={secondaryButton}>Done</button>
          </div>
        </>
      )}
    </dialog>
  );
}
