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
  const { shelf, artist, error, busy, wait, emptyPage, next, more } = useArtistSection(id, group, { drainLocal: true });
  const { unverified, albums } = sectionAlbums(shelf);
  const notFound = error?.status === 404 || error?.status === 400;

  return (
    <div className="flex flex-col min-h-screen bg-[#0a0f16] text-[#f0f9ff]">
      <Header user={user} />
      {!artist && (error || wait === 'block') ? (
        <StatusScreen title={notFound ? 'Artist not found' : "These releases didn't load"}
          description={notFound ? 'This artist is not yet in the Tornamesa catalog.' : 'Artist information is temporarily unavailable.'}>
          {!notFound && <button type="button" className={`${primaryAction} disabled:opacity-50`} disabled={!!wait || busy} onClick={more}>Try again</button>}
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
              {busy || !shelf.loaded ? 'Loading releases…' : !next ? 'No releases found.' : 'No releases to show yet.'}
            </p>
          )}
          {shelf.loaded && next && (
            <div className="mt-8 flex justify-center">
              <button type="button" onClick={more} disabled={busy || !!wait} className={`${secondaryAction} disabled:opacity-50`}>
                {busy ? 'Loading…' : 'Load more'}
              </button>
            </div>
          )}
          <div role="status" className="mt-2 text-center text-xs text-stone-400">
            {wait === 'block' && "More releases aren't available yet. Try again later."}
            {!wait && emptyPage && next && 'No additional releases on this page.'}
            {error && "Couldn't load releases. Try again."}
          </div>
          <SpotifyAttribution href={artist.spotifyUrl} />
        </main>
      )}
      <Footer />
    </div>
  );
}
