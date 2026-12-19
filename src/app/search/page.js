"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import Link from "next/link";
import Image from "next/image";
import { Header, Footer } from "@/components/shared";
import ArtistLinks from "@/components/ArtistLinks";
import ArtistResults from "@/components/artist/ArtistResults";
import { createLiveSearch, initialSearch, readSearchSnapshot, saveSearchSnapshot } from "@/lib/liveSearch.mjs";

const TYPE_FILTERS = [
  { id: "all", label: "All" },
  { id: "album", label: "Albums" },
  { id: "single", label: "Singles / EPs", compactLabel: "Singles/EPs" },
  { id: "compilation", label: "Compilations", compactLabel: "Comp." },
  { id: "artist", label: "Artists" },
];

const TYPE_LABEL = {
  album: "Album",
  single: "Single / EP",
  compilation: "Compilation",
};

function AlbumCard({ album }) {
  const [broken, setBroken] = useState(false);
  const metadata = [
    album.releaseDate && album.releaseDate !== "N/A" ? album.releaseDate : null,
    TYPE_LABEL[album.albumType],
  ].filter(Boolean).join(" · ");
  return (
    <article className="min-w-0">
      <Link href={`/album/${album.id}`} prefetch={false}
        className="group block min-w-0 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7cc7e8] focus-visible:outline-offset-2">
        <div className="aspect-square bg-[#131e2c] border border-[#2a3645] rounded-lg overflow-hidden mb-2 transition-colors group-hover:border-[#7cc7e8]/60">
          {album.coverUrl && !broken ? (
            <Image src={album.coverUrl} alt="" width={300} height={300}
              sizes="(max-width: 639px) 50vw, (max-width: 767px) 33vw, (max-width: 1023px) 25vw, 200px"
              onError={() => setBroken(true)} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-stone-400 text-xs">No cover</div>
          )}
        </div>
        <p className="text-sm font-semibold text-[#f0f9ff] leading-snug break-words [overflow-wrap:anywhere] group-hover:text-[#7cc7e8] transition-colors">
          {album.title || "Unknown album"}
        </p>
      </Link>
      <p className="text-xs text-stone-400 mt-1 leading-relaxed break-words [overflow-wrap:anywhere]">
        <ArtistLinks album={album} />
      </p>
      {metadata && <p className="text-xs text-stone-400 mt-0.5 leading-relaxed break-words">{metadata}</p>}
    </article>
  );
}

const GRID = "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-3 gap-y-6 sm:gap-x-4 sm:gap-y-8 min-w-0";

