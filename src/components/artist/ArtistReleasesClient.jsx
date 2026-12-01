'use client';

import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { Header, Footer } from '@/components/shared';
import StatusScreen, { primaryAction, secondaryAction } from '@/components/StatusScreen';
import ReleasesSkeleton from '@/components/artist/ReleasesSkeleton';
import AlbumCard from '@/components/artist/AlbumCard';
import SpotifyAttribution from '@/components/artist/SpotifyAttribution';
import { useArtistSection, sectionAlbums } from '@/components/artist/useArtistSection';
import { SECTIONS } from '@/lib/artistDiscography.mjs';

// Full listing of one filter, in rows and columns.
export default function ArtistReleasesClient({ id, group }) {
  const { user } = useAuth();
  const { label } = SECTIONS.find(section => section.group === group);
  const { shelf, artist, error, busy, stopped, waiting, retry } = useArtistSection(id, group, { mode: 'all' });
  // Only an interrupted or unusually long catalog leaves something to ask for.
  const incomplete = shelf.loaded && !busy && !waiting && (shelf.remoteNext != null || shelf.localNext != null);
  const { unverified, albums } = sectionAlbums(shelf);
  const notFound = error?.status === 404 || error?.status === 400;

  return (
    <div className="flex flex-col min-h-screen bg-[#0a0f16] text-[#f0f9ff]">
      <Header user={user} />
      {!artist && (error || stopped) ? (
        <StatusScreen title={notFound ? 'Artist not found' : "These releases didn't load"}
          description={notFound ? 'This artist is not yet in the Tornamesa catalog.' : 'Artist information is temporarily unavailable.'}>
          {!notFound && <button type="button" className={`${primaryAction} disabled:opacity-50`} disabled={busy} onClick={retry}>Try again</button>}
          <Link href="/search" className={notFound ? primaryAction : secondaryAction}>Search albums</Link>
        </StatusScreen>
      ) : !artist ? <ReleasesSkeleton /> : (
        <main className="w-full max-w-6xl mx-auto flex-1 px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-12 min-w-0">
          <Link href={`/artist/${id}`} prefetch={false} className="text-sm text-stone-400 hover:text-stone-200 hover:underline">‹ {artist.name}</Link>
          <h1 className="mt-2 text-2xl sm:text-4xl font-bold tracking-tight">{label}</h1>
          {unverified && <p className="mt-2 text-xs text-stone-400">Saved releases · type unverified</p>}
          {albums.length > 0 ? (
            <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-4 gap-y-6 md:gap-x-5 md:gap-y-8">
              {albums.map(album => (
                // Off-screen cards skip layout and paint on long catalogs.
                <div key={album.id} className="min-w-0 [content-visibility:auto] [contain-intrinsic-size:auto_260px]"><AlbumCard album={album} /></div>
              ))}
            </div>
          ) : (
            <p className="mt-6 text-sm text-stone-400" role="status">
              {busy || waiting || !shelf.loaded ? 'Loading releases…' : incomplete ? (stopped || error ? "Releases didn't load." : 'More releases are available.') : 'No releases found.'}
            </p>
          )}
          {(busy || waiting) && albums.length > 0 && <p role="status" className="mt-8 text-center text-xs text-stone-400">Loading more releases…</p>}
          {incomplete && (
            <div className="mt-8 flex flex-col items-center gap-2">
              {(stopped || error) && albums.length > 0 && <p role="status" className="text-xs text-stone-400">Some releases didn't load.</p>}
              <button type="button" onClick={retry} className={secondaryAction}>{stopped || error ? 'Try again' : 'Load more'}</button>
            </div>
          )}
          <SpotifyAttribution href={artist.spotifyUrl} />
        </main>
      )}
      <Footer />
    </div>
  );
}
