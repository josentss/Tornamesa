'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useAuth } from '@/context/AuthContext';
import { Header, Footer } from '@/components/shared';
import StatusScreen, { primaryAction, secondaryAction } from '@/components/StatusScreen';
import ArtistSkeleton from '@/components/artist/ArtistSkeleton';
import { appendArtistPage, releaseRows, releaseSubtitle, nextReleaseAction, revealReleaseIds } from '@/lib/artistDiscography.mjs';

async function fetchPage(id, offset, source, group, signal) {
  const response = await fetch(`/api/artists/${encodeURIComponent(id)}?offset=${offset}&source=${source}&group=${group}`, { cache: 'no-store', signal });
  if (!response.ok) {
    const error = new Error('Artist information is unavailable');
    error.status = response.status;
    const retryAfter = Number(response.headers.get('Retry-After'));
    error.retryAfter = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null;
    throw error;
  }
  return response.json();
}

function AlbumCard({ album }) {
  return (
    <article className="w-[136px] sm:w-[160px] md:w-auto md:min-w-0 shrink-0 snap-start">
      <Link href={`/album/${album.id}`} prefetch={false} className="group block" title={album.title}>
        <div className="aspect-square rounded-md md:rounded-lg overflow-hidden border border-[#2a3645] bg-[#131e2c] group-hover:border-[#7cc7e8]/50 transition-colors">
          {album.coverUrl ? (
            <Image src={album.coverUrl} alt={album.title} width={300} height={300}
              sizes="(max-width: 640px) 136px, (max-width: 767px) 160px, 20vw" unoptimized
              className="w-full h-full object-contain" />
          ) : <div className="h-full flex items-center justify-center text-stone-500 text-xs">No cover</div>}
        </div>
        <p className="text-xs sm:text-sm font-semibold leading-snug break-words mt-2 line-clamp-2 group-hover:text-[#7cc7e8] transition-colors">{album.title}</p>
      </Link>
      <p className="text-[11px] sm:text-xs text-stone-400 leading-relaxed mt-1">{releaseSubtitle(album) || album.artist}</p>
    </article>
  );
}

function ReleaseRows({ albums }) {
  return (
    <div className="space-y-5 sm:space-y-6 mt-4 min-w-0">
      {releaseRows(albums).map((row, index) => (
        <div key={index} tabIndex={0} aria-label={`Releases ${index * 5 + 1} to ${index * 5 + row.length}`}
          className="flex gap-3 overflow-x-auto overscroll-x-contain snap-x snap-proximity pb-2 focus-visible:outline-[#7cc7e8] md:grid md:grid-cols-5 md:gap-5 md:overflow-visible md:pb-0">
          {row.map(album => <AlbumCard key={album.id} album={album} />)}
        </div>
      ))}
    </div>
  );
}

