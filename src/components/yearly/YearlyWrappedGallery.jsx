"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { YEARLY_CARDS, YEARLY_THEMES } from "@/lib/storyThemes.mjs";
import {
  STORY_HEIGHT, STORY_WIDTH, drawYearlyCard, loadYearlyImages, loadYearlyLogo,
} from "@/lib/yearlyWrappedCanvas";

const CARDS = Object.entries(YEARLY_CARDS);
const ENTRANCE_MS = 1600;
const SLIDE_MS = 6000;
// One turn of the record every 4 seconds.
const SPIN_PER_MS = (Math.PI * 2) / 4000;

const focus = " focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc7e8]";
const button = "rounded-lg border border-[#2a3645] px-3 py-2.5 text-sm font-semibold text-stone-200 hover:border-[#7cc7e8]/60 disabled:opacity-40" + focus;

function PlayIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 512 512" className="h-4 w-4">
      <path fill="currentColor" d="M133 440a35.37 35.37 0 0 1-17.5-4.67c-12-6.8-19.46-20-19.46-34.33V111c0-14.37 7.46-27.53 19.46-34.33a35.13 35.13 0 0 1 35.77.45l247.85 148.36a36 36 0 0 1 0 61l-247.89 148.4A35.5 35.5 0 0 1 133 440" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-5 w-5">
      <path fill="currentColor" fillRule="evenodd" clipRule="evenodd" d="M5 3a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1zm5 0a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1z" />
    </svg>
  );
}

