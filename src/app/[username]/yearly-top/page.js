"use client";

import { Suspense, useEffect, useState } from "react";
import YearlyWrappedGallery from "@/components/yearly/YearlyWrappedGallery";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { Header, Footer, LoadingSpinner, ErrorMessage } from "@/components/shared";

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const fmt = (value) => new Intl.NumberFormat("en").format(value || 0);
const root = (username) => "/" + encodeURIComponent(username);
function AlbumRow({ album, featured = false, numbered = true }) {
  return (
    <Link href={"/album/" + encodeURIComponent(album.albumId)}
      className={"group flex min-w-0 items-center gap-3 rounded-xl border p-3 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc7e8] " +
        (featured ? "border-[#7cc7e8]/40 bg-[#131e2c]" :
          "border-[#2a3645] bg-[#131e2c]/60 hover:border-[#3d5068]")}>
      {numbered && <span className={"w-6 shrink-0 text-center font-semibold tabular-nums " +
        (featured ? "text-lg text-[#7cc7e8]" : "text-sm text-stone-400")}>{album.rank}</span>}
      <div className={"relative shrink-0 overflow-hidden rounded-lg bg-[#1f2b3a] " +
        (featured ? "h-14 w-14" : "h-12 w-12")}>
        {album.cover && <Image src={album.cover} alt="" fill
          sizes={featured ? "56px" : "48px"} className="object-cover" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-white group-hover:text-[#7cc7e8]">{album.title}</p>
        <p className="mt-0.5 truncate text-xs text-stone-400">{album.artist}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end">
        <span className="text-xs font-bold tabular-nums text-[#7cc7e8]">×{fmt(album.count)}</span>
        {album.rating != null && <span className="text-xs text-stone-400">
          ★ {Number(album.rating).toFixed(1)}
        </span>}
      </div>
    </Link>
  );
}

function Activity({ monthly }) {
  const months = Array.from({ length: 12 }, (_, i) =>
    monthly.find((entry) => entry.month === i + 1) || { month: i + 1, listens: 0 });
  const max = Math.max(1, ...months.map((m) => m.listens));
  const peak = months.find((m) => m.listens === max);
  return (
    <section aria-label="Monthly listening activity" className="rounded-xl border border-[#2a3645] bg-[#131e2c]/60 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-white">Listening through the year</h2>
          <p className="mt-1 text-xs text-stone-400">Album listens by month</p>
        </div>
        {peak && <p className="text-xs text-stone-400">Most active: {MONTHS[peak.month - 1]} · {fmt(peak.listens)} listens</p>}
      </div>
      <div className="mt-5 grid grid-cols-12 items-end gap-0.5 sm:gap-3" aria-hidden="true">
        {months.map((m) => (
          <div key={m.month} title={MONTH_NAMES[m.month - 1] + ": " + fmt(m.listens) + " album listens"}
            className="flex min-w-0 flex-col items-center gap-2">
            <div className="flex h-28 w-full items-end justify-center bg-[#0a121c]/50">
              <div className={"w-full max-w-[30px] rounded-t-sm " +
                (m.listens === max && m.listens > 0 ? "bg-[#7cc7e8]" : "bg-[#3a6078]")}
                style={{ height: m.listens ? Math.max(5, m.listens / max * 100) + "%" : "2px" }} />
            </div>
            <span className="text-xs text-stone-400">{MONTHS[m.month - 1]}</span>
          </div>
        ))}
      </div>
      <ol className="sr-only" aria-label="Monthly listening totals">
        {months.map((m) => <li key={m.month}>
          {MONTH_NAMES[m.month - 1]}: {fmt(m.listens)} album listens
        </li>)}
      </ol>
    </section>
  );
}

function YearlyContent() {
  const params = useParams();
  const username = typeof params?.username === "string" ? params.username : "";
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedYear = searchParams.get("year");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [allAlbums, setAllAlbums] = useState(false);
  const [shareMessage, setShareMessage] = useState("");
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const { user: viewer } = useAuth();

  useEffect(() => {
    if (!username) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setData(null);
    setAllAlbums(false);
    setShareMessage("");
    setWrappedOpen(false);
    api.getYearlyTop(username, { year: requestedYear ?? undefined })
      .then((result) => {
        if (cancelled) return;
        setData(result);
        if (requestedYear === null) router.replace(
          root(result.username) + "/yearly-top?year=" + result.year, { scroll: false });
      })
      .catch((err) => { if (!cancelled) setError(err.message || "Could not load yearly top"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [username, requestedYear, router]);

  useEffect(() => { setWrappedOpen(false); }, [viewer?.id, viewer?.username]);

  const s = data?.summary;
  const albums = data?.albums || [];
  const rated = data?.bestRated || [];
  const artists = data?.topArtists || [];
  const years = data?.availableYears || [];
  const countItems = [
    ["Albums", s?.uniqueAlbums],
    ["Artists", s?.uniqueArtists],
    ["First-time albums", s?.discoveries],
    ["Repeat listens", s?.repeatListens],
  ];

  async function share() {
    if (!data) return;
    const url = window.location.origin + root(data.username) +
      "/yearly-top?year=" + data.year;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Tornamesa · " + data.year + " Yearly Top", url });
        setShareMessage("Shared");
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setShareMessage("Link copied");
      } else {
        setShareMessage("Sharing is unavailable in this browser");
      }
    } catch (err) {
      if (err?.name !== "AbortError") setShareMessage("Could not share link");
    }
  }

  if (loading) return <div className="flex flex-1 items-center justify-center py-20">
    <LoadingSpinner message="Loading yearly top..." />
  </div>;
  if (error || !data) return <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-12">
    <ErrorMessage message={error || "Could not load yearly top"} />
  </div>;

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 overflow-x-hidden px-4 py-8 sm:px-6 sm:py-12">
      <Link href={root(data.username)} className="text-xs text-stone-400 hover:text-[#7cc7e8]">
        ← @{data.username}
      </Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Yearly Top</h1>
          <p className="mt-1 text-sm text-stone-400">{data.year} in music</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="year-top-year" className="sr-only">Choose year</label>
          <select id="year-top-year" value={data.year} onChange={(event) => router.push(
            root(data.username) + "/yearly-top?year=" + event.target.value)}
            className="rounded-lg border border-[#2a3645] bg-[#1f2b3a] px-3 py-2 text-xs font-semibold text-white outline-none focus:border-[#7cc7e8] focus-visible:ring-2 focus-visible:ring-[#7cc7e8]">
            {years.map((year) => <option value={year} key={year}>{year}</option>)}
          </select>
          <button type="button" onClick={share}
            className="rounded-lg border border-[#2a3645] bg-[#1f2b3a] px-3 py-2 text-xs font-semibold text-[#7cc7e8] hover:border-[#7cc7e8]/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc7e8]">
            Share link
          </button>
        </div>
      </div>
      {shareMessage && <p role="status" className="mt-2 text-right text-xs text-[#7cc7e8]">{shareMessage}</p>}
      <nav aria-label="Top periods" className="mt-6 flex gap-1 border-b border-[#2a3645] text-xs font-semibold">
        <Link href={root(data.username) + "/monthly-top"}
          className="px-4 py-3 text-stone-400 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc7e8]">Monthly</Link>
        <span aria-current="page" className="border-b-2 border-[#7cc7e8] px-4 py-3 text-[#7cc7e8]">Yearly</span>
      </nav>

      {/* Stats: three equal tiles — listens in accent blue */}
      <section aria-label="Year in review" className="mt-6 grid grid-cols-3 gap-3 sm:gap-4">
        <div className="rounded-xl border border-[#7cc7e8]/50 bg-[#7cc7e8]/15 p-4 sm:p-5 min-h-[80px] flex flex-col items-center justify-center">
          <span className="text-3xl sm:text-4xl font-bold tabular-nums text-[#7cc7e8] leading-tight">
            {fmt(s?.totalListens)}
          </span>
          <span className="text-xs sm:text-sm font-medium text-[#7cc7e8] mt-1">
            {s?.totalListens === 1 ? 'listen' : 'listens'}
          </span>
        </div>
        <div className="rounded-xl border border-[#2a3645] bg-[#131e2c]/60 p-4 sm:p-5 min-h-[80px] flex flex-col items-center justify-center">
          <span className="text-3xl sm:text-4xl font-bold tabular-nums text-white leading-tight">
            {fmt(s?.uniqueAlbums)}
          </span>
          <span className="text-xs sm:text-sm font-medium text-stone-400 mt-1">
            {s?.uniqueAlbums === 1 ? 'album' : 'albums'}
          </span>
        </div>
        <div className="rounded-xl border border-[#2a3645] bg-[#131e2c]/60 p-4 sm:p-5 min-h-[80px] flex flex-col items-center justify-center">
          <span className="text-3xl sm:text-4xl font-bold tabular-nums text-white leading-tight">
            {fmt(s?.uniqueArtists)}
          </span>
          <span className="text-xs sm:text-sm font-medium text-stone-400 mt-1">
            {s?.uniqueArtists === 1 ? 'artist' : 'artists'}
          </span>
        </div>
      </section>
      <div className="mt-3 flex justify-end">
        <button type="button" aria-haspopup="dialog" onClick={() => setWrappedOpen(true)}
          className="rounded-lg border border-[#2a3645] bg-[#131e2c] px-4 py-2.5 text-sm font-semibold text-[#7cc7e8] hover:border-[#7cc7e8]/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc7e8]">
          View Wrapped
        </button>
      </div>
      {wrappedOpen && <YearlyWrappedGallery
        key={[data.username, data.year, viewer?.id || viewer?.username || "guest"].join(":")}
        username={data.username} year={data.year} onClose={() => setWrappedOpen(false)} />}

      {s?.totalListens > 0 ? <>
        <div className="mt-5"><Activity monthly={data.monthly || []} /></div>
        <div className="mt-8 grid grid-cols-1 items-start gap-7 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <section className="min-w-0" aria-labelledby="yearly-albums">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h2 id="yearly-albums" className="text-base font-semibold">Most listened albums</h2>
              <span className="text-xs text-stone-400">Top {albums.length} of {fmt(s?.uniqueAlbums)} albums</span>
            </div>
            <div id="yearly-album-list" className="space-y-3 sm:space-y-4">
              {/* #1 — Protagonist card */}
              {(allAlbums ? albums : albums.slice(0, 10)).length > 0 && (() => {
                const first = (allAlbums ? albums : albums.slice(0, 10))[0];
                return (
                  <Link
                    key={`${first.rank}-${first.albumId}`}
                    href={"/album/" + encodeURIComponent(first.albumId)}
                    className="group flex items-start gap-4 sm:gap-5 rounded-xl p-4 sm:p-5 bg-[#131e2c] border-2 border-[#7cc7e8]/60 shadow-[0_0_24px_-8px_rgba(124,199,232,0.35)] transition-colors hover:border-[#7cc7e8] hover:shadow-[0_0_32px_-6px_rgba(124,199,232,0.45)] min-w-0"
                  >
                    <span className="w-10 sm:w-12 flex-shrink-0 text-center font-bold tabular-nums text-3xl sm:text-4xl text-[#7cc7e8] leading-none">
                      {first.rank}
                    </span>
                    <div className="rounded-lg overflow-hidden bg-[#1f2b3a] flex-shrink-0 relative w-28 h-28 sm:w-32 sm:h-32">
                      {first.cover && <Image src={first.cover} alt="" fill className="object-cover" sizes="128px" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-white truncate group-hover:text-[#7cc7e8] transition-colors text-base sm:text-lg">
                        {first.title}
                      </p>
                      <p className="text-sm text-stone-400 truncate mt-0.5">{first.artist}</p>
                    </div>
                    <div className="flex flex-col items-end flex-shrink-0 gap-1">
                      <span className="text-xl sm:text-2xl font-bold text-[#7cc7e8] tabular-nums">
                        ×{fmt(first.count)}
                      </span>
                      {first.rating != null && (
                        <span className="text-sm text-yellow-400 font-medium">
                          ★ {Number(first.rating).toFixed(1)}
                        </span>
                      )}
                    </div>
                  </Link>
                );
              })()}

              {/* Rows 2–N — consistent style */}
              {(allAlbums ? albums.slice(1) : albums.slice(1, 10)).map((album) => (
                <AlbumRow key={album.albumId} album={album} featured={false} />
              ))}
            </div>
            {albums.length > 10 && <button type="button" aria-controls="yearly-album-list" aria-expanded={allAlbums}
              onClick={() => setAllAlbums((value) => !value)}
              className="mt-4 w-full rounded-lg border border-[#2a3645] py-2.5 text-xs font-semibold text-stone-300 hover:border-[#7cc7e8]/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc7e8]">
              {allAlbums ? "Show less" : "Show top " + albums.length + " albums"}
            </button>}
          </section>
          <div className="min-w-0 space-y-7">
            <section aria-labelledby="yearly-artists">
              <h2 id="yearly-artists" className="text-base font-semibold">Top artists</h2>
              <p className="mb-3 mt-1 text-xs text-stone-400">Based on each album&apos;s main artist</p>
              {artists.length ? (
                <div className="space-y-3">
                  {/* #1 — Protagonist artist card */}
                  {(() => {
                    const first = artists[0];
                    const maxListens = Math.max(1, Number(first.listens) || 0);
                    const initial = first.name?.trim()?.[0]?.toUpperCase() || '?';
                    return (
                      <div className="rounded-xl border-2 border-[#7cc7e8]/60 bg-[#131e2c] p-4 sm:p-5 shadow-[0_0_24px_-8px_rgba(124,199,232,0.35)]">
                        <div className="flex items-start gap-4 sm:gap-5">
                          <span className="w-10 sm:w-12 flex-shrink-0 text-center font-bold tabular-nums text-3xl sm:text-4xl text-[#7cc7e8] leading-none mt-1">
                            1
                          </span>
                          <div className="flex-shrink-0 relative w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden bg-[#7cc7e8]/20 border-2 border-[#7cc7e8]/40 flex items-center justify-center">
                            <span className="text-4xl sm:text-5xl font-bold text-[#7cc7e8]">{initial}</span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-white truncate text-base sm:text-lg">{first.name}</p>
                            <p className="text-sm text-stone-400 truncate mt-0.5">{fmt(first.albums)} {first.albums === 1 ? 'album' : 'albums'}</p>
                          </div>
                          <div className="flex flex-col items-end flex-shrink-0 gap-1">
                            <span className="text-xl sm:text-2xl font-bold text-[#7cc7e8] tabular-nums">
                              ×{fmt(first.listens)}
                            </span>
                            <span className="text-xs text-stone-400">listens</span>
                          </div>
                        </div>
                        {/* Progress bar (full for #1) */}
                        <div className="mt-3 h-2 bg-[#0a0f16] rounded-full overflow-hidden">
                          <div className="h-full bg-[#7cc7e8] rounded-full" style={{ width: '100%' }} />
                        </div>
                      </div>
                    );
                  })()}

                  {/* Artists 2–5 — consistent rows with circular avatar, progress bar */}
                  {artists.slice(1, 5).map((artist, index) => {
                    const rank = index + 2;
                    const listens = Number(artist.listens) || 0;
                    const maxListens = Math.max(1, Number(artists[0]?.listens) || 1);
                    const progress = Math.min(1, listens / maxListens);
                    const initial = artist.name?.trim()?.[0]?.toUpperCase() || '?';
                    return (
                      <div key={artist.name} className="rounded-xl border border-[#2a3645] bg-[#131e2c]/60 p-3 sm:p-4">
                        <div className="flex items-center gap-3 sm:gap-4">
                          <span className="w-8 sm:w-10 flex-shrink-0 text-center font-bold tabular-nums text-[#7cc7e8] text-sm sm:text-base">
                            {rank}
                          </span>
                          <div className="flex-shrink-0 relative w-12 h-12 sm:w-14 sm:h-14 rounded-full overflow-hidden bg-[#2a3645] border border-[#3d5068] flex items-center justify-center">
                            <span className="text-2xl sm:text-3xl font-bold text-stone-300">{initial}</span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-white truncate text-sm">{artist.name}</p>
                            <p className="text-xs text-stone-400 truncate mt-0.5">{fmt(artist.albums)} {artist.albums === 1 ? 'album' : 'albums'}</p>
                          </div>
                          <div className="flex flex-col items-end flex-shrink-0 gap-0.5 w-[70px] sm:w-[80px]">
                            <span className="text-xs sm:text-sm font-bold text-[#7cc7e8] tabular-nums text-right w-full">
                              ×{fmt(listens)}
                            </span>
                          </div>
                        </div>
                        {/* Progress bar */}
                        <div className="mt-2 h-1.5 bg-[#0a0f16] rounded-full overflow-hidden">
                          <div className="h-full bg-[#7cc7e8] rounded-full transition-all duration-300" style={{ width: `${progress * 100}%` }} />
                        </div>
                      </div>
                    );
                  })}

                  {artists.length > 5 && (
                    <p className="text-xs text-stone-400 text-center py-2">
                      +{artists.length - 5} more artists
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-stone-400">No artist data available.</p>
              )}
            </section>
            <section aria-labelledby="yearly-rated">
              <h2 id="yearly-rated" className="text-base font-semibold">Highest rated</h2>
              <p className="mb-3 mt-1 text-xs text-stone-400">Your general album ratings</p>
              {rated.length ? <div className="space-y-2">
                {rated.map((album) => <AlbumRow key={album.albumId} album={album} numbered={false} />)}
              </div> : <p className="rounded-xl border border-[#2a3645] bg-[#131e2c]/60 p-4 text-sm text-stone-400">
                No rated albums in this year.
              </p>}
            </section>
          </div>
        </div>
      </> : <div className="mt-7 rounded-xl border border-[#2a3645] bg-[#131e2c]/50 px-5 py-14 text-center">
        <p className="text-sm text-stone-300">No albums logged in {data.year}.</p>
        <p className="mt-1 text-xs text-stone-400">Choose another year to explore its listening history.</p>
      </div>}

      <p className="mt-9 text-xs leading-5 text-stone-400">
        First-time albums are albums you first logged during {data.year}.
        Imported listens count in their assigned months. Shared links respect privacy settings.
      </p>
    </main>
  );
}

export default function YearlyTopPage() {
  const { user } = useAuth();
  return <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#0a0f16] text-[#f0f9ff]">
    <Header user={user} />
    <Suspense fallback={<div className="flex flex-1 items-center justify-center py-20">
      <LoadingSpinner message="Loading yearly top..." />
    </div>}>
      <YearlyContent />
    </Suspense>
    <Footer />
  </div>;
}
