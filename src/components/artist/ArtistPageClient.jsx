'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useAuth } from '@/context/AuthContext';
import { Header, Footer } from '@/components/shared';
import StatusScreen, { primaryAction, secondaryAction } from '@/components/StatusScreen';
import ArtistSkeleton from '@/components/artist/ArtistSkeleton';

async function fetchPage(id, offset, source, signal) {
  const response = await fetch(`/api/artists/${encodeURIComponent(id)}?offset=${offset}&source=${source}`, { cache: 'no-store', signal });
  if (!response.ok) {
    const error = new Error('Artist information is unavailable');
    error.status = response.status;
    throw error;
  }
  return response.json();
}

function AlbumCard({ album }) {
  return (
    <article className="min-w-0">
      <Link href={`/album/${album.id}`} prefetch={false} className="group block">
        <div className="aspect-square rounded-lg overflow-hidden border border-[#2a3645] bg-[#131e2c] group-hover:border-[#7cc7e8]/50 transition-colors">
          {album.coverUrl ? (
            <Image src={album.coverUrl} alt={album.title} width={300} height={300}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 20vw" unoptimized
              className="w-full h-full object-contain" />
          ) : <div className="h-full flex items-center justify-center text-stone-500 text-xs">No cover</div>}
        </div>
        <p className="text-sm font-semibold leading-snug break-words mt-2 group-hover:text-[#7cc7e8] transition-colors">{album.title}</p>
      </Link>
      <p className="text-xs text-stone-400 break-words mt-1">{album.artist}</p>
      <a href={album.spotifyUrl} target="_blank" rel="noopener noreferrer"
        className="inline-block text-xs text-stone-400 hover:text-[#7cc7e8] hover:underline mt-1">Open in Spotify ↗</a>
    </article>
  );
}

export default function ArtistPageClient({ id }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [moreError, setMoreError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [moreBusy, setMoreBusy] = useState(false);
  const moreRequest = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    moreRequest.current?.abort();
    moreRequest.current = null;
    setData(null);
    setError(null);
    setMoreError(false);
    setMoreBusy(false);
    fetchPage(id, 0, 'spotify', controller.signal)
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(err => { if (!controller.signal.aborted) setError(err); });
    return () => { controller.abort(); moreRequest.current?.abort(); };
  }, [id, attempt]);

  async function showMore() {
    if (!data || data.nextOffset == null || moreRequest.current) return;
    const controller = new AbortController();
    moreRequest.current = controller;
    setMoreBusy(true);
    setMoreError(false);
    try {
      const result = await fetchPage(id, data.nextOffset, data.source, controller.signal);
      if (controller.signal.aborted) return;
      setData(previous => {
        if (!previous || previous.source !== result.source || result.offset === 0) return result;
        const seen = new Set(previous.albums.map(a => a.id));
        return { ...result, artist: result.metadataStale && !previous.metadataStale ? previous.artist : result.artist,
          metadataStale: result.metadataStale && previous.metadataStale,
          albums: [...previous.albums, ...result.albums.filter(a => !seen.has(a.id))] };
      });
    } catch { if (!controller.signal.aborted) setMoreError(true); }
    finally {
      if (moreRequest.current === controller) {
        moreRequest.current = null;
        if (!controller.signal.aborted) setMoreBusy(false);
      }
    }
  }

  const artist = data?.artist;
  const notFound = error?.status === 404 || error?.status === 400;
  return (
    <div className="flex flex-col min-h-screen bg-[#0a0f16] text-[#f0f9ff]">
      <Header user={user} />
      {error ? (
        <StatusScreen title={notFound ? 'Artist not found' : "This artist didn't load"}
          description={notFound ? 'This artist is not yet in the Tornamesa catalog.' : 'Artist information is temporarily unavailable. Try again in a moment.'}>
          {!notFound && <button type="button" className={primaryAction} onClick={() => setAttempt(n => n + 1)}>Try again</button>}
          <Link href="/search" className={notFound ? primaryAction : secondaryAction}>Search albums</Link>
        </StatusScreen>
      ) : !artist ? <ArtistSkeleton /> : (
        <main className="w-full max-w-6xl flex-1 mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
          <section className="flex gap-4 sm:gap-7 items-center pb-7 border-b border-[#2a3645]">
            <div className="w-28 sm:w-44 md:w-52 aspect-square shrink-0 rounded-lg overflow-hidden bg-[#131e2c] border border-[#2a3645]">
              {artist.imageUrl ? (
                <Image src={artist.imageUrl} alt={artist.name} width={400} height={400} unoptimized
                  sizes="(max-width: 640px) 112px, 208px" className="w-full h-full object-contain" />
              ) : <div className="h-full flex items-center justify-center text-stone-500 text-xs">No image</div>}
            </div>
            <div className="min-w-0">
              <p className="text-xs text-stone-400 mb-1">Artist</p>
              <h1 className="text-2xl sm:text-4xl md:text-5xl font-bold tracking-tight break-words leading-tight">{artist.name}</h1>
              <a href={artist.spotifyUrl} target="_blank" rel="noopener noreferrer"
                className="inline-block text-sm text-[#7cc7e8] font-medium hover:underline mt-3">Open in Spotify ↗</a>
            </div>
          </section>
          <section className="mt-7 sm:mt-9" aria-label="Albums and singles">
            <h2 className="text-lg sm:text-xl font-semibold">{data.source === 'local' ? 'Albums on Tornamesa' : 'Albums and singles'}</h2>
            {data.source === 'spotify' && <p className="text-xs text-stone-400 mt-1">Spotify catalog · {data.market}</p>}
            {data.source === 'local' && (
              <div className="mt-2 mb-4 text-sm text-stone-400" role="status">
                Spotify discography is temporarily unavailable. Showing saved albums only.
                <button type="button" disabled={moreBusy} onClick={() => setAttempt(n => n + 1)}
                  className="ml-2 text-[#7cc7e8] hover:underline disabled:opacity-50">Try again</button>
              </div>
            )}
            {data.albums.length ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-4 gap-y-6 mt-5">
                {data.albums.map(album => <AlbumCard key={album.id} album={album} />)}
              </div>
            ) : <p className="text-sm text-stone-400 mt-5">{data.source === 'local' ? 'No linked albums are available locally yet.' : 'No albums or singles found.'}</p>}
            {data.nextOffset !== null && (
              <div className="mt-7 flex flex-col items-center gap-2">
                <button type="button" onClick={showMore} disabled={moreBusy} className={`${secondaryAction} disabled:opacity-50`}>
                  {moreBusy ? 'Loading…' : 'Show more'}
                </button>
                {moreError && <p role="alert" className="text-sm text-stone-400">This page didn't load. Please try again.</p>}
              </div>
            )}
            <div className="mt-7 flex flex-wrap items-center gap-4 text-xs text-stone-400">
              <span>Data and images from Spotify</span>
              <a href={artist.spotifyUrl} target="_blank" rel="noopener noreferrer" className="p-2 inline-block" aria-label="Open artist on Spotify">
                {/* Official white wordmark from Spotify's press kit; no image proxy or recoloring. */}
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