export default function SearchPage() {
  const { user } = useAuth();
  const [input, setInput] = useState("");
  const [view, setView] = useState(initialSearch);
  const controller = useRef(null);
  const latest = useRef(view);
  const restoreScroll = useRef(null);
  const inputRef = useRef(null);
  const composing = useRef(false);

  const save = (state = latest.current, scrollY = window.scrollY) => {
    try { saveSearchSnapshot(window.sessionStorage, state, scrollY); } catch { /* optional */ }
  };

  useEffect(() => {
    const search = createLiveSearch({
      searchAlbums: api.searchAlbums,
      searchArtists: api.searchArtists,
      onState: (next) => {
        latest.current = next;
        setView(next);
        if (next.complete || next.query.trim().length < 2) save(next);
      },
    });
    controller.current = search;
    let cached = null;
    try { cached = readSearchSnapshot(window.sessionStorage); } catch { /* optional */ }
    if (cached) {
      setInput(cached.query);
      restoreScroll.current = cached.scrollY;
      search.restore(cached);
      if (!cached.complete) search.change(cached.query, cached.filter, { keepResults: true });
    } else if (window.matchMedia("(pointer: fine)").matches) {
      inputRef.current?.focus({ preventScroll: true });
    }
    const onPageHide = () => save();
    window.addEventListener("pagehide", onPageHide);
    return () => {
      search.dispose();
      controller.current = null;
      window.removeEventListener("pagehide", onPageHide);
    };
  }, []);

  useEffect(() => {
    if (restoreScroll.current == null || !view.query) return;
    const top = restoreScroll.current;
    const frame = requestAnimationFrame(() => {
      restoreScroll.current = null;
      window.scrollTo({ top, behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [view.query, view.results.length, view.artists.length]);

  function handleChange(value) {
    setInput(value);
    if (!composing.current) controller.current?.change(value, view.filter);
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (!composing.current) controller.current?.change(input, view.filter, { immediate: true });
  }

  function clearSearch() {
    handleChange("");
    inputRef.current?.focus({ preventScroll: true });
  }

  function handleFilterChange(filter) {
    if (filter !== view.filter) controller.current?.change(input, filter);
  }

  // Capture before Next navigates/scrolls away, including linked artist credits.
  function rememberBeforeNavigation(event) {
    if (event.target.closest?.("a[href]")) save();
  }

  const { filter, artists, results, pending, complete, error } = view;
  const showArtists = filter === "all" || filter === "artist";
  const showReleases = filter !== "artist";
  const visibleArtists = showArtists ? artists : [];
  const visibleResults = showReleases ? results : [];
  const hasResults = visibleArtists.length > 0 || visibleResults.length > 0;

  return (
    <div className="flex flex-col min-h-screen bg-[#0a0f16] min-w-0">
      <Header user={user} />

      <main className="flex-1 w-full min-w-0 max-w-5xl mx-auto px-4 md:px-6 pt-6 sm:pt-9 pb-10"
        onClickCapture={rememberBeforeNavigation}>
        <div className="w-full min-w-0 max-w-xl mx-auto mb-7 sm:mb-9">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#f0f9ff] mb-4 text-center">Search</h1>

          <form role="search" onSubmit={handleSubmit}
            className="flex w-full min-w-0 items-center gap-2 rounded-[10px] border border-[#2a3645] bg-[#131e2c] px-3 focus-within:border-[#7cc7e8] transition-colors">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="w-5 h-5 shrink-0 text-stone-400" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4 4" />
            </svg>
            <input ref={inputRef} type="search" aria-label="Search albums and artists"
              value={input} onChange={(event) => handleChange(event.target.value)}
              onCompositionStart={() => { composing.current = true; }}
              onCompositionEnd={(event) => { composing.current = false; handleChange(event.currentTarget.value); }}
              placeholder="Album or artist..." autoComplete="off" enterKeyHint="search"
              className="flex-1 w-0 min-w-0 min-h-[48px] bg-transparent border-0 rounded-none px-0 py-3 text-base text-[#f0f9ff] placeholder:text-stone-400 focus:outline-none [&::-webkit-search-cancel-button]:appearance-none" />
            {input && (
              <button type="button" aria-label="Clear search" onClick={clearSearch}
                className="inline-flex shrink-0 h-11 w-11 items-center justify-center rounded-[10px] text-stone-400 hover:text-[#f0f9ff] focus-visible:outline focus-visible:outline-[#7cc7e8]">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <path d="m6 6 12 12M18 6 6 18" />
                </svg>
              </button>
            )}
          </form>

          {/* All five filters fit in one row from 320px. Only exceptionally narrow screens scroll within this rail. */}
          <div className="mt-3 min-w-0 overflow-x-auto scrollbar-none p-0.5 -mx-0.5">
            <div role="group" aria-label="Filter results by type"
              className="grid min-w-[274px] grid-cols-[minmax(44px,0.8fr)_minmax(48px,1fr)_minmax(70px,1.45fr)_minmax(48px,1fr)_minmax(48px,1fr)] min-[360px]:grid-cols-[minmax(44px,0.8fr)_minmax(48px,1fr)_minmax(73px,1.4fr)_minmax(80px,1.5fr)_minmax(48px,1fr)] gap-1 min-[480px]:flex min-[480px]:flex-nowrap min-[480px]:justify-center min-[480px]:gap-2">
              {TYPE_FILTERS.map((item) => {
                const active = filter === item.id;
                return (
                  <button key={item.id} type="button" aria-label={item.label} aria-pressed={active} onClick={() => handleFilterChange(item.id)}
                    className={`min-h-[44px] min-w-0 px-0.5 min-[480px]:px-3 sm:px-4 py-2 rounded-[10px] text-xs sm:text-sm font-medium leading-snug border transition-colors whitespace-nowrap focus-visible:outline focus-visible:outline-[#7cc7e8] ${active
                      ? "bg-[#7cc7e8]/15 border-[#7cc7e8] text-[#7cc7e8]"
                      : "bg-[#131e2c] border-[#2a3645] text-stone-400 hover:text-[#f0f9ff] hover:border-[#7cc7e8]/50"}`}>
                    {item.id === "single" ? (
                      <><span aria-hidden="true" className="min-[480px]:hidden">{item.compactLabel}</span><span aria-hidden="true" className="hidden min-[480px]:inline">{item.label}</span></>
                    ) : item.id === "compilation" ? (
                      <><span aria-hidden="true" className="min-[360px]:hidden">{item.compactLabel}</span><span aria-hidden="true" className="hidden min-[360px]:inline">{item.label}</span></>
                    ) : item.label}
                  </button>
                );
              })}
            </div>
          </div>
          {error && <p role="alert" className="mt-3 text-sm text-stone-400 break-words">{error}</p>}
        </div>

        {showArtists && <ArtistResults artists={artists} />}

        {showReleases && visibleResults.length > 0 && (
          <section aria-label="Albums" className="min-w-0">
            <h2 className="text-lg sm:text-xl font-semibold text-[#f0f9ff]">Albums</h2>
            <p className="text-xs text-stone-400 mt-1 mb-4" aria-live="polite">
              {visibleResults.length} result{visibleResults.length === 1 ? "" : "s"}
            </p>
            <div className={GRID}>
              {visibleResults.map((album) => <AlbumCard key={album.id} album={album} />)}
            </div>
          </section>
        )}

        {pending && (
          <p role="status" className="text-sm text-stone-400 py-4">
            {hasResults ? "Updating results…" : "Searching…"}
          </p>
        )}

        {!pending && complete && !hasResults && !error && (
          <p role="status" className="text-sm text-stone-400 py-8">No results found</p>
        )}
      </main>

      <Footer />
    </div>
  );
}
