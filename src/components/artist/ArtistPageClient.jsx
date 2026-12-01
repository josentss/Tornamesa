'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { Header, Footer } from '@/components/shared';
import StatusScreen, { primaryAction, secondaryAction } from '@/components/StatusScreen';
import ArtistSkeleton from '@/components/artist/ArtistSkeleton';
import ArtistHeader from '@/components/artist/ArtistHeader';
import ReleaseRow from '@/components/artist/ReleaseRow';
import { emptyShelf, mergeReleasePage, needsRemoteSync, nextReleaseRequest } from '@/lib/artistDiscography.mjs';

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

// Each filter owns its releases, cursors, error, retry deadline and scroll
// position. No automatic pagination or retry loops.
function useArtistSection(id, group, enabled) {
  const [shelf, setShelf] = useState(emptyShelf);
  const [artist, setArtist] = useState(null);
  const [stale, setStale] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [emptyPage, setEmptyPage] = useState(false);
  const [retryUntil, setRetryUntil] = useState(0);
  const [clock, setClock] = useState(0);
  const shelfRef = useRef(shelf);
  const requestRef = useRef(null);
  const position = useRef(null);
  const retrySyncRef = useRef(false);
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

  const load = useCallback(async () => {
    if (requestRef.current) return;
    let request = nextReleaseRequest(shelfRef.current);
    if (!request) return;
    const initial = !shelfRef.current.loaded;
    const controller = new AbortController();
    requestRef.current = controller;
    setBusy(true);
    setError(null);
    setEmptyPage(false);
    try {
      while (request) {
        const result = await fetchPage(id, request.offset, request.source, group, controller.signal);
        if (controller.signal.aborted) return;
        if (result.limited) holdRetry(result.retryAfter);
        else if (request.source === 'spotify') setRetryUntil(0);
        const before = shelfRef.current.albums.length;
        const updated = mergeReleasePage(shelfRef.current, result);
        shelfRef.current = updated;
        setShelf(updated);
        // A fallback with stale metadata must not replace a fresh header.
        if (!result.metadataStale) { setArtist(result.artist); setStale(false); }
        else setArtist(old => old || result.artist);
        // A limited first sync is retried once, after the announced wait.
        if (initial && request.source === 'spotify' && result.limited) retrySyncRef.current = true;
        // Saved releases are already on screen; complete them from Spotify.
        request = initial && needsRemoteSync(result) ? nextReleaseRequest(updated) : null;
        if (!initial && !result.limited) setEmptyPage(updated.albums.length === before);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        if (err.status === 429) holdRetry(err.retryAfter);
        setError(err);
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
    if (!shelfRef.current.loaded) load();
    return () => {
      requestRef.current?.abort();
      requestRef.current = null;
    };
  }, [enabled, load]);

  useEffect(() => {
    if (!retrySyncRef.current || !retryUntil || remaining > 0 || busy) return;
    retrySyncRef.current = false;
    load();
  }, [retryUntil, remaining, busy, load]);

  const next = nextReleaseRequest(shelf);
  // Spotify's cooldown never blocks saved pages.
  const waiting = next?.source === 'spotify' && remaining > 0;
  return { shelf, artist, stale, error, busy, emptyPage, remaining, next, waiting, position,
    more: () => { if (!busy && !waiting) load(); } };
}

function ReleaseSection({ label, section }) {
  const { shelf, busy, error, emptyPage, remaining, next, waiting, position, more } = section;
  const unverified = !shelf.albums.length && shelf.unverified.length > 0;
  const albums = unverified ? shelf.unverified : shelf.albums;
  if (!shelf.loaded) {
    return (
      <div className="mt-4 text-sm text-stone-400" role="status">
        {busy || (!error && !remaining) ? 'Loading releases…' : (
          <button type="button" onClick={more} disabled={busy || remaining > 0} className={`${secondaryAction} disabled:opacity-50`}>
            {remaining > 0 ? `Try again in ${remaining}s` : 'Try again'}
          </button>
        )}
      </div>
    );
  }
  return (
    <>
      {unverified && <p className="mt-4 md:mt-3 text-xs text-stone-400">Saved releases · type unverified</p>}
      {albums.length > 0 ? <ReleaseRow albums={albums} label={label} position={position} /> : (
        <p className="mt-4 text-sm text-stone-400">
          {busy ? 'Loading releases…' : !next ? 'No releases found.' : remaining > 0 ? 'Releases are not available right now.' : 'No matching releases yet.'}
        </p>
      )}
      {busy && albums.length > 0 && <p role="status" className="mt-2 text-center text-xs text-stone-400">Updating discography…</p>}
      {next && (
        <div className="mt-4 flex justify-center">
          <button type="button" onClick={more} disabled={busy || waiting} aria-label={`Show more ${label}`}
            className={`${secondaryAction} disabled:opacity-50`}>
            {busy ? 'Loading…' : waiting ? `Show more in ${remaining}s` : 'Show more'}
          </button>
        </div>
      )}
      {waiting && albums.length > 0 && <p role="status" className="mt-2 text-center text-xs text-stone-400">Spotify is busy. Saved releases are still available.</p>}
      {emptyPage && next && <p role="status" className="mt-2 text-center text-xs text-stone-400">No additional matching releases on this page.</p>}
      {error && <p role="status" className="mt-2 text-center text-xs text-stone-400">Couldn't load releases. Try again.</p>}
    </>
  );
}

const FILTERS = [{ group: 'album', label: 'Albums' }, { group: 'single', label: 'Singles & EPs' }];

export default function ArtistPageClient({ id }) {
  const { user } = useAuth();
  const [active, setActive] = useState('album');
  const [singlesOpened, setSinglesOpened] = useState(false);
  const albums = useArtistSection(id, 'album', true);
  // Singles are requested only when their filter is first opened.
  const singles = useArtistSection(id, 'single', singlesOpened);
  const sections = { album: albums, single: singles };
  const artist = (!singles.stale && singles.artist) || albums.artist || singles.artist;
  const notFound = albums.error?.status === 404 || albums.error?.status === 400;

  const select = group => {
    setActive(group);
    if (group === 'single') setSinglesOpened(true);
  };
  const onTabKey = event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const group = active === 'album' ? 'single' : 'album';
    select(group);
    document.getElementById(`tab-${group}`)?.focus();
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#0a0f16] text-[#f0f9ff]">
      <Header user={user} />
      {!artist && (albums.error || albums.remaining > 0) ? (
        <StatusScreen title={notFound ? 'Artist not found' : "This artist didn't load"}
          description={notFound ? 'This artist is not yet in the Tornamesa catalog.' : 'Artist information is temporarily unavailable.'}>
          {!notFound && <button type="button" className={`${primaryAction} disabled:opacity-50`} disabled={albums.remaining > 0 || albums.busy} onClick={albums.more}>
            {albums.remaining > 0 ? `Try again in ${albums.remaining}s` : 'Try again'}
          </button>}
          <Link href="/search" className={notFound ? primaryAction : secondaryAction}>Search albums</Link>
        </StatusScreen>
      ) : !artist ? <ArtistSkeleton /> : (
        <main className="relative isolate w-full flex-1 pt-3 sm:pt-6 pb-12 min-w-0">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 min-w-0">
            <ArtistHeader artist={artist} />
          </div>
          <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mt-5 sm:mt-7 min-w-0" aria-label="Discography">
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">Discography</h2>
            <div role="tablist" aria-label="Discography filter" onKeyDown={onTabKey} className="mt-4 flex gap-2">
              {FILTERS.map(({ group, label }) => (
                <button key={group} id={`tab-${group}`} type="button" role="tab" aria-selected={active === group}
                  aria-controls="releases-panel" tabIndex={active === group ? 0 : -1} onClick={() => select(group)}
                  className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${active === group
                    ? 'bg-[#7cc7e8] border-[#7cc7e8] text-[#0a121c]'
                    : 'border-[#2a3645] bg-[#131e2c] text-stone-300 hover:text-white'}`}>
                  {label}
                </button>
              ))}
            </div>
            <div id="releases-panel" role="tabpanel" aria-labelledby={`tab-${active}`} className="min-w-0">
              <ReleaseSection key={active} label={FILTERS.find(f => f.group === active).label} section={sections[active]} />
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
