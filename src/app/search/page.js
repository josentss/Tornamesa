"use client";

import { useState, useCallback, useRef, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import Link from "next/link";
import Image from "next/image";
import { Header, Footer } from "@/components/shared";
import Toast from "@/components/Toast";
import ArtistLinks from "@/components/ArtistLinks";
import ArtistResults from "@/components/artist/ArtistResults";
import { primaryButton } from "@/components/ui";

const TYPE_FILTERS = [
  { id: "all", label: "All" },
  { id: "album", label: "Albums" },
  { id: "single", label: "Singles / EPs" },
  { id: "compilation", label: "Compilations" },
  { id: "artist", label: "Artists" },
];

const VALID_FILTERS = new Set(TYPE_FILTERS.map((f) => f.id));
const SEARCH_CACHE_KEY = "tornamesa:search-cache:v1";
const SEARCH_CACHE_TTL_MS = 10 * 60 * 1000;

const TYPE_LABEL = {
  single: "Single / EP",
  compilation: "Compilation",
};

function normalizeFilter(value) {
  const f = String(value || "").trim().toLowerCase();
  return VALID_FILTERS.has(f) ? f : "all";
}

function readSearchCache(query, filter) {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SEARCH_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed?.query === query &&
      parsed?.filter === filter &&
      Date.now() - (parsed?.savedAt || 0) < SEARCH_CACHE_TTL_MS
    ) {
      return parsed;
    }
  } catch {
    // Ignore corrupted storage.
  }
  return null;
}

function writeSearchCache(payload) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      SEARCH_CACHE_KEY,
      JSON.stringify({ ...payload, savedAt: Date.now() })
    );
  } catch {
    // Storage quota or private mode: harmless to skip.
  }
}