export default function YearlyWrappedGallery({ username, year, onClose }) {
  const dialog = useRef(null);
  const closeButton = useRef(null);
  const canvas = useRef(null);
  const elapsed = useRef(0);
  const bar = useRef(null);
  const [index, setIndex] = useState(0);
  const [color, setColor] = useState("night");
  const [story, setStory] = useState(null);
  const [logo, setLogo] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [png, setPng] = useState(null);
  const [message, setMessage] = useState("");
  const [card, title] = CARDS[index];
  const theme = YEARLY_THEMES[color];
  const ready = !!story && !!png && png.key === `${card}:${color}`;

  useEffect(() => {
    const node = dialog.current;
    const opener = document.activeElement;
    const originalOverflow = document.body.style.overflow;
    node.showModal();
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(query.matches);
    setPlaying(!query.matches);
    return () => {
      node.close();
      document.body.style.overflow = originalOverflow;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  // One request for the whole year. Missing artist photos arrive afterwards
  // and never delay the first story.
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setError("");
    (async () => {
      const data = await api.getYearlyWrapped(username, { year, signal });
      const images = await loadYearlyImages(data);
      if (signal.aborted) return;
      setStory({ data, images });
      if (!data.artists.some((artist) => !artist.photo)) return;
      try {
        const full = await api.getYearlyWrapped(username, { year, fetchPhotos: true, signal });
        const more = await loadYearlyImages(full);
        if (!signal.aborted) setStory({ data: full, images: more });
      } catch {
        // The initials stay; photos are optional.
      }
    })().catch((err) => {
      if (!signal.aborted) setError(err?.message || "Could not load your year");
    });
    return () => controller.abort();
  }, [username, year, retry]);

  useEffect(() => {
    let cancelled = false;
    loadYearlyLogo(theme).then((image) => { if (!cancelled) setLogo(image); });
    return () => { cancelled = true; };
  }, [theme]);

  const paint = useCallback((target, t, angle) => {
    if (!target || !story) return;
    drawYearlyCard(target.getContext("2d"),
      { card, data: story.data, images: story.images, theme, logo, t, angle });
  }, [story, card, theme, logo]);

  const go = useCallback((next) => {
    elapsed.current = 0;
    setIndex(Math.max(0, Math.min(CARDS.length - 1, next)));
    setMessage("");
  }, []);

  // Animation and auto-advance share one clock, which stops while paused.
  useEffect(() => {
    if (!story) return;
    if (reduced) { paint(canvas.current, 1, 0); return; }
    let frame;
    let previous = null;
    const tick = (now) => {
      if (previous !== null && playing) elapsed.current += Math.min(100, now - previous);
      previous = now;
      const time = elapsed.current;
      paint(canvas.current, Math.min(1, time / ENTRANCE_MS), time * SPIN_PER_MS);
      if (bar.current) bar.current.style.width = `${Math.min(100, (time / SLIDE_MS) * 100)}%`;
      if (playing && time >= SLIDE_MS && index < CARDS.length - 1) { go(index + 1); return; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [story, paint, playing, reduced, index, go]);

  // The PNG is prepared ahead: sharing must start right on the tap (iOS).
  useEffect(() => {
    if (!story) return;
    let cancelled = false;
    setPng(null);
    const offscreen = document.createElement("canvas");
    offscreen.width = STORY_WIDTH;
    offscreen.height = STORY_HEIGHT;
    try {
      paint(offscreen, 1, 0);
      offscreen.toBlob((blob) => {
        if (cancelled) return;
        if (blob) setPng({ key: `${card}:${color}`, blob });
        else setMessage("This browser could not create the image");
      }, "image/png");
    } catch {
      setMessage("This browser could not create the image");
    }
    return () => { cancelled = true; };
  }, [story, paint, card, color]);

  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  async function exportImage(preferShare) {
    if (!ready) return;
    setPlaying(false);
    setMessage("");
    const name = `tornamesa-${String(username).replace(/[^a-z0-9_-]/gi, "_")}-${year}-${card}-${color}.png`;
    try {
      if (preferShare && typeof navigator.share === "function") {
        const file = new File([png.blob], name, { type: "image/png" });
        if (navigator.canShare?.({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: `Tornamesa · ${year} Yearly Top` });
            setMessage("Image shared");
            return;
          } catch (shareError) {
            if (shareError?.name === "AbortError") return;
          }
        }
      }
      // Native file sharing is not available in every browser.
      download(png.blob, name);
      setMessage(preferShare ? "Image downloaded" : "PNG downloaded");
    } catch {
      setMessage("Could not share or download the image");
    }
  }

  function handleKeys(event) {
    if (event.key === "ArrowRight") { event.preventDefault(); go(index + 1); }
    else if (event.key === "ArrowLeft") { event.preventDefault(); go(index - 1); }
  }

  return (
    <dialog ref={dialog} aria-labelledby="wrapped-gallery-title" onKeyDown={handleKeys}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="fixed inset-0 m-auto max-h-[100dvh] w-full max-w-[500px] overflow-y-auto border-0 bg-[#0a0f16] p-0 text-[#f0f9ff] backdrop:bg-black/85 sm:max-h-[95dvh] sm:rounded-xl sm:border sm:border-[#2a3645]">
      <div className="flex min-h-[100dvh] flex-col justify-center gap-2 px-3 py-2 sm:min-h-0 sm:px-4 sm:py-3">
        <header className="flex shrink-0 items-center justify-between gap-2">
          <h2 id="wrapped-gallery-title" className="text-sm font-semibold">Your {year} Wrapped</h2>
          <div className="flex items-center gap-1">
            {!reduced && (
              <button type="button" onClick={() => setPlaying((value) => !value)}
                aria-label={playing ? "Pause" : "Play"} title={playing ? "Pause" : "Play"}
                className={"flex h-10 w-10 items-center justify-center rounded-full text-stone-300 hover:bg-white/10" + focus}>
                {playing ? <PauseIcon /> : <PlayIcon />}
              </button>
            )}
            <button ref={closeButton} type="button" onClick={onClose} aria-label="Close Wrapped"
              className={"h-10 w-10 rounded-full text-xl text-stone-300 hover:bg-white/10" + focus}>×</button>
          </div>
        </header>

        <div className="mx-auto flex w-full max-w-[360px] gap-1">
          {CARDS.map(([id, label], i) => (
            <button key={id} type="button" aria-label={label} aria-current={i === index ? "true" : undefined}
              onClick={() => go(i)} className={"flex h-6 flex-1 items-center" + focus}>
              <span className="block h-1 w-full overflow-hidden rounded-full bg-[#2a3645]">
                {/* A new element per state: the animation writes its width directly. */}
                <span key={i < index ? "done" : i === index ? "now" : "next"}
                  ref={i === index ? bar : undefined} className="block h-full bg-[#f0f9ff]"
                  style={{ width: i < index || (i === index && reduced) ? "100%" : "0%" }} />
              </span>
            </button>
          ))}
        </div>

        <div className="relative mx-auto aspect-[9/16] overflow-hidden rounded-xl border border-[#2a3645] bg-[#131e2c]"
          style={{ width: "min(100%, 360px, max(135px, calc((100dvh - 290px) * 0.5625)))" }}>
          <canvas ref={canvas} width={STORY_WIDTH} height={STORY_HEIGHT} role="img"
            aria-label={`${title} — ${year}`} className="h-full w-full" />
          {story ? (
            <>
              <button type="button" aria-label="Previous story" disabled={index === 0}
                onClick={() => go(index - 1)} className={"absolute inset-y-0 left-0 w-1/3" + focus} />
              <button type="button" aria-label="Next story" disabled={index === CARDS.length - 1}
                onClick={() => go(index + 1)} className={"absolute inset-y-0 right-0 w-2/3" + focus} />
            </>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-5 text-center">
              {error ? (
                <>
                  <p role="alert" className="text-sm text-stone-300">{error}</p>
                  <button type="button" onClick={() => setRetry((n) => n + 1)} className={button}>Try again</button>
                </>
              ) : <p role="status" className="text-sm text-stone-400">Loading your year…</p>}
            </div>
          )}
        </div>
        <p aria-live="polite" className="text-center text-xs font-medium text-stone-300">{title} · {index + 1}/{CARDS.length}</p>

        <fieldset className="shrink-0 text-center">
          <legend className="sr-only">Color</legend>
          <div className="flex justify-center gap-2">
            {Object.entries(YEARLY_THEMES).map(([id, item]) => (
              <button key={id} type="button" aria-label={`Use ${item.label} color`} title={item.label}
                aria-pressed={color === id} onClick={() => setColor(id)}
                className={"flex h-10 w-10 items-center justify-center rounded-full border-2 " +
                  (color === id ? "border-white" : "border-[#3a4c60]") + focus}
                style={{ backgroundColor: item.bg }}>
                <span aria-hidden="true" className="h-5 w-5 rounded-full" style={{ backgroundColor: item.accent }} />
              </button>
            ))}
          </div>
        </fieldset>
        <div className="grid shrink-0 grid-cols-2 gap-2" aria-label="Yearly image actions">
          <button type="button" onClick={() => exportImage(false)} disabled={!ready} className={button}>Download PNG</button>
          <button type="button" onClick={() => exportImage(true)} disabled={!ready}
            className={"rounded-lg bg-[#7cc7e8] px-3 py-2.5 text-sm font-semibold text-[#0a0f16] hover:bg-[#9ddbf2] disabled:opacity-40" + focus}>
            Share image
          </button>
        </div>
        {message && <p role="status" aria-live="polite" className="text-center text-xs text-stone-400">{message}</p>}
      </div>
    </dialog>
  );
}
