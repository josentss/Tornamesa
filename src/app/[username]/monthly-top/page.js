"use client";

import { useState, useEffect, useMemo, useRef, Suspense, useCallback } from "react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { Header, Footer, LoadingSpinner, ErrorMessage } from "@/components/shared";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import ImportLogsModal from "@/components/monthly-top/ImportLogsModal";
import { generateMonthlyWrappedPng } from "@/lib/monthlyWrappedImage";
import { YEARLY_THEMES } from "@/components/yearly/YearlyWrappedCards";
import { rankArtists } from "@/lib/artistRanking.mjs";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function weekRangeLabel(week, month, year) {
  const start = (week - 1) * 7 + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const end = Math.min(week * 7, lastDay);
  return `${MONTH_SHORT[month - 1]} ${start}–${end}`;
}

function CalendarIcon({ className = "w-4 h-4" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M7 2h1a1 1 0 0 1 1 1v1h5V3a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v1a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3V3a1 1 0 0 1 1-1m8 2h1V3h-1zM8 4V3H7v1zM6 5a2 2 0 0 0-2 2v1h15V7a2 2 0 0 0-2-2zM4 18a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V9H4zm8-5h5v5h-5zm1 1v3h3v-3z"
      />
    </svg>
  );
}

function MonthlyTopContent({ username: usernameProp }) {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const now = new Date();
  const hasYearParam = searchParams.has("year");
  const hasMonthParam = searchParams.has("month");
  const year = parseInt(searchParams.get("year") || now.getUTCFullYear(), 10);
  const month = parseInt(searchParams.get("month") || now.getUTCMonth() + 1, 10);
  const weekParam = searchParams.get("week");
  const week =
    weekParam != null && weekParam !== "" ? parseInt(weekParam, 10) : null;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [calendarYear, setCalendarYear] = useState(year);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const [wrappedUrl, setWrappedUrl] = useState(null);
  const [wrappedLoading, setWrappedLoading] = useState(false);
  const [wrappedTheme, setWrappedTheme] = useState("night");
  const [wrappedKind, setWrappedKind] = useState("albums");
  // Fetched once per period, so changing the color does not ask again.
  const artistsRef = useRef({ key: null, list: null, retryAfter: null, attempt: 0 });
  // Set while some artist photos are still to come; the image redraws itself.
  const [photoWait, setPhotoWait] = useState(null);
  const drawRef = useRef(0);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareMsg, setShareMsg] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const isOwner =
    !!user?.username &&
    user.username.toLowerCase() === (usernameProp || "").toLowerCase();

  useEffect(() => {
    setCalendarYear(year);
  }, [year]);

  useEffect(() => {
    if (!usernameProp) return;
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.getMonthlyTop(usernameProp, {
          year: hasYearParam ? year : undefined,
          month: hasMonthParam ? month : undefined,
          week: week ?? undefined,
          limit: 500,
        });
        if (!cancelled) {
          setData(res);
          // Resolve the default month in the profile owner's timezone, not UTC.
          // Canonicalize URL once so calendar navigation and sharing agree.
          if (!hasYearParam || !hasMonthParam) {
            const params = new URLSearchParams();
            params.set("year", String(res.year));
            params.set("month", String(res.month));
            if (week != null) params.set("week", String(week));
            router.replace(`/${usernameProp}/monthly-top?${params.toString()}`, { scroll: false });
          }
        }
      } catch (err) {
        if (!cancelled) setError(err.message || "Could not load monthly top");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [usernameProp, year, month, week, hasYearParam, hasMonthParam, router, reloadKey]);

  const setPeriod = (next) => {
    const params = new URLSearchParams();
    params.set("year", String(next.year));
    params.set("month", String(next.month));
    if (next.week != null) params.set("week", String(next.week));
    router.push(`/${usernameProp}/monthly-top?${params.toString()}`);
  };

  const availableMonths = data?.availableMonths || [];

  const monthsWithData = useMemo(() => {
    return new Set(availableMonths.map((m) => `${m.year}-${m.month}`));
  }, [availableMonths]);

  const availableYears = useMemo(() => {
    const years = [...new Set(availableMonths.map((m) => m.year))];
    return years.sort((a, b) => b - a);
  }, [availableMonths]);

  const yearIndex = availableYears.indexOf(calendarYear);
  const canPrevYear =
    availableYears.length === 0 || yearIndex < availableYears.length - 1;
  const canNextYear = availableYears.length === 0 || yearIndex > 0;

  const goCalendarYear = (dir) => {
    if (availableYears.length === 0) {
      setCalendarYear((y) => y + dir);
      return;
    }
    const idx = yearIndex >= 0 ? yearIndex + dir : 0;
    if (idx < 0 || idx >= availableYears.length) return;
    setCalendarYear(availableYears[idx]);
  };

  const albums = data?.albums || [];

  const wrappedStats = useMemo(() => {
    const list = albums || [];
    const totalListens =
      week == null
        ? data?.totalListens ?? list.reduce((s, a) => s + (a.count || 0), 0)
        : list.reduce((s, a) => s + (a.count || 0), 0);
    const uniqueAlbums =
      week == null ? data?.uniqueAlbums ?? list.length : list.length;

    return {
      totalListens,
      uniqueAlbums,
      // Same grouping as the artists ranking, so a name with a comma counts once.
      uniqueArtists: rankArtists(list, Infinity).length,
    };
  }, [data, week, albums]);

  const wrappedTitle =
    week != null ? `Week ${week}` : MONTH_NAMES[month - 1];
  const wrappedSubtitle =
    week != null ? `${weekRangeLabel(week, month, year)}, ${year}` : String(year);

  const runGenerate = useCallback(
    async (themeId, kind, { retry = false } = {}) => {
      if (!data || !isOwner) return;
      // Only the latest drawing may write its result.
      const draw = ++drawRef.current;
      setPhotoWait(null);
      // A retry keeps the current image on screen while it works.
      if (!retry) {
        setWrappedLoading(true);
        setWrappedUrl(null);
      }
      try {
        let artists;
        if ((kind || wrappedKind) === "artists") {
          const key = `${usernameProp}:${year}:${month}:${week}:${data.generatedAt}`;
          if (retry || artistsRef.current.key !== key) {
            const attempt = retry ? artistsRef.current.attempt + 1 : 0;
            const res = await api.getMonthlyTopArtists(usernameProp, { year, month, week });
            artistsRef.current = { key, list: res.artists, retryAfter: res.retryAfter, attempt };
          }
          artists = artistsRef.current.list;
        }
        const url = await generateMonthlyWrappedPng({
          artists,
          username: usernameProp,
          title: wrappedTitle,
          subtitle: wrappedSubtitle,
          totalListens: wrappedStats.totalListens,
          uniqueAlbums: wrappedStats.uniqueAlbums,
          uniqueArtists: wrappedStats.uniqueArtists,
          albums: data.albums || [],
          theme: YEARLY_THEMES[themeId || wrappedTheme],
        });
        if (drawRef.current !== draw) return;
        setWrappedUrl(url);
        // At most three more tries, spaced by what the server asks.
        const { retryAfter, attempt } = artistsRef.current;
        if (artists && retryAfter && attempt < 3) setPhotoWait({ seconds: retryAfter });
      } catch (e) {
        console.error("Wrapped generate error:", e);
      } finally {
        if (drawRef.current === draw) setWrappedLoading(false);
      }
    },
    [
      data,
      isOwner,
      usernameProp,
      wrappedTitle,
      wrappedSubtitle,
      wrappedStats.totalListens,
      wrappedStats.uniqueAlbums,
      wrappedStats.uniqueArtists,
      wrappedTheme,
      wrappedKind,
      year,
      month,
      week,
    ]
  );

  useEffect(() => {
    if (!photoWait || !wrappedOpen || wrappedKind !== "artists") return;
    const timer = setTimeout(
      () => runGenerate(wrappedTheme, wrappedKind, { retry: true }),
      photoWait.seconds * 1000
    );
    return () => clearTimeout(timer);
  }, [photoWait, wrappedOpen, wrappedKind, wrappedTheme, runGenerate]);

  const openWrapped = async () => {
    if (!data || !isOwner) return;
    // Opening again asks again for whatever was left without a photo.
    if (artistsRef.current.list?.some((a) => !a.imageUrl)) artistsRef.current.key = null;
    setWrappedOpen(true);
    await runGenerate(wrappedTheme, wrappedKind);
  };

  const onPickTheme = async (themeId) => {
    setWrappedTheme(themeId);
    if (wrappedOpen) await runGenerate(themeId, wrappedKind);
  };

  const onPickKind = async (kind) => {
    setWrappedKind(kind);
    if (wrappedOpen) await runGenerate(wrappedTheme, kind);
  };

  const downloadWrapped = () => {
    if (!wrappedUrl) return;
    const a = document.createElement("a");
    a.href = wrappedUrl;
    a.download = wrappedFileName();
    a.click();
  };

  const flashShare = (msg) => {
    setShareMsg(msg);
    setTimeout(() => setShareMsg(null), 2000);
  };

  const wrappedFileName = () =>
    `tornamesa-wrapped-${year}-${String(month).padStart(2, "0")}` +
    `${week != null ? `-w${week}` : ""}${wrappedKind === "artists" ? "-artists" : ""}.png`;

  const dataUrlToBlob = async (dataUrl) => {
    const res = await fetch(dataUrl);
    return res.blob();
  };

  const shareCaption = () => {
    const label = data?.weekLabel
      ? `${data.label} · ${data.weekLabel}`
      : data?.label || "This month";
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://tornamesa.app";
    const path = `${origin}/${usernameProp}/monthly-top?year=${year}&month=${month}${
      week != null ? `&week=${week}` : ""
    }`;
    return `My ${label} on Tornamesa\n${path}`;
  };

  const shareWrapped = async () => {
    if (!wrappedUrl || shareBusy) return;
    setShareBusy(true);
    try {
      const blob = await dataUrlToBlob(wrappedUrl);
      const file = new File([blob], wrappedFileName(), { type: "image/png" });
      const caption = shareCaption();

      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: "Tornamesa Wrapped",
          text: caption,
        });
        flashShare("Shared");
        return;
      }

      downloadWrapped();
      try {
        await navigator.clipboard.writeText(caption);
        flashShare("Downloaded · caption copied");
      } catch {
        flashShare("Downloaded");
      }
    } catch (e) {
      if (e?.name === "AbortError") return;
      console.error(e);
      downloadWrapped();
      flashShare("Downloaded");
    } finally {
      setShareBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="flex-1 flex items-center justify-center py-20">
        <LoadingSpinner message="Loading monthly top..." />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="flex-1 max-w-3xl mx-auto px-4 py-12">
        <ErrorMessage message={error} />
      </div>
    );
  }

  const weeksAvailable = data?.weeksAvailable || [];
  const subtitle =
    week != null
      ? `Week ${week} · ${weekRangeLabel(week, month, year)}`
      : data?.label || `${MONTH_NAMES[month - 1]} ${year}`;

  const canWrap =
    isOwner &&
    data &&
    (wrappedStats.totalListens > 0 || albums.length > 0);

  return (
    <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 overflow-x-hidden">
      <Link
        href={`/${usernameProp}`}
        className="text-xs text-stone-400 hover:text-[#7cc7e8] transition-colors"
      >
        ← @{usernameProp}
      </Link>

      <div className="mt-3 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Monthly Top
          </h1>
          <p className="text-stone-400 text-sm mt-1">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0 self-start flex-wrap">
          {isOwner && (
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg border border-[#2a3645] bg-[#1f2b3a] text-[#7cc7e8] hover:border-[#7cc7e8]/40 transition-colors"
            >
              Import logs
            </button>
          )}

          {canWrap && (
            <button
              type="button"
              onClick={openWrapped}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg bg-[#7cc7e8] text-[#0a121c] hover:bg-[#a5d8f0] transition-colors"
            >
              {week != null ? `Week ${week} Wrapped` : "Generate Wrapped"}
            </button>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setArchiveOpen((o) => !o)}
              className="inline-flex items-center gap-2 text-xs font-semibold px-3 py-2 rounded-lg bg-[#1f2b3a] border border-[#2a3645] text-stone-300 hover:text-white hover:border-[#3d5068] transition-colors"
              aria-expanded={archiveOpen}
            >
              <CalendarIcon className="w-4 h-4 text-[#7cc7e8]" />
              <span>
                {MONTH_SHORT[month - 1]} {year}
              </span>
              <span className="text-stone-400 text-xs">
                {archiveOpen ? "▲" : "▼"}
              </span>
            </button>

            {archiveOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  aria-hidden
                  onClick={() => setArchiveOpen(false)}
                />
                <div className="absolute left-0 sm:left-auto sm:right-0 z-20 mt-2 w-[min(100vw-2rem,18rem)] bg-[#131e2c] border border-[#2a3645] rounded-xl p-3 sm:p-4 shadow-xl">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <button
                      type="button"
                      onClick={() => goCalendarYear(1)}
                      disabled={!canPrevYear && availableYears.length > 0}
                      className="w-8 h-8 rounded-lg bg-[#1f2b3a] border border-[#2a3645] text-stone-300 hover:text-white flex items-center justify-center disabled:opacity-30 disabled:pointer-events-none"
                    >
                      ‹
                    </button>
                    <span className="text-sm font-bold text-white">
                      {calendarYear}
                    </span>
                    <button
                      type="button"
                      onClick={() => goCalendarYear(-1)}
                      disabled={!canNextYear && availableYears.length > 0}
                      className="w-8 h-8 rounded-lg bg-[#1f2b3a] border border-[#2a3645] text-stone-300 hover:text-white flex items-center justify-center disabled:opacity-30 disabled:pointer-events-none"
                    >
                      ›
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {Array.from({ length: 12 }, (_, i) => {
                      const m = i + 1;
                      const hasData = monthsWithData.has(`${calendarYear}-${m}`);
                      const isSelected = calendarYear === year && m === month;
                      return (
                        <button
                          key={m}
                          type="button"
                          disabled={!hasData}
                          onClick={() => {
                            if (!hasData) return;
                            setPeriod({
                              year: calendarYear,
                              month: m,
                              week: null,
                            });
                            setArchiveOpen(false);
                          }}
                          className={`min-w-0 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                            isSelected
                              ? "bg-[#7cc7e8]/15 border-[#7cc7e8]/50 text-[#7cc7e8]"
                              : hasData
                              ? "bg-[#1f2b3a] border-[#2a3645] text-stone-200 hover:border-[#3d5068] hover:text-white"
                              : "bg-transparent border-transparent text-stone-600 opacity-40 cursor-not-allowed"
                          }`}
                        >
                          {MONTH_SHORT[i]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <nav aria-label="Top periods" className="mt-5 flex gap-1 border-b border-[#2a3645] text-xs font-semibold">
        <span aria-current="page" className="border-b-2 border-[#7cc7e8] px-4 py-3 text-[#7cc7e8]">Monthly</span>
        <Link href={`/${encodeURIComponent(usernameProp)}/yearly-top?year=${year}`}
          className="px-4 py-3 text-stone-400 transition-colors hover:text-white">
          Yearly
        </Link>
      </nav>

      {/* Stats: three equal tiles — listens in accent blue */}
      <div className="mt-6 grid grid-cols-3 gap-3 sm:gap-4">
        <div className="rounded-xl border border-[#7cc7e8]/50 bg-[#7cc7e8]/15 p-4 sm:p-5 min-h-[80px] flex flex-col items-center justify-center">
          <span className="text-3xl sm:text-4xl font-bold tabular-nums text-[#7cc7e8] leading-tight">
            {wrappedStats.totalListens}
          </span>
          <span className="text-xs sm:text-sm font-medium text-[#7cc7e8] mt-1">
            {wrappedStats.totalListens === 1 ? 'listen' : 'listens'}
          </span>
        </div>
        <div className="rounded-xl border border-[#2a3645] bg-[#131e2c]/60 p-4 sm:p-5 min-h-[80px] flex flex-col items-center justify-center">
          <span className="text-3xl sm:text-4xl font-bold tabular-nums text-white leading-tight">
            {wrappedStats.uniqueAlbums}
          </span>
          <span className="text-xs sm:text-sm font-medium text-stone-400 mt-1">
            {wrappedStats.uniqueAlbums === 1 ? 'album' : 'albums'}
          </span>
        </div>
        <div className="rounded-xl border border-[#2a3645] bg-[#131e2c]/60 p-4 sm:p-5 min-h-[80px] flex flex-col items-center justify-center">
          <span className="text-3xl sm:text-4xl font-bold tabular-nums text-white leading-tight">
            {wrappedStats.uniqueArtists}
          </span>
          <span className="text-xs sm:text-sm font-medium text-stone-400 mt-1">
            {wrappedStats.uniqueArtists === 1 ? 'artist' : 'artists'}
          </span>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setPeriod({ year, month, week: null })}
          className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors ${
            week == null
              ? "bg-[#7cc7e8]/15 border-[#7cc7e8]/50 text-[#7cc7e8]"
              : "bg-[#1f2b3a] border-[#2a3645] text-stone-400 hover:text-white"
          }`}
        >
          Full month
        </button>
        {weeksAvailable.map((w) => (
          <button
            key={w}
            type="button"
            onClick={() => setPeriod({ year, month, week: w })}
            title={weekRangeLabel(w, month, year)}
            className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors ${
              week === w
                ? "bg-[#7cc7e8]/15 border-[#7cc7e8]/50 text-[#7cc7e8]"
                : "bg-[#1f2b3a] border-[#2a3645] text-stone-400 hover:text-white"
            }`}
          >
            Week {w}
          </button>
        ))}
      </div>

      {week != null && (
        <p className="mt-2 text-xs text-stone-400">
          {weekRangeLabel(week, month, year)}
        </p>
      )}

      <div className="mt-8 space-y-3 sm:space-y-4">
        {loading && (
          <p className="text-stone-400 text-sm text-center py-4">Updating...</p>
        )}
        {!loading && albums.length === 0 && (
          <div className="py-14 text-center bg-[#131e2c]/50 border border-[#2a3645] rounded-xl">
            <p className="text-stone-400 text-sm">No listens in this period</p>
          </div>
        )}

        {/* #1 — Protagonist card */}
        {albums.length > 0 && (() => {
          const first = albums[0];
          return (
            <Link
              key={`${first.rank}-${first.albumId}`}
              href={`/album/${first.albumId}`}
              className="group flex items-start gap-4 sm:gap-5 rounded-xl p-4 sm:p-5 bg-[#131e2c] border-2 border-[#7cc7e8]/60 shadow-[0_0_24px_-8px_rgba(124,199,232,0.35)] transition-colors hover:border-[#7cc7e8] hover:shadow-[0_0_32px_-6px_rgba(124,199,232,0.45)] min-w-0"
            >
              <span className="w-10 sm:w-12 flex-shrink-0 text-center font-bold tabular-nums text-3xl sm:text-4xl text-[#7cc7e8] leading-none">
                {first.rank}
              </span>
              <div className="rounded-lg overflow-hidden bg-[#1f2b3a] flex-shrink-0 relative w-28 h-28 sm:w-32 sm:h-32">
                {first.cover && (
                  <Image
                    src={first.cover}
                    alt={first.title}
                    fill
                    className="object-cover"
                    sizes="128px"
                  />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs uppercase tracking-widest text-[#7cc7e8] font-bold mb-1">
                  #1 this period
                </p>
                <p className="font-semibold text-white truncate group-hover:text-[#7cc7e8] transition-colors text-base sm:text-lg">
                  {first.title}
                </p>
                <p className="text-sm text-stone-400 truncate mt-0.5">{first.artist}</p>
              </div>
              <div className="flex flex-col items-end flex-shrink-0 gap-1">
                <span className="text-xl sm:text-2xl font-bold text-[#7cc7e8] tabular-nums">
                  ×{first.count}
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
        {albums.slice(1).map((item) => (
          <Link
            key={`${item.rank}-${item.albumId}`}
            href={`/album/${item.albumId}`}
            className="group flex items-center gap-3 sm:gap-4 rounded-xl p-3 sm:p-4 bg-[#131e2c]/60 border border-[#2a3645] hover:border-[#3d5068] transition-colors min-w-0"
          >
            <span className="w-8 sm:w-10 flex-shrink-0 text-center font-bold tabular-nums text-stone-400 text-sm sm:text-base">
              {item.rank}
            </span>
            <div className="rounded-lg overflow-hidden bg-[#1f2b3a] flex-shrink-0 w-14 h-14 sm:w-16 sm:h-16">
              {item.cover && (
                <Image
                  src={item.cover}
                  alt={item.title}
                  fill
                  className="object-cover"
                  sizes="64px"
                />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-white truncate group-hover:text-[#7cc7e8] transition-colors text-sm">
                {item.title}
              </p>
              <p className="text-xs text-stone-400 truncate mt-0.5">{item.artist}</p>
            </div>
            <div className="flex flex-col items-end flex-shrink-0 gap-0.5">
              <span className="text-xs sm:text-sm font-bold text-[#7cc7e8] tabular-nums">
                ×{item.count}
              </span>
              {item.rating != null && (
                <span className="text-xs text-yellow-400">
                  ★ {Number(item.rating).toFixed(1)}
                </span>
              )}
            </div>
          </Link>
        ))}
      </div>

      {wrappedOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-6"
          onClick={() => setWrappedOpen(false)}
        >
          <div
            className="w-full sm:max-w-md bg-[#131e2c] border border-[#2a3645] rounded-t-2xl sm:rounded-xl shadow-2xl overflow-hidden max-h-[min(94vh,900px)] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#2a3645]">
              <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                {week != null
                  ? `Week ${week} · ${data?.label}`
                  : `${data?.label} Wrapped`}
              </h3>
              <button
                type="button"
                onClick={() => setWrappedOpen(false)}
                className="text-stone-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="px-4 pt-3 flex gap-2" role="group" aria-label="Flyer">
              {[["albums", "Albums"], ["artists", "Artists"]].map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => onPickKind(kind)}
                  disabled={wrappedLoading}
                  aria-pressed={wrappedKind === kind}
                  className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors disabled:opacity-60 ${
                    wrappedKind === kind
                      ? "bg-[#7cc7e8]/15 border-[#7cc7e8]/50 text-[#7cc7e8]"
                      : "bg-[#1f2b3a] border-[#2a3645] text-stone-400 hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="px-4 py-3 border-b border-[#2a3645]">
              <p className="text-xs uppercase tracking-wider text-stone-400 mb-2">
                Color
              </p>
              <div className="flex flex-wrap gap-2">
                {Object.entries(YEARLY_THEMES).map(([id, theme]) => (
                  <button
                    key={id}
                    type="button"
                    title={theme.label}
                    onClick={() => onPickTheme(id)}
                    disabled={wrappedLoading}
                    aria-pressed={wrappedTheme === id}
                    className={`w-8 h-8 rounded-full border-2 transition-transform ${
                      wrappedTheme === id
                        ? "border-white scale-110"
                        : "border-[#2a3645] hover:border-stone-400"
                    }`}
                    style={{ backgroundColor: theme.accent }}
                    aria-label={theme.label}
                  />
                ))}
              </div>
            </div>

            <div className="overflow-y-auto px-4 py-4 sm:px-5 sm:py-5 flex justify-center items-start bg-[#0a0f16] min-h-[200px] flex-1">
              {wrappedLoading && (
                <p className="text-stone-400 text-sm py-14">Generating...</p>
              )}
              {!wrappedLoading && wrappedUrl && (
                <div className="flex flex-col items-center gap-2 min-w-0">
                  <img
                    src={wrappedUrl}
                    alt="Wrapped"
                    className="w-auto max-w-full max-h-[56vh] aspect-[9/16] rounded-xl border border-[#2a3645] shadow-lg shadow-black/40"
                  />
                  {photoWait && wrappedKind === "artists" && (
                    <p role="status" className="text-xs text-stone-400 text-center">
                      Some artist photos are still loading. The image will update on its own.
                    </p>
                  )}
                </div>
              )}
              {!wrappedLoading && !wrappedUrl && (
                <p className="text-stone-400 text-sm py-14">
                  Could not generate image
                </p>
              )}
            </div>

            <div className="p-4 sm:p-5 border-t border-[#2a3645] space-y-2 flex-shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {shareMsg && (
                <p className="text-center text-xs text-[#7cc7e8]">{shareMsg}</p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={shareWrapped}
                  disabled={!wrappedUrl || shareBusy || wrappedLoading}
                  className="flex-1 text-sm font-semibold py-3 rounded-xl bg-[#7cc7e8] text-[#0a121c] hover:bg-[#a5d8f0] disabled:opacity-40"
                >
                  {shareBusy ? "Sharing…" : "Share"}
                </button>
                <button
                  type="button"
                  onClick={downloadWrapped}
                  disabled={!wrappedUrl}
                  className="flex-1 text-sm font-semibold py-3 rounded-xl border border-[#2a3645] text-stone-200 hover:border-[#7cc7e8]/50 disabled:opacity-40"
                >
                  Download
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isOwner && (
        <ImportLogsModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          onImported={() => {
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </main>
  );
}

function MonthlyTopPageInner({ params }) {
  const raw = typeof params?.then === "function" ? null : params?.username;
  const [username, setUsername] = useState(raw);

  useEffect(() => {
    if (params && typeof params.then === "function") {
      params.then((p) => setUsername(p.username));
    } else if (params?.username) {
      setUsername(params.username);
    }
  }, [params]);

  const { user } = useAuth();

  if (!username) {
    return (
      <div className="flex flex-col min-h-screen bg-[#0a0f16]">
        <Header user={user} />
        <div className="flex-1 flex items-center justify-center">
          <LoadingSpinner message="Loading..." />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-[#0a0f16] text-[#f0f9ff] overflow-x-hidden">
      <Header user={user} />
      <Suspense
        fallback={
          <div className="flex-1 flex items-center justify-center py-20">
            <LoadingSpinner message="Loading monthly top..." />
          </div>
        }
      >
        <MonthlyTopContent username={username} />
      </Suspense>
      <Footer />
    </div>
  );
}

export default function MonthlyTopPage({ params }) {
  return <MonthlyTopPageInner params={params} />;
}
