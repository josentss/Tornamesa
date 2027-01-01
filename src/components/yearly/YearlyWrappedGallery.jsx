"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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

const SLIDE = 0.5;

// One finished image in the share carousel.
function Slide({ card, label, story, theme, logo, selected, onSelect, draw }) {
  const ref = useRef(null);
  useEffect(() => {
    const ctx = ref.current.getContext("2d");
    ctx.setTransform(SLIDE, 0, 0, SLIDE, 0, 0);
    draw(ctx, { card, data: story.data, images: story.images, theme, logo });
  }, [card, story, theme, logo, draw]);
  return (
    <button type="button" onClick={onSelect} aria-label={label} aria-pressed={selected}
      className={"shrink-0 snap-center overflow-hidden rounded-xl border transition duration-300 " +
        (selected ? "border-[#7cc7e8]" : "scale-90 border-[#2a3645] opacity-45 hover:opacity-70") + focus}
      style={{ width: "var(--slide)" }}>
      <canvas ref={ref} width={STORY_WIDTH * SLIDE} height={STORY_HEIGHT * SLIDE} className="block h-auto w-full" />
    </button>
  );
}

const focus = " focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc7e8]";
const button = "rounded-lg border border-[#2a3645] px-3 py-2.5 text-sm font-semibold text-stone-200 hover:border-[#7cc7e8]/60 disabled:opacity-40" + focus;

const ICONS = {
  download: "M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5M4 20h16",
  share: "M12 15V3m0 0L7.5 7.5M12 3l4.5 4.5M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7",
  replay: "M4 4v6h6M4.5 10a8 8 0 1 1 .5 6",
  skip: "m5 5 8 7-8 7V5Zm13 0v14",
};

function Icon({ name }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name]} />
    </svg>
  );
}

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

