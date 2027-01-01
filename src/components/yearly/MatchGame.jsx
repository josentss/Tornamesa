"use client";

import Image from "next/image";
import { useState } from "react";
import Face from "@/components/yearly/Face";
import { primaryButton } from "@/components/ui";

const TITLES = { guess: "Who played it more?", counts: "How many times?" };

// A game inside the stories. "guess": which of you played a shared record more.
// "counts": how often they played one of theirs.
export default function MatchGame({ id, data, rounds, onDone, onSkip }) {
  const [turn, setTurn] = useState(0);
  const [pick, setPick] = useState(null);
  const [hits, setHits] = useState([]);
  const [picks, setPicks] = useState([]);
  const album = rounds[turn];
  const guessing = id === "guess";
  const answer = guessing ? (album.yours > album.count ? "you" : "them") : album.count;
  const options = guessing ? ["you", "them"] : album.options;

  function choose(value) {
    if (pick !== null) return;
    setPick(value);
    setHits((current) => [...current, value === answer]);
    setPicks((current) => [...current, value]);
  }

  function next() {
    if (turn + 1 < rounds.length) {
      setPick(null);
      setTurn(turn + 1);
      return;
    }
    onDone({ score: hits.filter(Boolean).length, hits, picks, albums: rounds });
  }

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-3 px-4 py-4 text-center">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#7cc7e8]">{TITLES[id]}</p>
        <p className="text-xs text-stone-400">
          {guessing ? "A record you both played" : `From @${data.them}’s year`} · {turn + 1} of {rounds.length}
        </p>
      </div>
      {!guessing && <Face src={data.theirAvatar} name={data.them} className="w-10" />}
      <div key={album.albumId} className="relative aspect-square w-[min(50%,200px)] shrink-0 overflow-hidden rounded-lg bg-[#131e2c] motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95">
        {album.cover && <Image src={album.cover} alt="" fill sizes="200px" className="object-cover" />}
      </div>
      <div className="w-full">
        <p className="truncate text-sm font-semibold text-white">{album.title}</p>
        <p className="truncate text-xs text-stone-400">{album.artist}</p>
      </div>
      <div className="flex w-full gap-2">
        {options.map((value) => {
          const right = pick !== null && value === answer;
          return (
            <button key={value} type="button" onClick={() => choose(value)} aria-pressed={pick === value}
              className={"flex min-h-[64px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 text-sm font-semibold " +
                (right ? "border-[#7cc7e8] bg-[#1f3a4d] text-white" : pick === value ? "border-stone-400 text-white" : "border-[#2a3645] text-stone-200")}>
              {guessing ? <>
                <Face src={value === "you" ? data.yourAvatar : data.theirAvatar} name={value === "you" ? data.you : data.them} you={value === "you"} className="w-10" />
                <span className="w-full truncate text-xs">{value === "you" ? "You" : `@${data.them}`}</span>
                {pick !== null && <span className="text-base tabular-nums">{value === "you" ? album.yours : album.count}</span>}
              </> : <span className="text-xl tabular-nums">{value}</span>}
            </button>
          );
        })}
      </div>
      <p role="status" className="min-h-[20px] text-sm text-stone-300">
        {pick === null ? "" : pick === answer ? "You got it." : "Not this one."}
      </p>
      {pick === null
        ? <button type="button" onClick={onSkip} className="min-h-[44px] text-xs font-semibold text-stone-400 hover:text-white">Skip this game</button>
        : <button type="button" onClick={next} className={primaryButton + " w-full"}>{turn + 1 < rounds.length ? "Next" : "See my result"}</button>}
    </div>
  );
}
