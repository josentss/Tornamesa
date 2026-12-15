"use client";

import { useState, useCallback, useRef } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import Link from "next/link";
import Image from "next/image";
import { Header, Footer } from "@/components/shared";
import ArtistLinks from "@/components/ArtistLinks";
import ArtistResults from "@/components/artist/ArtistResults";

const TYPE_FILTERS = [
  { id: "all", label: "All" },
  { id: "album", label: "Albums" },
  { id: "single", label: "Singles / EPs" },
  { id: "compilation", label: "Compilations" },
  { id: "artist", label: "Artists" },
];

const TYPE_LABEL = {
  single: "Single / EP",
  compilation: "Compilation",
};

function AlbumCard({ album, showTypeBadge }) {
  const typeLabel = showTypeBadge ? TYPE_LABEL[album.albumType] : null;
  return (
    <div className="min-w-0">
      <Link href={`/album/${album.id}`} className="group block">
      <div
        className="aspect-square bg-[#131e2c] border border-[#2a3645] rounded-lg overflow-hidden mb-2 shadow-sm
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
          <div className="w-full h-full flex items-center justify-center text-stone-600 text-xs">
            —
          </div>
        )}
      </div>
      <p className="text-xs sm:text-sm font-medium text-[#f0f9ff] line-clamp-2 leading-snug group-hover:text-[#7cc7e8] transition-colors">
        {album.title}
      </p>
      </Link>
      <p className="text-xs text-stone-400 mt-0.5 break-words">
        <ArtistLinks album={album} />
      </p>
      {typeLabel && (
        <p className="text-[11px] text-stone-500 mt-0.5">{typeLabel}</p>
      )}
    </div>
  );
}

const GRID =
  "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4";

export default function SearchPage() {
  const { user } = useAuth();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState(null);
  const [artists, setArtists] = useState([]);
  const [artistsLoading, setArtistsLoading] = useState(false);
  // Only the latest search may write its results.
  const searchRef = useRef(0);
  const lastQueryRef = useRef("");
  const artistsQueryRef = useRef("");

  const performSearch = useCallback(async (q, activeFilter = "all") => {
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      setError("Type at least 2 characters");
      return;
    }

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
      setArtists([]);
      setArtistsLoading(true);
      // Independent from albums: if it fails, the albums are still shown.
      api.searchArtists(trimmed)
        .then((found) => current() && setArtists(Array.isArray(found) ? found : []))
        .catch((err) => console.error("Artist search error:", err))
        .finally(() => current() && setArtistsLoading(false));
    } else if (queryChanged) {
      artistsQueryRef.current = "";
      setArtists([]);
      setArtistsLoading(false);
    }

    if (!needsReleases) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const albums = await api.searchAlbums(trimmed, activeFilter);
      if (current()) setResults(Array.isArray(albums) ? albums : []);
    } catch (err) {
      if (!current()) return;
      console.error("Search error:", err);
      setError(err.message || "Search failed");
      setResults([]);
    } finally {
      if (current()) setLoading(false);
    }
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    performSearch(query, filter);
  };

  const handleFilterChange = (nextFilter) => {
    if (nextFilter === filter) return;
    setFilter(nextFilter);
    const activeQuery = query.trim() || lastQueryRef.current;
    if (searched && activeQuery.length >= 2) {
      performSearch(activeQuery, nextFilter);
    }
  };

  const showArtists = filter === "all" || filter === "artist";
  const showReleases = filter !== "artist";
  const visibleArtists = showArtists ? artists : [];
  const visibleResults = showReleases ? results : [];

  return (
    <div className="flex flex-col min-h-screen bg-[#0a0f16]">
      <Header user={user} />

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <div className="max-w-lg mx-auto mb-7 sm:mb-9 text-center">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#f0f9ff] mb-5">
            Search
          </h1>

          <form onSubmit={handleSubmit}>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Album or artist..."
              autoFocus
              autoComplete="off"
              className="w-full bg-[#131e2c] border border-[#2a3645] text-[#f0f9ff] placeholder:text-stone-400 rounded-xl px-5 py-3.5 text-sm sm:text-base
                focus:outline-none focus:border-[#7cc7e8] focus:shadow-[0_0_0_3px_rgba(124,199,232,0.12)]
                transition-all duration-200"
            />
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
                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors border ${
                    active
                      ? "bg-[#7cc7e8]/15 border-[#7cc7e8] text-[#7cc7e8]"
                      : "bg-[#131e2c] border-[#2a3645] text-stone-400 hover:text-[#f0f9ff] hover:border-stone-500"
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
                <div className="h-3 w-16 bg-[#1a2433] rounded mt-2" />
              </div>
            ))}
          </div>
        )}

        {showReleases && loading && (
          <div className={GRID}>
            {Array.from({ length: 20 }).map((_, i) => (
              <div key={i} className="animate-pulse">
                <div className="aspect-square rounded-lg bg-[#131e2c] border border-[#2a3645]" />
                <div className="h-3 w-3/4 bg-[#1a2433] rounded mt-2" />
                <div className="h-2.5 w-1/2 bg-[#1a2433] rounded mt-1.5" />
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
                <AlbumCard key={album.id} album={album} showTypeBadge={filter === "all"} />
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

      <Footer />
    </div>
  );
}
