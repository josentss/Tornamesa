'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { Header, Footer } from '@/components/shared';
import StatusScreen, { primaryAction, secondaryAction } from '@/components/StatusScreen';
import ArtistSkeleton from '@/components/artist/ArtistSkeleton';
import ArtistHeader from '@/components/artist/ArtistHeader';
import AlbumCard from '@/components/artist/AlbumCard';
import SpotifyAttribution from '@/components/artist/SpotifyAttribution';
import { useArtistSection, sectionAlbums } from '@/components/artist/useArtistSection';
import { PREVIEW_SIZE, SECTIONS, hasMoreReleases } from '@/lib/artistDiscography.mjs';

// Five releases, with the title linking to the full listing when there are more.
function ReleasePreview({ id, section, state }) {
  const { shelf, busy, error, next, more, wait } = state;
  const { unverified, albums } = sectionAlbums(shelf);
  const linked = shelf.loaded && hasMoreReleases(albums.length, next);
  return (
    <section className="min-w-0" aria-label={section.label}>
      <h3 className="text-base sm:text-lg font-semibold tracking-tight">
        {linked ? (
          <Link href={`/artist/${id}/${section.slug}`} prefetch={false} className="group inline-flex items-center gap-1">
            {section.label}
            {/* Revealed on hover with a mouse; always visible on touch screens. */}
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.5"
              className="w-4 h-4 text-white transition-opacity [@media(hover:hover)]:opacity-0 group-hover:!opacity-100 group-focus-visible:!opacity-100">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        ) : section.label}
      </h3>
      {unverified && <p className="mt-1 text-xs text-stone-400">Saved releases · type unverified</p>}
      {albums.length > 0 ? (
        <div className="mt-3 flex gap-3 overflow-x-auto overscroll-x-contain snap-x snap-mandatory scrollbar-none pb-2 md:grid md:grid-cols-5 md:gap-5 md:overflow-visible md:pb-0">
          {albums.slice(0, PREVIEW_SIZE).map(album => (
            <div key={album.id} className="w-[144px] sm:w-[168px] md:w-auto md:min-w-0 shrink-0 snap-start"><AlbumCard album={album} /></div>
          ))}
        </div>
      ) : (
        <div className="mt-3 text-sm text-stone-400" role="status">
          {busy || (!shelf.loaded && !error && !wait) ? 'Loading releases…'
            : shelf.loaded && !next ? 'No releases found.' : (
              <>
                {wait === 'block' && <p className="mb-2">Releases aren't available yet.</p>}
                <button type="button" onClick={more} disabled={!!wait} className={`${secondaryAction} disabled:opacity-50`}>Try again</button>
              </>
            )}
        </div>
      )}
    </section>
  );
}

export default function ArtistPageClient({ id }) {
  const { user } = useAuth();
  const [albumsSection, singlesSection] = SECTIONS;
  const albums = useArtistSection(id, 'album');
  // Albums go first; singles follow once, through the same cache and budget.
  const [singlesEnabled, setSinglesEnabled] = useState(false);
  useEffect(() => {
    if (albums.shelf.loaded) setSinglesEnabled(true);
  }, [albums.shelf.loaded]);
  const singles = useArtistSection(id, 'single', { enabled: singlesEnabled });
  const artist = (!singles.stale && singles.artist) || albums.artist || singles.artist;
  const notFound = albums.error?.status === 404 || albums.error?.status === 400;

  return (
    <div className="flex flex-col min-h-screen bg-[#0a0f16] text-[#f0f9ff]">
      <Header user={user} />
      {!artist && (albums.error || albums.wait === 'block') ? (
        <StatusScreen title={notFound ? 'Artist not found' : "This artist didn't load"}
          description={notFound ? 'This artist is not yet in the Tornamesa catalog.' : 'Artist information is temporarily unavailable.'}>
          {!notFound && <button type="button" className={`${primaryAction} disabled:opacity-50`} disabled={!!albums.wait || albums.busy} onClick={albums.more}>Try again</button>}
          <Link href="/search" className={notFound ? primaryAction : secondaryAction}>Search albums</Link>
        </StatusScreen>
      ) : !artist ? <ArtistSkeleton /> : (
        <main className="relative isolate w-full flex-1 pt-3 sm:pt-6 pb-12 min-w-0">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 min-w-0">
            <ArtistHeader artist={artist} />
          </div>
          <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mt-5 sm:mt-7 min-w-0" aria-label="Discography">
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">Discography</h2>
            <div className="mt-5 space-y-8 sm:space-y-10">
              <ReleasePreview id={id} section={albumsSection} state={albums} />
              <ReleasePreview id={id} section={singlesSection} state={singles} />
            </div>
            <SpotifyAttribution href={artist.spotifyUrl} />
          </section>
        </main>
      )}
      <Footer />
    </div>
  );
}
