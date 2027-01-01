"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import YearlyWrappedGallery from "@/components/yearly/YearlyWrappedGallery";
import Vinyl from "@/components/yearly/Vinyl";
import MatchStories from "@/components/yearly/MatchStories";
import CompareFriends from "@/components/yearly/CompareFriends";
import Face from "@/components/yearly/Face";
import { countRounds, gameRounds, yearMatch } from "@/lib/yearMatch";
import { primaryButton, secondaryButton } from "@/components/ui";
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
const focus = " focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#7cc7e8]";
const albumHref = (album) => "/album/" + encodeURIComponent(album.albumId);
const listens = (count) => fmt(count) + (count === 1 ? " listen" : " listens");
const differentAlbums = (count) => fmt(count) + (count === 1 ? " different album" : " different albums");
// Phones get a pyramid instead of a long list: the first ones bigger, centered rows below.
const podium = "flex flex-wrap justify-center gap-x-3 gap-y-6 md:gap-x-4";
const half = "w-[calc(50%-6px)]";
const third = "w-[calc((100%-24px)/3)]";
const fifth = " md:w-[calc((100%-64px)/5)]";
// Long names take two lines and then "…", even without spaces to break on.
const clamp = "line-clamp-2 [overflow-wrap:anywhere]";
const moreButton = "min-h-[44px] rounded-full border border-[#2a3645] bg-[#131e2c] px-6 text-xs font-semibold text-stone-200 hover:border-[#7cc7e8]/50" + focus;

function SectionTitle({ id, kicker, title }) {
  return (
    <div className="mb-5 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#7cc7e8]">{kicker}</p>
      <h2 id={id} className="mt-1 text-lg font-bold tracking-tight text-white sm:text-xl">{title}</h2>
    </div>
  );
}

function Cover({ src, sizes, className = "" }) {
  return (
    <div className={"relative aspect-square overflow-hidden bg-[#1f2b3a] " + className}>
      {src && <Image src={src} alt="" fill sizes={sizes} className="object-cover" />}
    </div>
  );
}

// Artists are round, records are square: the same rule as the share images.
function Portrait({ name, src, className }) {
  return (
    <div className={"relative mx-auto flex aspect-square items-center justify-center overflow-hidden rounded-full bg-[#183143] " + className}>
      <span aria-hidden="true" className="text-3xl font-extrabold text-[#7cc7e8]">{Array.from(name)[0]?.toUpperCase()}</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />}
    </div>
  );
}

// One record, the same everywhere in the ranking: cover, name, artist and listens.
function AlbumTile({ album, sizes }) {
  return (
    <Link href={albumHref(album)} className={"group block min-w-0" + focus}>
      <div className="relative">
        <Cover src={album.cover} sizes={sizes} className="rounded-lg" />
        <span className="absolute left-0 top-0 rounded-br-lg rounded-tl-lg bg-[#0a0f16]/90 px-2 py-0.5 text-sm font-extrabold tabular-nums text-[#7cc7e8]">{album.rank}</span>
      </div>
      <p title={album.title} className={"mt-2 text-sm font-semibold leading-snug text-white group-hover:text-[#7cc7e8] " + clamp}>{album.title}</p>
      <p className="truncate text-xs text-stone-400">{album.artist}</p>
      <p className="mt-0.5 text-xs font-bold tabular-nums text-[#7cc7e8]">{listens(album.count)}</p>
    </Link>
  );
}

// An artist's name and picture lead to their page once the saved id is known.
function ArtistLink({ id, className, children }) {
  return id
    ? <Link href={"/artist/" + id} prefetch={false} className={"group " + className + focus}>{children}</Link>
    : <div className={className}>{children}</div>;
}

