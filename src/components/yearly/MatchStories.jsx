"use client";

import { useEffect, useRef, useState } from "react";
import { drawMatchCard, loadMatchImages, STORY_HEIGHT, STORY_WIDTH } from "@/lib/matchStory";
import { matchCards } from "@/lib/yearMatch";
import { primaryButton, secondaryButton } from "@/components/ui";

const SECONDS = 6;

export default function MatchStories({ match, onClose }) {
  const dialog = useRef(null);
  const canvas = useRef(null);
  const [images, setImages] = useState(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [png, setPng] = useState(null);
  const cards = matchCards(match);
  const card = cards[index];

  useEffect(() => {
    dialog.current?.showModal();
    setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    let cancelled = false;
    loadMatchImages(match).then((loaded) => { if (!cancelled) setImages(loaded); });
    return () => { cancelled = true; };
  }, [match]);

  // The PNG is prepared ahead: sharing must start right on the tap (iOS).
  useEffect(() => {
    if (!images) return;
    let cancelled = false;
    setPng(null);
    drawMatchCard(canvas.current.getContext("2d"), { card, match, images });
    try {
      canvas.current.toBlob((blob) => { if (!cancelled) setPng(blob); }, "image/png");
    } catch {
      // A blocked cover leaves the story visible, only without export.
    }
    return () => { cancelled = true; };
  }, [images, card, match]);

  useEffect(() => {
    if (!playing || !images || index >= cards.length - 1) return;
    const timer = setTimeout(() => setIndex(index + 1), SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [playing, images, index, cards.length]);

  function go(step) {
    setPlaying(false);
    setIndex((current) => Math.max(0, Math.min(cards.length - 1, current + step)));
  }

  async function share() {
    setPlaying(false);
    const name = `tornamesa-match-${match.year}-${card}.png`;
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

  return (
    <dialog ref={dialog} onClose={onClose} aria-label={`Your ${match.year} next to @${match.them}`}
      onKeyDown={(event) => { if (event.key === "ArrowRight") go(1); if (event.key === "ArrowLeft") go(-1); }}
      className="m-auto max-h-[100dvh] w-fit max-w-[100vw] bg-transparent p-3 text-[#f0f9ff] backdrop:bg-black/85">
      <div className="mx-auto flex w-fit flex-col gap-3">
        <div aria-hidden="true" className="flex gap-1">
          {cards.map((name, i) => <span key={name} className={"h-1 flex-1 rounded-full " + (i <= index ? "bg-[#7cc7e8]" : "bg-[#2a3645]")} />)}
        </div>
        <div className="relative">
          <canvas ref={canvas} width={STORY_WIDTH} height={STORY_HEIGHT} role="img"
            aria-label={`Comparison ${index + 1} of ${cards.length}: ${match.records.length} records in common`}
            className="block h-[min(72dvh,640px)] max-w-[calc(100vw-24px)] rounded-xl bg-[#0a0f16] object-contain" />
          <button type="button" aria-label="Previous" onClick={() => go(-1)} className="absolute inset-y-0 left-0 w-1/3" />
          <button type="button" aria-label="Next" onClick={() => go(1)} className="absolute inset-y-0 right-0 w-2/3" />
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={share} disabled={!png} className={primaryButton + " flex-1 disabled:opacity-50"}>Share image</button>
          <button type="button" onClick={() => dialog.current?.close()} className={secondaryButton}>Close</button>
        </div>
      </div>
    </dialog>
  );
}