function AlbumCard({ album, showTypeBadge, canLog, logging, logged, onQuickLog }) {
  const typeLabel = showTypeBadge ? TYPE_LABEL[album.albumType] : null;
  return (
    <div className="min-w-0">
      <div className="relative mb-2">
        <Link href={`/album/${album.id}`} className="group block">
          <div
            className="aspect-square bg-[#131e2c] border border-[#2a3645] rounded-lg overflow-hidden shadow-sm
              transition-all duration-300 ease-out
              group-hover:border-[#7cc7e8]/50 group-hover:-translate-y-0.5 group-hover:shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
          >
            {album.coverUrl ? (
              <Image
                src={album.coverUrl}
                alt={album.title || "Album"}
                width={300}
                height={300}
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 20vw"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-stone-400 text-xs">
                —
              </div>
            )}
          </div>
        </Link>

        {canLog && (
          <button
            type="button"
            onClick={() => onQuickLog(album)}
            disabled={logging}
            aria-label={`Log listen for ${album.title || "album"}`}
            title="Log listen"
            className={`absolute bottom-2 right-2 h-11 w-11 inline-flex items-center justify-center rounded-[10px] border shadow-md shadow-black/40 backdrop-blur-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7cc7e8] disabled:opacity-60 ${
              logged
                ? "bg-[#7cc7e8] border-[#7cc7e8] text-[#0a121c]"
                : "bg-[#0a0f16]/85 border-[#2a3645] text-[#f0f9ff] hover:bg-[#1f2b3a] hover:border-[#7cc7e8]/60 hover:text-[#7cc7e8]"
            }`}
          >
            {logging ? (
              <span className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
            ) : logged ? (
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 13l4 4L19 7" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            )}
          </button>
        )}
      </div>

      <Link href={`/album/${album.id}`} className="group block">
        <p className="text-xs sm:text-sm font-medium text-[#f0f9ff] line-clamp-2 leading-snug group-hover:text-[#7cc7e8] transition-colors">
          {album.title}
        </p>
      </Link>
      <p className="text-xs text-stone-400 mt-0.5 break-words">
        <ArtistLinks album={album} />
      </p>
      {typeLabel && (
        <p className="text-xs text-stone-400 mt-0.5">{typeLabel}</p>
      )}
    </div>
  );
}

const GRID =
  "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4";

function SearchContent({ user }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialQ = (searchParams.get("q") || "").trim();
  const initialFilter = normalizeFilter(searchParams.get("type"));

  const [query, setQuery] = useState(initialQ);
  const [filter, setFilter] = useState(initialFilter);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState(null);
  const [artists, setArtists] = useState([]);
  const [artistsLoading, setArtistsLoading] = useState(false);
  const [loggingIds, setLoggingIds] = useState({});
  const [loggedIds, setLoggedIds] = useState({});
  const [toast, setToast] = useState(null);

  // Only the latest search may write its results.
  const searchRef = useRef(0);
  const lastQueryRef = useRef("");
  const artistsQueryRef = useRef("");
  const resultsRef = useRef([]);
  const artistsRef = useRef([]);
  const initializedRef = useRef(false);
  const loggedTimersRef = useRef({});

  useEffect(() => {
    resultsRef.current = results;
  }, [results]);

  useEffect(() => {
    artistsRef.current = artists;
  }, [artists]);

  useEffect(() => {
    return () => {
      Object.values(loggedTimersRef.current).forEach(clearTimeout);
    };
  }, []);

  const syncSearchUrl = useCallback(
    (q, activeFilter) => {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (activeFilter && activeFilter !== "all") params.set("type", activeFilter);
      const qs = params.toString();
      router.replace(qs ? `/search?${qs}` : "/search", { scroll: false });
    },
    [router]
  );

  const performSearch = useCallback(
    async (q, activeFilter = "all", { syncUrl = true } = {}) => {
      const trimmed = q.trim();
      if (trimmed.length < 2) {
        setError("Type at least 2 characters");
        return;
      }

      if (syncUrl) syncSearchUrl(trimmed, activeFilter);

      const search = ++searchRef.current;
      const current = () => searchRef.current === search;
      const queryChanged = lastQueryRef.current !== trimmed;
      lastQueryRef.current = trimmed;

      setError(null);
      setSearched(true);

      const needsArtists = activeFilter === "all" || activeFilter === "artist";
      const needsReleases = activeFilter !== "artist";

      if (needsArtists && (queryChanged || artistsQueryRef.current !== trimmed)) {
        artistsQueryRef.current = trimmed;
        artistsRef.current = [];
        setArtists([]);
        setArtistsLoading(true);
        // Independent from albums: if it fails, the albums are still shown.
        api.searchArtists(trimmed)
          .then((found) => {
            if (!current()) return;
            const list = Array.isArray(found) ? found : [];
            artistsRef.current = list;
            setArtists(list);
            writeSearchCache({
              query: trimmed,
              filter: activeFilter,
              results: resultsRef.current,
              artists: list,
            });
          })
          .catch((err) => console.error("Artist search error:", err))
          .finally(() => current() && setArtistsLoading(false));
      } else if (queryChanged) {
        artistsQueryRef.current = "";
        artistsRef.current = [];
        setArtists([]);
        setArtistsLoading(false);
      }

      if (!needsReleases) {
        setLoading(false);
        writeSearchCache({
          query: trimmed,
          filter: activeFilter,
          results: resultsRef.current,
          artists: artistsRef.current,
        });
        return;
      }

      setLoading(true);
      try {
        const albums = await api.searchAlbums(trimmed, activeFilter);
        if (!current()) return;
        const list = Array.isArray(albums) ? albums : [];
        resultsRef.current = list;
        setResults(list);
        writeSearchCache({
          query: trimmed,
          filter: activeFilter,
          results: list,
          artists: artistsRef.current,
        });
      } catch (err) {
        if (!current()) return;
        console.error("Search error:", err);
        setError(err.message || "Search failed");
        setResults([]);
      } finally {
        if (current()) setLoading(false);
      }
    },
    [syncSearchUrl]
  );

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    if (initialQ.length < 2) return;

    const cached = readSearchCache(initialQ, initialFilter);
    if (cached) {
      lastQueryRef.current = initialQ;
      artistsQueryRef.current =
        initialFilter === "all" || initialFilter === "artist" ? initialQ : "";
      setResults(Array.isArray(cached.results) ? cached.results : []);
      setArtists(Array.isArray(cached.artists) ? cached.artists : []);
      setSearched(true);
      return;
    }
    performSearch(initialQ, initialFilter, { syncUrl: false });
  }, [initialQ, initialFilter, performSearch]);

  const handleSubmit = (e) => {
    e.preventDefault();
    performSearch(query, filter);
  };

  const handleClear = () => {
    searchRef.current += 1;
    lastQueryRef.current = "";
    artistsQueryRef.current = "";
    setQuery("");
    setResults([]);
    setArtists([]);
    setSearched(false);
    setError(null);
    setLoading(false);
    setArtistsLoading(false);
    router.replace("/search", { scroll: false });
  };

  const handleFilterChange = (nextFilter) => {
    if (nextFilter === filter) return;
    setFilter(nextFilter);
    const activeQuery = query.trim() || lastQueryRef.current;
    if (searched && activeQuery.length >= 2) {
      performSearch(activeQuery, nextFilter);
    } else if (activeQuery.length >= 2) {
      syncSearchUrl(activeQuery, nextFilter);
    }
  };

  const handleQuickLog = async (album) => {
    if (!user?.id || !album?.id || loggingIds[album.id]) return;
    setLoggingIds((prev) => ({ ...prev, [album.id]: true }));
    try {
      await api.registerListen(album.id, user.id, null, null);
      setLoggedIds((prev) => ({ ...prev, [album.id]: true }));
      if (loggedTimersRef.current[album.id]) {
        clearTimeout(loggedTimersRef.current[album.id]);
      }
      loggedTimersRef.current[album.id] = setTimeout(() => {
        setLoggedIds((prev) => {
          const next = { ...prev };
          delete next[album.id];
          return next;
        });
      }, 2500);
      setToast({ message: `Logged "${album.title}"`, type: "success" });
    } catch (err) {
      console.error("Quick log error:", err);
      setToast({ message: err.message || "Could not log listen", type: "error" });
    } finally {
      setLoggingIds((prev) => ({ ...prev, [album.id]: false }));
    }
  };

  const showArtists = filter === "all" || filter === "artist";
  const showReleases = filter !== "artist";
  const visibleArtists = showArtists ? artists : [];
  const visibleResults = showReleases ? results : [];

  return (
    <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      <div className="max-w-xl mx-auto mb-7 sm:mb-9 text-center">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#f0f9ff] mb-5">
          Search
        </h1>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Album, artist or Spotify link..."
              autoFocus={!initialQ}
              autoComplete="off"
              className="w-full min-h-[48px] bg-[#131e2c] border border-[#2a3645] text-[#f0f9ff] placeholder:text-stone-400 rounded-[10px] pl-4 pr-11 py-3 text-base
                focus:outline-none focus:border-[#7cc7e8] focus:shadow-[0_0_0_3px_rgba(124,199,232,0.12)]
                transition-all duration-200"
            />
            {query && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 -translate-y-1/2 h-10 w-10 inline-flex items-center justify-center rounded-lg text-stone-400 hover:text-[#f0f9ff] hover:bg-[#1f2b3a] transition-colors"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
          <button
            type="submit"
            aria-label="Search"
            className={`${primaryButton} min-h-[48px] px-4 shrink-0`}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5 sm:hidden" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M21 21l-4.35-4.35" />
            </svg>
            <span className="hidden sm:inline">Search</span>
          </button>
        </form>

        <div
          role="group"
          aria-label="Filter results by type"
          className="mt-3 flex flex-wrap items-center justify-center gap-2"
        >
          {TYPE_FILTERS.map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleFilterChange(item.id)}
                className={`min-h-[44px] px-3.5 rounded-full text-xs sm:text-sm font-semibold transition-colors border focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7cc7e8] ${
                  active
                    ? "bg-[#7cc7e8]/15 border-[#7cc7e8] text-[#7cc7e8]"
                    : "bg-[#131e2c] border-[#2a3645] text-stone-400 hover:text-[#f0f9ff] hover:border-[#3d5068]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {error && (
          <p className="mt-3 text-xs text-stone-400">{error}</p>
        )}
      </div>

      {showArtists && <ArtistResults artists={artists} />}

      {filter === "artist" && artistsLoading && (
        <div className="flex gap-4 sm:gap-5 overflow-hidden pb-1 mb-8">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="w-24 sm:w-28 shrink-0 animate-pulse flex flex-col items-center">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-[#131e2c] border border-[#2a3645]" />
              <div className="h-3 w-16 bg-[#1f2b3a] rounded mt-2" />
            </div>
          ))}
        </div>
      )}

      {showReleases && loading && (
        <div className={GRID}>
          {Array.from({ length: 15 }).map((_, i) => (
            <div key={i} className="animate-pulse">
              <div className="aspect-square rounded-lg bg-[#131e2c] border border-[#2a3645]" />
              <div className="h-3.5 w-3/4 bg-[#1f2b3a] rounded mt-2" />
              <div className="h-3 w-1/2 bg-[#1f2b3a] rounded mt-1.5" />
            </div>
          ))}
        </div>
      )}

      {showReleases && !loading && searched && visibleResults.length > 0 && (
        <>
          {showArtists && visibleArtists.length > 0 && (
            <h2 className="text-sm font-semibold text-[#f0f9ff] mb-1">Albums</h2>
          )}
          <p className={`text-xs text-stone-400 mb-4 sm:text-left ${showArtists && visibleArtists.length > 0 ? "" : "text-center"}`}>
            {visibleResults.length} result{visibleResults.length === 1 ? "" : "s"}
          </p>
          <div className={GRID}>
            {visibleResults.map((album) => (
              <AlbumCard
                key={album.id}
                album={album}
                showTypeBadge={filter === "all"}
                canLog={Boolean(user?.id)}
                logging={Boolean(loggingIds[album.id])}
                logged={Boolean(loggedIds[album.id])}
                onQuickLog={handleQuickLog}
              />
            ))}
          </div>
        </>
      )}

      {!loading && !(showArtists && artistsLoading) && searched && visibleResults.length === 0 && visibleArtists.length === 0 && !error && (
        <p className="text-center text-stone-400 text-sm py-12">
          No results found
        </p>
      )}
    </main>
  );
}

export default function SearchPage() {
  const { user } = useAuth();

  return (
    <div className="flex flex-col min-h-screen bg-[#0a0f16] text-[#f0f9ff]">
      <Header user={user} />
      <Suspense
        fallback={
          <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
            <div className="max-w-xl mx-auto h-12 rounded-[10px] bg-[#131e2c] border border-[#2a3645] animate-pulse" />
          </main>
        }
      >
        <SearchContent user={user} />
      </Suspense>
      <Footer />
    </div>
  );
}
