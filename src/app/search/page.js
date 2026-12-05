"use client";

import { useState, useCallback, useRef } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import Link from "next/link";
import Image from "next/image";
import { Header, Footer } from "@/components/shared";
import ArtistLinks from "@/components/ArtistLinks";
import ArtistResults from "@/components/artist/ArtistResults";

function AlbumCard({ album }) {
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
    </div>
  );
}

const GRID =
  "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4";

export default function SearchPage() {
  const { user } = useAuth();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState(null);
  const [artists, setArtists] = useState([]);
  const [artistsLoading, setArtistsLoading] = useState(false);
  // Only the latest search may write its results.
  const searchRef = useRef(0);

  const performSearch = useCallback(async (q) => {
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      setError("Type at least 2 characters");
      return;
    }

    const search = ++searchRef.current;
    const current = () => searchRef.current === search;
    setLoading(true);
    setError(null);
    setSearched(true);
    setArtists([]);
    setArtistsLoading(true);

    // Independent from albums: if it fails, the albums are still shown.
    api.searchArtists(trimmed)
      .then((found) => current() && setArtists(Array.isArray(found) ? found : []))
      .catch((err) => console.error("Artist search error:", err))
      .finally(() => current() && setArtistsLoading(false));

    try {
      const albums = await api.searchAlbums(trimmed, "album");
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
    performSearch(query);
  };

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

          {error && (
            <p className="mt-3 text-xs text-stone-400">{error}</p>
          )}
        </div>

        <ArtistResults artists={artists} />

        {loading && (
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

        {!loading && searched && results.length > 0 && (
          <>
            {artists.length > 0 && (
              <h2 className="text-sm font-semibold text-[#f0f9ff] mb-1">Albums</h2>
            )}
            <p className={`text-xs text-stone-400 mb-4 sm:text-left ${artists.length > 0 ? "" : "text-center"}`}>
              {results.length} result{results.length === 1 ? "" : "s"}
            </p>
            <div className={GRID}>
              {results.map((album) => (
                <AlbumCard key={album.id} album={album} />
              ))}
            </div>
          </>
        )}

        {!loading && !artistsLoading && searched && results.length === 0 && artists.length === 0 && !error && (
          <p className="text-center text-stone-400 text-sm py-12">
            No results found
          </p>
        )}
      </main>

      <Footer />
    </div>
  );
}
