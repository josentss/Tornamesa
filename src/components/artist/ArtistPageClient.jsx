'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useAuth } from '@/context/AuthContext';
import { Header, Footer } from '@/components/shared';
import StatusScreen, { primaryAction, secondaryAction } from '@/components/StatusScreen';
import ArtistSkeleton from '@/components/artist/ArtistSkeleton';
import { appendArtistPage, releaseRows, releaseSubtitle } from '@/lib/artistDiscography.mjs';

const GROUPS = [{ id: 'album', name: 'Albums' }, { id: 'single', name: 'Singles & EPs' }];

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
      <div className="flex items-start gap-2 mt-1">
        <p className="flex-1 min-w-0 text-[11px] sm:text-xs text-stone-400 leading-relaxed">{releaseSubtitle(album) || album.artist}</p>
        <a href={album.spotifyUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open ${album.title} in Spotify`} title="Open in Spotify"
          className="shrink-0 text-stone-400 hover:text-[#7cc7e8] focus-visible:text-[#7cc7e8] text-sm leading-tight">↗</a>
      </div>
    </article>
  );
}

function ReleaseRows({ albums }) {
  return (
    <div className="space-y-5 sm:space-y-6 mt-5 min-w-0">
      {releaseRows(albums).map((row, index) => (
        <div key={index} tabIndex={0} aria-label={`Releases ${index * 5 + 1} to ${index * 5 + row.length}`}
          className="flex gap-3 overflow-x-auto overscroll-x-contain snap-x snap-proximity pb-2 focus-visible:outline-[#7cc7e8] md:grid md:grid-cols-5 md:gap-5 md:overflow-visible md:pb-0">
          {row.map(album => <AlbumCard key={album.id} album={album} />)}
        </div>
      ))}
    </div>
  );
}

export default function ArtistPageClient({ id }) {
  const { user } = useAuth();
  const [group, setGroup] = useState('album');
  const [pages, setPages] = useState({});
  const pagesRef = useRef({});
  const [header, setHeader] = useState(null);
  const [error, setError] = useState(null);
  const [moreError, setMoreError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [retryUntil, setRetryUntil] = useState({});
  const [clock, setClock] = useState(0);
  const requestRef = useRef(null);
  const data = pages[group];
  const deadline = retryUntil[group] || 0;
  const isUnclassifiedSingles = data?.source === 'local' && group === 'single';
  const remaining = Math.max(0, Math.ceil((deadline - clock) / 1000));

  const savePage = useCallback((target, result) => {
    pagesRef.current = { ...pagesRef.current, [target]: result };
    setPages(pagesRef.current);
    setHeader(previous => result.metadataStale && previous ? previous : result.artist);
  }, []);

  const holdRetry = useCallback((target, seconds = 60) => {
    const now = Date.now();
    setClock(now);
    setRetryUntil(previous => ({ ...previous, [target]: now + Math.min(86400, Math.max(1, seconds)) * 1000 }));
  }, []);

  useEffect(() => {
    if (!deadline || deadline <= Date.now()) { setClock(Date.now()); return; }
    setClock(Date.now());
    const interval = setInterval(() => {
      const now = Date.now();
      setClock(now);
      if (now >= deadline) clearInterval(interval);
    }, 1000);
    return () => clearInterval(interval);
  }, [deadline]);

  useEffect(() => {
    setError(null);
    setMoreError(false);
    setBusy(false);
    if (pagesRef.current[group]) return;
    const controller = new AbortController();
    requestRef.current = controller;
    fetchPage(id, 0, 'spotify', group, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        savePage(group, result);
        if (result.retryAfter) holdRetry(group, result.retryAfter);
      })
      .catch(err => { if (!controller.signal.aborted) setError(err); })
      .finally(() => { if (requestRef.current === controller) requestRef.current = null; });
    return () => { controller.abort(); if (requestRef.current === controller) requestRef.current = null; };
  }, [id, group, attempt, savePage, holdRetry]);

  // Explicit tab change cancels pending work and reuses previously loaded data.
  function selectGroup(next) {
    if (next === group) return;
    requestRef.current?.abort();
    requestRef.current = null;
    setBusy(false);
    setMoreError(false);
    setError(null);
    setGroup(next);
  }

  async function loadNext(refreshRemote = false) {
    if (!data || requestRef.current || (!refreshRemote && data.nextOffset == null)) return;
    const source = refreshRemote ? 'spotify' : data.source;
    const offset = refreshRemote ? 0 : data.nextOffset;
    if (source === 'spotify' && remaining > 0) return;
    const controller = new AbortController();
    requestRef.current = controller;
    setBusy(true);
    setMoreError(false);
    try {
      const result = await fetchPage(id, offset, source, group, controller.signal);
      if (controller.signal.aborted) return;
      if (source === 'spotify' && (result.limited || result.source !== 'spotify')) {
        // Keep all visible releases and the same cursor. No automatic retries.
        holdRetry(group, result.retryAfter || 60);
        setMoreError(true);
        return;
      }
      if (refreshRemote) savePage(group, result);
      else {
        const merged = appendArtistPage(data, result);
        if (merged === data) setMoreError(true);
        else savePage(group, merged);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        if (err.retryAfter) holdRetry(group, err.retryAfter);
        setMoreError(true);
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
  }

  useEffect(() => () => requestRef.current?.abort(), []);

  const artist = header || data?.artist;
  const notFound = error?.status === 404 || error?.status === 400;
  return (
    <div className="flex flex-col min-h-screen bg-[#0a0f16] text-[#f0f9ff]">
      <Header user={user} />
      {error && !artist ? (
        <StatusScreen title={notFound ? 'Artist not found' : "This artist didn't load"}
          description={notFound ? 'This artist is not yet in the Tornamesa catalog.' : 'Artist information is temporarily unavailable.'}>
          {!notFound && <button type="button" className={primaryAction} onClick={() => setAttempt(n => n + 1)}>Try again</button>}
          <Link href="/search" className={notFound ? primaryAction : secondaryAction}>Search albums</Link>
        </StatusScreen>
      ) : !artist ? <ArtistSkeleton /> : (
        <main className="w-full max-w-6xl flex-1 mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-8 pb-12 min-w-0">
          <section className="relative isolate overflow-hidden rounded-2xl bg-gradient-to-br from-[#1b3041] via-[#131e2c] to-[#0a0f16] border border-[#2a3645]/70 px-4 py-7 sm:px-9 sm:py-10 flex items-center gap-5 sm:gap-9">
            {/* Circular surround, original uncut artist photo; no Spotify image as a cropped or blurred background. */}
            <div className="w-36 h-36 sm:w-48 sm:h-48 md:w-56 md:h-56 shrink-0 rounded-full bg-[#0a0f16]/60 border border-[#7cc7e8]/20 flex items-center justify-center">
              {artist.imageUrl ? (
                <Image src={artist.imageUrl} alt={artist.name} width={400} height={400} unoptimized
                  sizes="(max-width: 640px) 114px, 176px" className="w-[80%] h-[80%] object-contain rounded-lg" />
              ) : <div className="text-3xl sm:text-5xl font-semibold text-[#7cc7e8]" aria-hidden="true">{artist.name.slice(0, 1)}</div>}
            </div>
            <div className="min-w-0">
              <h1 className="text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight break-words leading-tight">{artist.name}</h1>
              <a href={artist.spotifyUrl} target="_blank" rel="noopener noreferrer"
                className="inline-block text-sm text-[#7cc7e8] font-medium hover:underline mt-3">Open in Spotify ↗</a>
            </div>
          </section>
          <section className="mt-7 sm:mt-9 min-w-0" aria-label="Discography">
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">Discography</h2>
            <div className="flex flex-wrap gap-2 mt-4" role="group" aria-label="Release type">
              {GROUPS.map(item => <button type="button" key={item.id} aria-pressed={group === item.id}
                onClick={() => selectGroup(item.id)} className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${group === item.id ? 'bg-[#7cc7e8] text-[#0a121c]' : 'bg-[#131e2c] border border-[#2a3645] text-stone-300 hover:text-white'}`}>{item.name}</button>)}
            </div>
            {!data ? (
              <div className="py-10 text-sm text-stone-400" role="status">{error ? <button className={secondaryAction} onClick={() => setAttempt(n => n + 1)}>Try again</button> : 'Loading releases…'}</div>
            ) : <>
              {data.source === 'local' && (
                <div className="mt-5 text-sm text-stone-400" role="status">
                  {!isUnclassifiedSingles && <h3 className="text-base font-semibold text-[#f0f9ff]">Saved releases</h3>}
                  <p className="mt-1">{isUnclassifiedSingles ? 'Verified singles and EPs are temporarily unavailable.' : 'Release types are unavailable locally.'}</p>
                  <button type="button" disabled={busy || remaining > 0} onClick={() => loadNext(true)}
                    className="mt-2 text-[#7cc7e8] hover:underline disabled:opacity-50">{remaining > 0 ? `Try again in ${remaining}s` : 'Try again'}</button>
                </div>
              )}
              {isUnclassifiedSingles ? null : data.albums.length ? <ReleaseRows albums={data.albums} /> : (
                <p className="text-sm text-stone-400 mt-5">{data.nextOffset !== null ? 'No matching releases on this page.' : 'No matching releases found.'}</p>
              )}
              {!isUnclassifiedSingles && data.nextOffset !== null && (
                <div className="mt-6 flex flex-col items-center gap-2">
                  <button type="button" onClick={() => loadNext()} disabled={busy || (data.source === 'spotify' && remaining > 0)}
                    className={`${secondaryAction} disabled:opacity-50`}>
                    {busy ? 'Loading…' : data.source === 'spotify' && remaining > 0 ? `Show more · ${remaining}s` : 'Show more'}
                  </button>
                </div>
              )}
              {moreError && <p role="status" className="text-center text-sm text-stone-400 mt-3">More releases are temporarily unavailable. Your list is unchanged.</p>}
            </>}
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