// The viewer's year next to this one. Both come from the same API, which applies privacy.
function YearMatch({ theirs, viewer }) {
  const [own, setOwn] = useState(null);
  // null, or where the stories start and the rounds drawn for this visit.
  const [playing, setPlaying] = useState(null);
  useEffect(() => {
    let cancelled = false;
    setOwn(null);
    api.getYearlyTop(viewer, { year: theirs.year })
      .then((result) => { if (!cancelled) setOwn(result); })
      .catch(() => {}); // Without it the page is simply theirs.
    return () => { cancelled = true; };
  }, [viewer, theirs.year]);

  const match = useMemo(() => (own?.summary?.totalListens ? yearMatch(theirs, own) : null), [theirs, own]);
  if (!match) return null;
  const { records } = match;
  const canPlay = gameRounds(match).length > 0 || countRounds(match).length > 0;
  function open(game) {
    const rounds = { guess: gameRounds(match), counts: countRounds(match) };
    setPlaying({ rounds, start: game ? (rounds.guess.length ? "guess" : "counts") : "verdict" });
  }

  // One slim strip: the fun is inside, the page stays about this person's year.
  return (
    <section aria-label={`You and @${theirs.username}`}
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-[#2a3645] bg-[#131e2c] px-4 py-3">
      <div aria-hidden="true" className="flex shrink-0 -space-x-3">
        <Face src={match.yourAvatar} name={match.you} you className="z-10 w-11" />
        <Face src={match.theirAvatar} name={match.them} className="w-11" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-white">You and @{theirs.username}: {match.verdict}</p>
        <p className="text-xs text-stone-400">{records.length} {records.length === 1 ? "record" : "records"} in common</p>
      </div>
      <div className="flex w-full gap-2 sm:w-auto">
        <button type="button" onClick={() => open(false)} className={primaryButton + " flex-1 sm:flex-none"}>See the match</button>
        {canPlay && <button type="button" onClick={() => open(true)} className={secondaryButton + " flex-1 sm:flex-none"}>Play</button>}
      </div>
      {playing && <MatchStories match={match} rounds={playing.rounds} start={playing.start} onClose={() => setPlaying(null)} />}
    </section>
  );
}

function Activity({ monthly }) {
  const months = Array.from({ length: 12 }, (_, i) =>
    monthly.find((entry) => entry.month === i + 1) || { month: i + 1, listens: 0 });
  const max = Math.max(1, ...months.map((m) => m.listens));
  const peak = months.find((m) => m.listens === max);
  return (
    <section aria-label="Monthly listening activity">
      <SectionTitle kicker="Month by month"
        title={peak?.listens ? MONTH_NAMES[peak.month - 1] + " was the loudest" : "Listening through the year"} />
      <div className="grid grid-cols-12 items-end gap-1 sm:gap-3" aria-hidden="true">
        {months.map((m) => (
          <div key={m.month} title={MONTH_NAMES[m.month - 1] + ": " + listens(m.listens)}
            className="flex min-w-0 flex-col items-center gap-2">
            <div className="flex h-28 w-full flex-col items-center justify-end gap-1">
              {m.listens > 0 && <span className={"text-xs tabular-nums " +
                (m.listens === max ? "font-bold text-[#7cc7e8]" : "text-stone-400")}>{m.listens}</span>}
              <div className={"w-full max-w-[34px] rounded-t " +
                (m.listens === max && m.listens > 0 ? "bg-[#7cc7e8]" : "bg-[#2a3645]")}
                style={{ height: m.listens ? Math.max(4, m.listens / max * 82) + "%" : "2px" }} />
            </div>
            <span className="text-xs text-stone-400">{MONTHS[m.month - 1]}</span>
          </div>
        ))}
      </div>
      <ol className="sr-only" aria-label="Monthly listening totals">
        {months.map((m) => <li key={m.month}>
          {MONTH_NAMES[m.month - 1]}: {fmt(m.listens)} total listens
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
  const [allArtists, setAllArtists] = useState(false);
  const albumsSection = useRef(null);
  const artistsSection = useRef(null);
  const [shareMessage, setShareMessage] = useState("");
  const [wrappedOpen, setWrappedOpen] = useState(false);
  // Artist photos and the first and last record come with the Wrapped data.
  const [extra, setExtra] = useState(null);
  const [seen, setSeen] = useState(false);
  const { user: viewer, loading: authLoading } = useAuth();

  useEffect(() => {
    if (!username) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setData(null);
    setAllAlbums(false);
    setAllArtists(false);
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

  useEffect(() => {
    setExtra(null);
    if (!data?.summary?.totalListens) return;
    const controller = new AbortController();
    const options = { year: data.year, signal: controller.signal };
    (async () => {
      let result = await api.getYearlyWrapped(data.username, options);
      setExtra(result);
      if (viewer?.username === data.username && result.artists.some((a) => !a.photo)) {
        result = await api.getYearlyWrapped(data.username, { ...options, fetchPhotos: true });
        setExtra(result);
      }
    })().catch(() => {}); // The page works without them.
    return () => controller.abort();
  }, [data, viewer?.username]);

  // Remembered on this device only.
  const seenKey = data ? "tornamesa:wrapped-seen:" + data.username + ":" + data.year : null;
  useEffect(() => {
    let value = false;
    try { value = !!seenKey && window.localStorage.getItem(seenKey) === "1"; } catch {}
    setSeen(value);
  }, [seenKey]);
  const markSeen = useCallback(() => {
    setSeen(true);
    try { window.localStorage.setItem(seenKey, "1"); } catch {}
  }, [seenKey]);

  const s = data?.summary;
  const albums = data?.albums || [];
  const rated = data?.bestRated || [];
  const artists = data?.topArtists || [];
  const years = data?.availableYears || [];
  const countItems = [
    ["Different albums", s?.uniqueAlbums],
    ["Artists", s?.uniqueArtists],
    ["First-time albums", s?.discoveries],
    ["Repeat listens", s?.repeatListens],
  ];
  const mine = !!data && viewer?.username === data.username;
  const whose = mine ? "Your" : data ? "@" + data.username + "’s" : "";
  const topAlbum = albums[0];
  const topArtist = artists[0];
  const savedArtist = (name) => extra?.artists.find((a) => a.name === name);
  const photoOf = (name) => savedArtist(name)?.photo;

  // Closing a long list brings you back to its start instead of leaving you far below.
  function toggle(open, setOpen, section) {
    setOpen(!open);
    if (open) section.current?.scrollIntoView({ block: "start" });
  }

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

  if (loading || authLoading) return <div className="flex flex-1 items-center justify-center py-20">
    <LoadingSpinner message="Loading yearly top..." />
  </div>;
  if (error || !data) return <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-12">
    <ErrorMessage message={error || "Could not load yearly top"} />
  </div>;

  // Only the owner is kept from spoilers, and only until the story is watched.
  const teaser = mine && !seen && s?.totalListens > 0;

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 overflow-x-hidden px-4 py-6 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={root(data.username)} className={"text-xs text-stone-400 hover:text-[#7cc7e8]" + focus}>
          ← @{data.username}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="year-top-year" className="sr-only">Choose year</label>
          <select id="year-top-year" value={data.year} onChange={(event) => router.push(
            root(data.username) + "/yearly-top?year=" + event.target.value)}
            className="rounded-full border border-[#2a3645] bg-[#131e2c] px-3 py-2 text-xs font-semibold text-white outline-none focus:border-[#7cc7e8] focus-visible:ring-2 focus-visible:ring-[#7cc7e8]">
            {years.map((year) => <option value={year} key={year}>{year}</option>)}
          </select>
          <button type="button" onClick={share}
            className={"rounded-full border border-[#2a3645] bg-[#131e2c] px-3 py-2 text-xs font-semibold text-[#7cc7e8] hover:border-[#7cc7e8]/40" + focus}>
            Share link
          </button>
        </div>
      </div>
      {shareMessage && <p role="status" className="mt-2 text-right text-xs text-[#7cc7e8]">{shareMessage}</p>}
      <nav aria-label="Top periods" className="mt-4 flex justify-center gap-1 border-b border-[#2a3645] text-xs font-semibold">
        <Link href={root(data.username) + "/monthly-top"}
          className={"px-4 py-3 text-stone-400 hover:text-white" + focus}>Monthly</Link>
        <span aria-current="page" className="border-b-2 border-[#7cc7e8] px-4 py-3 text-[#7cc7e8]">Yearly</span>
      </nav>

      {/* The event's cover: the year's records behind the year itself. */}
      <section aria-label="Year in review" className="relative mt-6 overflow-hidden rounded-xl border border-[#2a3645] bg-[#131e2c]">
        {!teaser && albums.length >= 4 && <div aria-hidden="true" className="absolute inset-0 grid grid-cols-4 content-start opacity-50 sm:grid-cols-6">
          {albums.slice(0, 24).map((album) => <Cover key={album.albumId} src={album.cover} sizes="150px" />)}
        </div>}
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-[#0a0f16]/40 via-[#0a0f16]/75 to-[#0a0f16]" />
        <div className="relative px-5 py-8 text-center sm:py-10">
          <h1 className="text-xs font-semibold uppercase tracking-[0.35em] text-[#7cc7e8]">{whose} year in records</h1>
          <p className="mt-2 text-5xl font-extrabold leading-none tracking-tight text-white sm:text-6xl">{data.year}</p>
          {s?.totalListens > 0 ? <>
            <p className="mt-2 text-sm text-stone-300">
              <span className="text-base font-extrabold tabular-nums text-white">{fmt(s.totalListens)}</span> total album listens
            </p>
            <button type="button" aria-haspopup="dialog" onClick={() => setWrappedOpen(true)}
              className={"mt-5 rounded-full bg-[#7cc7e8] px-6 py-2.5 text-sm font-bold text-[#0a0f16] hover:bg-[#9ddbf2]" + focus}>
              {seen ? "↻ Replay Liner Notes" : "▶ Open Liner Notes"}
            </button>
          </> : <p className="mt-4 text-sm text-stone-300">No albums logged in {data.year}. Choose another year.</p>}
        </div>
      </section>
      {wrappedOpen && <YearlyWrappedGallery onSeen={markSeen}
        key={[data.username, data.year, viewer?.id || viewer?.username || "guest"].join(":")}
        username={data.username} year={data.year} onClose={() => setWrappedOpen(false)} />}

      {teaser && <section aria-labelledby="yearly-peek" className="mt-14 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#7cc7e8]">Sneak peek</p>
        <h2 id="yearly-peek" className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Your Liner Notes are ready</h2>
        <ul className="mx-auto mt-8 max-w-md divide-y divide-[#2a3645] border-y border-[#2a3645] text-stone-300">
          <li className="py-4">You played <strong className="text-white">{fmt(s.uniqueAlbums)} different albums</strong></li>
          <li className="py-4">From <strong className="text-white">{fmt(s.uniqueArtists)} artists</strong></li>
          <li className="py-4"><strong className="text-white">{fmt(s.discoveries)}</strong> of those records were new to you</li>
          <li className="py-4">One of them is your album of the year. Press play to meet it.</li>
        </ul>
      </section>}

      {s?.totalListens > 0 && !teaser && <div className="mt-8 space-y-12">
        {viewer?.username && !mine && <YearMatch theirs={data} viewer={viewer.username} />}
        {mine && <CompareFriends username={data.username} year={data.year} />}
        <dl className="grid grid-cols-2 gap-y-4 border-y border-[#2a3645] py-5 text-center sm:grid-cols-4">
          {countItems.map(([label, count]) => <div key={label} className="flex flex-col-reverse">
            <dt className="mt-1 text-xs text-stone-400">{label}</dt>
            <dd className="text-2xl font-extrabold tabular-nums tracking-tight text-white">{fmt(count)}</dd>
          </div>)}
        </dl>

        {topAlbum && <section aria-labelledby="yearly-winners">
          <SectionTitle id="yearly-winners" kicker="Number one" title="The record and the voice of the year" />
          <div className="mx-auto grid max-w-md grid-cols-2 items-start gap-5 pt-10 text-center sm:gap-10">
            <Link href={albumHref(topAlbum)} className={"group mx-auto block w-full min-w-0 max-w-[180px]" + focus}>
              <div className="relative">
                <Vinyl className="absolute inset-x-[6%] -top-[24%] motion-safe:animate-in motion-safe:slide-in-from-bottom-8 motion-safe:duration-1000" />
                <Cover src={topAlbum.cover} sizes="(min-width: 640px) 300px, 45vw" className="rounded-xl shadow-xl shadow-black/40" />
              </div>
              <p title={topAlbum.title} className={"mt-4 text-sm font-bold text-white group-hover:text-[#7cc7e8] sm:text-base " + clamp}>{topAlbum.title}</p>
              <p className={"text-xs text-stone-400 sm:text-sm " + clamp}>{topAlbum.artist}</p>
              <p className="text-xs font-bold tabular-nums text-[#7cc7e8] sm:text-sm">{listens(topAlbum.count)}</p>
            </Link>
            {topArtist && <ArtistLink id={savedArtist(topArtist.name)?.id} className="mx-auto block w-full min-w-0 max-w-[180px]">
              <Portrait name={topArtist.name} src={photoOf(topArtist.name)} className="w-full" />
              <p title={topArtist.name} className={"mt-4 text-sm font-bold text-white sm:text-base " + clamp}>{topArtist.name}</p>
              <p className="text-xs font-bold tabular-nums text-[#7cc7e8] sm:text-sm">{listens(topArtist.listens)}</p>
              <p className="text-xs text-stone-400 sm:text-sm">{differentAlbums(topArtist.albums)}</p>
            </ArtistLink>}
          </div>
        </section>}

        <section ref={albumsSection} aria-labelledby="yearly-albums" className="scroll-mt-24">
          <SectionTitle id="yearly-albums" kicker="On repeat" title={mine ? "The records you came back to" : "Records on repeat"} />
          <p className="-mt-5 mb-6 text-center text-xs text-stone-400">
            Top {albums.length} of {fmt(s?.uniqueAlbums)} albums
          </p>
          <div id="yearly-album-list">
            <ol className={podium}>
              {albums.slice(0, 10).map((album, index) => <li key={album.albumId}
                className={"min-w-0 " + (index < 2 ? half : third) + fifth}>
                <AlbumTile album={album} sizes={"(min-width: 768px) 170px, " + (index < 2 ? "45vw" : "30vw")} />
              </li>)}
            </ol>
            {allAlbums && <ol start={11}
              className="mt-6 grid grid-cols-3 gap-x-3 gap-y-6 border-t border-[#2a3645] pt-6 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4 motion-safe:duration-500 sm:grid-cols-5 md:grid-cols-8">
              {albums.slice(10).map((album) => <li key={album.albumId} className="min-w-0"><AlbumTile album={album} sizes="(min-width: 768px) 110px, 30vw" /></li>)}
            </ol>}
          </div>
          {albums.length > 10 && <div className="mt-8 text-center">
            <button type="button" aria-controls="yearly-album-list" aria-expanded={allAlbums}
              onClick={() => toggle(allAlbums, setAllAlbums, albumsSection)} className={moreButton}>
              {allAlbums ? "Show less" : "Show top " + albums.length + " albums"}
            </button>
          </div>}
        </section>

        {artists.length > 0 && <section ref={artistsSection} aria-labelledby="yearly-artists" className="scroll-mt-24">
          <SectionTitle id="yearly-artists" kicker="Top artists" title="Voices of the year" />
          <ol id="yearly-artist-list" className={podium}>
            {artists.slice(0, allArtists ? 10 : 5).map((artist, index) => <li key={artist.name}
              className={"min-w-0 text-center " + (index < 2 ? half : third) + fifth +
                (index >= 5 ? " motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4 motion-safe:duration-500" : "")}>
              <ArtistLink id={savedArtist(artist.name)?.id} className="block">
                <span className="relative mx-auto block w-full max-w-[140px]">
                  <Portrait name={artist.name} src={photoOf(artist.name)} className="w-full" />
                  <span className="absolute left-0 top-0 flex h-7 w-7 items-center justify-center rounded-full bg-[#0a0f16] text-sm font-extrabold text-[#7cc7e8]">{index + 1}</span>
                </span>
                <span title={artist.name} className={"mt-2 text-sm font-semibold leading-snug text-white group-hover:text-[#7cc7e8] " + clamp}>{artist.name}</span>
                <span className="block text-xs font-bold tabular-nums text-[#7cc7e8]">{listens(artist.listens)}</span>
                <span className="block text-xs tabular-nums text-stone-400">{differentAlbums(artist.albums)}</span>
              </ArtistLink>
            </li>)}
          </ol>
          {artists.length > 5 && <div className="mt-8 text-center">
            <button type="button" aria-controls="yearly-artist-list" aria-expanded={allArtists}
              onClick={() => toggle(allArtists, setAllArtists, artistsSection)} className={moreButton}>
              {allArtists ? "Show less" : "Show more artists"}
            </button>
          </div>}
        </section>}

        <Activity monthly={data.monthly || []} />

        {extra?.first && extra?.last && <section aria-labelledby="yearly-sides">
          <SectionTitle id="yearly-sides" kicker="First and last" title="First spin, last spin" />
          <div className="grid grid-cols-2 gap-5 sm:gap-14">
            {[["Side A", extra.first, "ml-auto"], ["Side B", extra.last, "mr-auto"]].map(([label, item, side]) =>
              <Link key={label} href={item.id ? albumHref({ albumId: item.id }) : "#"}
                className={"group block w-full min-w-0 max-w-[150px] text-center " + side + focus}>
                <Cover src={item.cover} sizes="(min-width: 640px) 240px, 45vw" className="rounded-xl" />
                <p className="mt-3 text-xs font-semibold uppercase tracking-[0.25em] text-[#7cc7e8]">
                  {label} · {MONTHS[Number(item.date.slice(5, 7)) - 1]} {Number(item.date.slice(8, 10))}
                </p>
                <p title={item.title} className={"mt-1 text-sm font-semibold text-white group-hover:text-[#7cc7e8] " + clamp}>{item.title}</p>
                <p className={"text-xs text-stone-400 " + clamp}>{item.artist}</p>
              </Link>)}
          </div>
        </section>}

        {rated.length > 0 && <section aria-labelledby="yearly-rated">
          <SectionTitle id="yearly-rated" kicker={mine ? "Your ratings" : "Ratings"} title="Highest rated" />
          <ul className={podium}>
            {rated.map((album, index) => <li key={album.albumId} className={"min-w-0 " + (index < 2 ? half : third) + fifth}>
              <Link href={albumHref(album)} className={"group block text-center" + focus}>
                <Cover src={album.cover} sizes="(min-width: 768px) 170px, 45vw" className="rounded-lg" />
                <p className="mt-2 text-sm font-bold text-yellow-400">★ {Number(album.rating).toFixed(1)}</p>
                <p title={album.title} className={"text-xs text-white group-hover:text-[#7cc7e8] " + clamp}>{album.title}</p>
              </Link>
            </li>)}
          </ul>
        </section>}

      </div>}

      <p className="mt-12 text-center text-xs leading-5 text-stone-400">
        First-time albums are albums first logged during {data.year}. Imported listens count in their assigned months.
        Shared links respect privacy settings.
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