// Each shelf owns its data, visible IDs, cursor, error and retry deadline.
// No tab switching or shared cursor; no automatic pagination or retry loops.
function useArtistSection(id, group, enabled = true) {
  const [page, setPage] = useState(null);
  const [visibleIds, setVisibleIds] = useState([]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [emptyPage, setEmptyPage] = useState(false);
  const [retryUntil, setRetryUntil] = useState(0);
  const [clock, setClock] = useState(0);
  const pageRef = useRef(null);
  const requestRef = useRef(null);
  const remaining = Math.max(0, Math.ceil((retryUntil - clock) / 1000));

  const holdRetry = useCallback((seconds) => {
    const now = Date.now();
    setClock(now);
    setRetryUntil(old => Math.max(old, now + Math.min(86400, Math.max(1, seconds || 30)) * 1000));
  }, []);

  useEffect(() => {
    if (!retryUntil || retryUntil <= Date.now()) return;
    const tick = () => setClock(Date.now());
    tick();
    const interval = setInterval(() => {
      tick();
      if (Date.now() >= retryUntil) clearInterval(interval);
    }, 1000);
    return () => clearInterval(interval);
  }, [retryUntil]);

  const load = useCallback(async (action = 'initial') => {
    if (requestRef.current) return;
    const previous = pageRef.current;
    if (action === 'next' && (!previous || previous.nextOffset == null)) return;
    const source = action === 'next' ? previous.source : 'spotify';
    const offset = action === 'next' ? previous.nextOffset : 0;
    const controller = new AbortController();
    requestRef.current = controller;
    setBusy(true);
    setError(null);
    setEmptyPage(false);
    try {
      const result = await fetchPage(id, offset, source, group, controller.signal);
      if (controller.signal.aborted) return;
      if (source === 'spotify' && result.limited) {
        holdRetry(result.retryAfter || 30);
        // A continuation or a refresh of an existing fallback may not erase
        // loaded pages, reset their cursor, or change their source.
        if (previous) return;
      }
      let updated = result;
      if (action === 'next') {
        updated = appendArtistPage(previous, result);
        if (updated === previous) {
          setError(new Error('Invalid release page'));
          return;
        }
        setEmptyPage(updated.albums.length === previous.albums.length && updated.nextOffset !== null);
      }
      if (source === 'spotify' && !result.limited) setRetryUntil(0);
      pageRef.current = updated;
      setPage(updated);
      setVisibleIds(ids => revealReleaseIds(updated, action === 'next' ? ids : []));
    } catch (err) {
      if (!controller.signal.aborted) {
        if (err.status === 429) {
          holdRetry(err.retryAfter || 30);
          if (!previous) setError(err);
        } else setError(err);
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
  }, [id, group, holdRetry]);

  useEffect(() => {
    if (!enabled) return;
    load('initial');
    return () => {
      requestRef.current?.abort();
      requestRef.current = null;
    };
  }, [enabled, load]);

  const action = nextReleaseAction(page, visibleIds.length);
  function showMore() {
    if (busy) return;
    if (action === 'reveal') {
      setVisibleIds(ids => revealReleaseIds(page, ids));
      setEmptyPage(false);
    } else if (action === 'fetch' && (page.source === 'local' || remaining === 0)) load('next');
  }
  return { page, visibleIds, error, busy, emptyPage, remaining, action, showMore,
    showLess: () => { if (page && !busy) setVisibleIds(revealReleaseIds(page)); },
    retry: () => { if (!remaining && !busy) load(page ? 'refresh' : 'initial'); } };
}

function ReleaseSection({ title, group, section }) {
  const { page, visibleIds, busy, error, emptyPage, remaining, action, showMore, showLess, retry } = section;
  const fallback = page?.source === 'local';
  const hideUnclassified = fallback && group === 'single';
  const visible = new Set(visibleIds);
  const albums = hideUnclassified ? [] : (page?.albums || []).filter(album => visible.has(album.id));
  const waitingForRemote = action !== 'reveal' && page?.source !== 'local' && remaining > 0;
  const canShowMore = !!page && !hideUnclassified && action !== 'done';
  return (
    <section className="min-w-0" aria-label={title}>
      <h3 className="text-base sm:text-lg font-semibold tracking-tight">{title}</h3>
      {!page ? (
        <div className="mt-4 text-sm text-stone-400" role="status">
          {busy || (!error && !remaining) ? 'Loading releases…' : (
            <button type="button" onClick={retry} disabled={busy || remaining > 0} className={`${secondaryAction} disabled:opacity-50`}>
              {remaining > 0 ? `Try again in ${remaining}s` : 'Try again'}
            </button>
          )}
        </div>
      ) : <>
        {fallback && (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-stone-400" role="status">
            {!hideUnclassified && albums.length > 0 && <span>Saved releases · type unverified</span>}
            <button type="button" onClick={retry} disabled={busy || remaining > 0}
              className="text-stone-300 hover:text-white hover:underline disabled:opacity-50">
              {busy ? 'Loading…' : remaining > 0 ? `Load releases in ${remaining}s` : 'Load Spotify releases'}
            </button>
          </div>
        )}
        {albums.length > 0 ? <ReleaseRows albums={albums} /> : !fallback && (
          <p className="mt-3 text-sm text-stone-400">{page.nextOffset !== null ? 'No matching releases on this page.' : 'No releases found.'}</p>
        )}
        {(canShowMore || albums.length > 5) && (
          <div className="mt-4 flex flex-wrap justify-center items-center gap-3">
            {canShowMore && <button type="button" onClick={showMore} disabled={busy || waitingForRemote}
              aria-label={`Show more ${title}`} className={`${secondaryAction} disabled:opacity-50`}>
              {busy ? 'Loading…' : waitingForRemote ? `Show more in ${remaining}s` : 'Show more'}
            </button>}
            {albums.length > 5 && <button type="button" disabled={busy} onClick={showLess} aria-label={`Show less ${title}`}
              className="text-xs text-stone-400 hover:text-stone-200 hover:underline disabled:opacity-50">Show less</button>}
          </div>
        )}
        {emptyPage && albums.length > 0 && <p role="status" className="mt-2 text-center text-xs text-stone-400">No additional matching releases on this page.</p>}
        {error && <p role="status" className="mt-2 text-center text-xs text-stone-400">Couldn't load releases. Try again.</p>}
      </>}
    </section>
  );
}

export default function ArtistPageClient({ id }) {
  const { user } = useAuth();
  const albums = useArtistSection(id, 'album');
  // The initial album request gets priority. The singles shelf is requested
  // once, after the first response, through the same shared budget/cache.
  const singles = useArtistSection(id, 'single', !!albums.page);
  const artist = singles.page && !singles.page.metadataStale ? singles.page.artist
    : albums.page?.artist || singles.page?.artist;
  const notFound = albums.error?.status === 404 || albums.error?.status === 400;
  return (
    <div className="flex flex-col min-h-screen bg-[#0a0f16] text-[#f0f9ff]">
      <Header user={user} />
      {!artist && (albums.error || albums.remaining > 0) ? (
        <StatusScreen title={notFound ? 'Artist not found' : "This artist didn't load"}
          description={notFound ? 'This artist is not yet in the Tornamesa catalog.' : 'Artist information is temporarily unavailable.'}>
          {!notFound && <button type="button" className={`${primaryAction} disabled:opacity-50`} disabled={albums.remaining > 0 || albums.busy} onClick={albums.retry}>
            {albums.remaining > 0 ? `Try again in ${albums.remaining}s` : 'Try again'}
          </button>}
          <Link href="/search" className={notFound ? primaryAction : secondaryAction}>Search albums</Link>
        </StatusScreen>
      ) : !artist ? <ArtistSkeleton /> : (
        <main className="w-full max-w-6xl flex-1 mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-8 pb-12 min-w-0">
          <section className="relative isolate overflow-hidden rounded-2xl bg-[#101923] px-4 py-6 sm:px-8 sm:py-8 flex items-center gap-4 sm:gap-8">
            {/* Ambient palette only: no scraped banner, image copy or blurred artwork. */}
            <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_18%_10%,#28475d_0%,transparent_70%)]" />
            <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-[#0a0f16]/80 to-transparent" />
            <div className="w-28 h-28 sm:w-40 sm:h-40 lg:w-48 lg:h-48 shrink-0 rounded-full overflow-hidden bg-[#131e2c] flex items-center justify-center">
              {artist.imageUrl ? (
                <Image src={artist.imageUrl} alt={artist.name} width={400} height={400} unoptimized
                  sizes="(max-width: 640px) 112px, (max-width: 1024px) 160px, 192px" className="w-full h-full object-cover rounded-full" />
              ) : <div className="text-3xl sm:text-5xl font-semibold text-[#7cc7e8]" aria-hidden="true">{artist.name.slice(0, 1)}</div>}
            </div>
            <div className="min-w-0">
              <h1 className="text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight break-words leading-tight">{artist.name}</h1>
              <a href={artist.spotifyUrl} target="_blank" rel="noopener noreferrer"
                className="inline-block text-sm text-stone-400 hover:text-stone-200 hover:underline mt-2">Open in Spotify ↗</a>
            </div>
          </section>
          <section className="mt-7 sm:mt-9 min-w-0" aria-label="Discography">
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">Discography</h2>
            <div className="mt-5 space-y-8 sm:space-y-10">
              <ReleaseSection title="Albums" group="album" section={albums} />
              <ReleaseSection title="Singles & EPs" group="single" section={singles} />
            </div>
            <div className="mt-8 flex justify-end">
              <a href={artist.spotifyUrl} target="_blank" rel="noopener noreferrer" className="p-2 inline-block" aria-label="Data and images from Spotify" title="Data and images from Spotify">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="https://prowly-prod.s3.eu-west-1.amazonaws.com/uploads/1036/assets/56128/large_Spotify_Logo_RGB_White.png"
                  width="92" height="28" alt="Spotify" referrerPolicy="no-referrer" className="w-[92px] h-auto" />
              </a>
            </div>
          </section>
        </main>
      )}
      <Footer />
    </div>
  );
}