// `deck` plays another set of cards (the comparison) in this same window.
export default function YearlyWrappedGallery({ username, year, onClose, onSeen, deck }) {
  const allCards = deck ? Object.entries(deck.cards) : CARDS;
  // Games answered in this visit, by card id.
  const [results, setResults] = useState({});
  const draw = deck?.draw || drawYearlyCard;
  const dialog = useRef(null);
  const closeButton = useRef(null);
  const canvas = useRef(null);
  const elapsed = useRef(0);
  const bar = useRef(null);
  const [index, setIndex] = useState(() => Math.max(0, allCards.findIndex(([id]) => id === deck?.start)));
  const [color, setColor] = useState("night");
  const [story, setStory] = useState(null);
  const [logo, setLogo] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [png, setPng] = useState(null);
  const [message, setMessage] = useState("");
  // Stories first; colors and sharing open once they end (or on "Skip").
  const [sharing, setSharing] = useState(false);
  // The carousel only offers a game's image once that game has been played.
  const shareable = allCards.filter(([id]) => !deck?.games?.[id] || results[id]);
  const cards = sharing ? shareable : allCards;
  const last = cards.length - 1;
  const [card, title] = cards[Math.min(index, last)];
  const asking = !sharing && !!deck?.games?.[card] && !results[card];
  const view = useMemo(() => (story && deck ? { ...story, data: { ...story.data, results } } : story), [story, deck, results]);
  const theme = YEARLY_THEMES[color];
  const ready = !!story && !!png && png.key === `${card}:${color}`;

  // Reaching the share screen means the story has been watched.
  useEffect(() => { if (sharing) onSeen?.(); }, [sharing, onSeen]);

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
      if (deck) {
        const loaded = await deck.load(signal);
        if (!signal.aborted) setStory(loaded);
        return;
      }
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
  }, [username, year, retry, deck]);

  useEffect(() => {
    let cancelled = false;
    loadYearlyLogo(theme).then((image) => { if (!cancelled) setLogo(image); });
    return () => { cancelled = true; };
  }, [theme]);

  const paint = useCallback((target, t, angle, live = false) => {
    if (!target || !view) return;
    draw(target.getContext("2d"),
      { card, data: view.data, images: view.images, theme, logo, t, angle, live });
  }, [view, card, theme, logo, draw]);

  const go = useCallback((next) => {
    elapsed.current = 0;
    setIndex(Math.max(0, Math.min(allCards.length - 1, next)));
    setMessage("");
  }, [allCards.length]);

  // Animation and auto-advance share one clock, which stops while paused.
  useEffect(() => {
    if (!story) return;
    // The share screen shows the finished images.
    if (reduced || sharing) { paint(canvas.current, 1, 0, true); return; }
    // A game waits for its answers: the clock does not run.
    if (asking) { paint(canvas.current, 1, 0, true); return; }
    let frame;
    let previous = null;
    const tick = (now) => {
      if (previous !== null && playing) elapsed.current += Math.min(100, now - previous);
      previous = now;
      const time = elapsed.current;
      // Moving between stories while paused shows each one complete.
      paint(canvas.current, !playing && time === 0 ? 1 : Math.min(1, time / ENTRANCE_MS), time * SPIN_PER_MS, true);
      if (bar.current) bar.current.style.width = `${Math.min(100, (time / SLIDE_MS) * 100)}%`;
      if (playing && time >= SLIDE_MS) {
        if (index < last) go(index + 1);
        else finish();
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [story, paint, playing, reduced, index, go, sharing, last, asking]);

  // The PNG is prepared ahead: sharing must start right on the tap (iOS).
  useEffect(() => {
    if (!story || !sharing) return;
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
  }, [story, paint, card, color, sharing]);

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
    const name = `tornamesa-${String(deck?.fileName || username).replace(/[^a-z0-9_-]/gi, "_")}-${year}-${card}-${color}.png`;
    try {
      if (preferShare && typeof navigator.share === "function") {
        const file = new File([png.blob], name, { type: "image/png" });
        if (navigator.canShare?.({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: deck?.title || `Tornamesa · ${year} Yearly Top` });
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

  // The carousel follows the selection, and the selection follows a swipe.
  const track = useRef(null);
  const settle = useRef(null);
  useEffect(() => {
    const slide = sharing && track.current?.children[index];
    if (!slide) return;
    track.current.scrollTo({ left: slide.offsetLeft - (track.current.clientWidth - slide.offsetWidth) / 2,
      behavior: reduced ? "auto" : "smooth" });
  }, [sharing, index, reduced]);
  useEffect(() => () => clearTimeout(settle.current), []);
  function handleScroll() {
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const node = track.current;
      if (!node) return;
      const middle = node.scrollLeft + node.clientWidth / 2;
      const distance = (child) => Math.abs(child.offsetLeft + child.offsetWidth / 2 - middle);
      const slides = Array.from(node.children);
      go(slides.indexOf(slides.reduce((a, b) => (distance(b) < distance(a) ? b : a))));
    }, 160);
  }

  // The share screen has its own, shorter list when a game was skipped.
  function finish() {
    go(0);
    setIndex(shareable.length - 1);
    setSharing(true);
  }

  function answered(outcome) {
    setResults((current) => ({ ...current, [card]: outcome }));
    elapsed.current = 0;
    setPlaying(!reduced);
  }

  function replay() {
    setSharing(false);
    setPlaying(!reduced);
    go(0);
  }

  function handleKeys(event) {
    if (event.key === "ArrowRight") { event.preventDefault(); go(index + 1); }
    else if (event.key === "ArrowLeft") { event.preventDefault(); go(index - 1); }
  }

  return (
    <dialog ref={dialog} aria-labelledby="wrapped-gallery-title" onKeyDown={handleKeys}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      className={(sharing ? "max-w-[min(1120px,100vw)] sm:max-w-[min(1120px,96vw)] " : "max-w-[500px] ") + "fixed inset-0 m-auto max-h-[100dvh] w-full overflow-y-auto border-0 bg-[#0a0f16] p-0 text-[#f0f9ff] backdrop:bg-black/85 sm:max-h-[95dvh] sm:rounded-xl sm:border sm:border-[#2a3645]"}>
      <div className={"flex min-h-[100dvh] flex-col justify-center gap-3 px-3 py-2 sm:min-h-0 sm:px-5 sm:py-4"}>
        <header className="flex shrink-0 items-center justify-between gap-2">
          <h2 id="wrapped-gallery-title" className="text-sm font-semibold">
            {sharing ? deck?.shareTitle || `Share your ${year}` : deck?.title || `${year} Liner Notes`}
          </h2>
          <div className="flex items-center gap-1">
            {story && !sharing && (
              <button type="button" onClick={finish}
                className={"flex h-9 items-center gap-2 rounded-full border border-[#2a3645] px-3 text-xs font-semibold text-stone-200 hover:border-[#7cc7e8]/60" + focus}>
                <Icon name="skip" /> Skip to share
              </button>
            )}
            {sharing && (
              <button type="button" onClick={replay}
                className={"flex h-9 items-center gap-2 rounded-full border border-[#2a3645] px-3 text-xs font-semibold text-stone-200 hover:border-[#7cc7e8]/60" + focus}>
                <Icon name="replay" /> Replay
              </button>
            )}
            {!reduced && !sharing && (
              <button type="button" onClick={() => setPlaying((value) => !value)}
                aria-label={playing ? "Pause" : "Play"} title={playing ? "Pause" : "Play"}
                className={"flex h-10 w-10 items-center justify-center rounded-full text-stone-300 hover:bg-white/10" + focus}>
                {playing ? <PauseIcon /> : <PlayIcon />}
              </button>
            )}
            <button ref={closeButton} type="button" onClick={onClose} aria-label={deck ? "Close comparison" : "Close Liner Notes"}
              className={"h-10 w-10 rounded-full text-xl text-stone-300 hover:bg-white/10" + focus}>×</button>
          </div>
        </header>

        {!sharing && (
          <div className="mx-auto flex w-full max-w-[360px] gap-1">
            {cards.map(([id, label], i) => (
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
        )}

        {!sharing && <div className="relative mx-auto aspect-[9/16] shrink-0 overflow-hidden rounded-xl border border-[#2a3645] bg-[#131e2c]"
          style={{ width: "min(100%, 360px, max(135px, calc((100dvh - 170px) * 0.5625)))" }}>
          <canvas ref={canvas} width={STORY_WIDTH} height={STORY_HEIGHT} role="img"
            aria-label={`${title} — ${year}`} className="h-full w-full" />
          {asking && story && (
            <div className="absolute inset-0 z-10 overflow-y-auto bg-[#0a0f16]">
              <deck.Game key={card} id={card} data={view.data} onDone={answered}
                onSkip={() => (index === last ? finish() : go(index + 1))} />
            </div>
          )}
          {story ? (!sharing && !asking && (
            <>
              <button type="button" aria-label="Previous story" disabled={index === 0}
                onClick={() => go(index - 1)} className={"absolute inset-y-0 left-0 w-1/3" + focus} />
              <button type="button" aria-label="Next story"
                onClick={() => (index === last ? finish() : go(index + 1))}
                className={"absolute inset-y-0 right-0 w-2/3" + focus} />
            </>
          )) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-5 text-center">
              {error ? (
                <>
                  <p role="alert" className="text-sm text-stone-300">{error}</p>
                  <button type="button" onClick={() => setRetry((n) => n + 1)} className={button}>Try again</button>
                </>
              ) : <p role="status" className="text-sm text-stone-400">{deck ? "Putting both years together…" : "Loading your year…"}</p>}
            </div>
          )}
        </div>}
        <p aria-live="polite" className="sr-only">{title} · {index + 1}/{cards.length}</p>

        {sharing && story && (
          <div className="flex min-w-0 flex-col gap-4" style={{ "--slide": "min(72vw, 420px, calc((100dvh - 290px) * 0.5625))" }}>
            <div className="relative">
              <div ref={track} onScroll={handleScroll} aria-label="All your stories"
                className="relative flex snap-x snap-mandatory items-center gap-3 overflow-x-auto py-1 [scrollbar-width:none]"
                style={{ paddingInline: "calc(50% - var(--slide) / 2)" }}>
                {cards.map(([id, label], i) => (
                  <Slide key={id} card={id} label={label} story={view} theme={theme} logo={logo}
                    selected={i === index} onSelect={() => go(i)} draw={draw} />
                ))}
              </div>
              {[[-1, "Previous image", "left-1", "‹"], [1, "Next image", "right-1", "›"]].map(([delta, label, side, arrow]) =>
                <button key={label} type="button" aria-label={label} onClick={() => go(index + delta)}
                  disabled={index + delta < 0 || index + delta > last}
                  className={"absolute top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-[#2a3645] bg-[#0a0f16]/90 text-2xl text-white hover:border-[#7cc7e8] disabled:opacity-0 sm:flex " + side + focus}>
                  {arrow}
                </button>)}
            </div>
            <div aria-hidden="true" className="flex justify-center gap-1.5">
              {cards.map(([id], i) => <span key={id}
                className={"h-1.5 rounded-full transition-all " + (i === index ? "w-6 bg-[#7cc7e8]" : "w-1.5 bg-[#2a3645]")} />)}
            </div>
            <div className="mx-auto grid w-full max-w-[860px] gap-3 lg:grid-cols-2 lg:items-center">
            <fieldset>
              <legend className="sr-only">Color for all images</legend>
              <div className="grid grid-cols-4 gap-1 rounded-xl border border-[#2a3645] p-1">
                {Object.entries(YEARLY_THEMES).map(([id, item]) => (
                  <button key={id} type="button" aria-label={`Use ${item.label} color`}
                    aria-pressed={color === id} onClick={() => setColor(id)}
                    className={"flex flex-col items-center gap-1 rounded-lg py-2 text-xs font-semibold " +
                      (color === id ? "bg-[#1f2b3a] text-white" : "text-stone-400 hover:text-white") + focus}>
                    <span aria-hidden="true" className="h-2 w-10 rounded-full" style={{ backgroundColor: item.accent }} />
                    {item.label}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="grid grid-cols-2 gap-2" aria-label="Yearly image actions">
              <button type="button" onClick={() => exportImage(false)} disabled={!ready}
                className={button + " flex items-center justify-center gap-2"}>
                <Icon name="download" /> Download PNG
              </button>
              <button type="button" onClick={() => exportImage(true)} disabled={!ready}
                className={"flex items-center justify-center gap-2 rounded-lg bg-[#7cc7e8] px-3 py-2.5 text-sm font-semibold text-[#0a0f16] hover:bg-[#9ddbf2] disabled:opacity-40" + focus}>
                <Icon name="share" /> Share image
              </button>
            </div>
            </div>
          </div>
        )}
        {message && <p role="status" aria-live="polite" className="text-center text-xs text-stone-400">{message}</p>}
      </div>
    </dialog>
  );
}
