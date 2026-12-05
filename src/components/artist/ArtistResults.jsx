'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';

function ArtistResult({ artist }) {
  const [broken, setBroken] = useState(false);
  return (
    <Link href={`/artist/${artist.id}`} prefetch={false}
      className="group w-24 sm:w-28 shrink-0 snap-start text-center focus-visible:outline-none">
      <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden bg-[#131e2c] border border-[#2a3645]
        flex items-center justify-center transition-colors group-hover:border-[#7cc7e8]/60 group-focus-visible:border-[#7cc7e8]">
        {artist.imageUrl && !broken ? (
          <Image src={artist.imageUrl} alt="" width={224} height={224} sizes="112px"
            onError={() => setBroken(true)} className="w-full h-full object-cover" />
        ) : (
          <span aria-hidden="true" className="text-2xl font-semibold text-[#7cc7e8]">
            {Array.from(artist.name)[0]?.toUpperCase()}
          </span>
        )}
      </div>
      <p className="mt-2 text-xs sm:text-sm font-medium text-[#f0f9ff] line-clamp-2 leading-snug break-words group-hover:text-[#7cc7e8] transition-colors">
        {artist.name}
      </p>
    </Link>
  );
}

export default function ArtistResults({ artists }) {
  if (!artists.length) return null;
  return (
    <section aria-label="Artists" className="mb-8">
      <h2 className="text-sm font-semibold text-[#f0f9ff] mb-3">Artists</h2>
      <div className="flex gap-4 sm:gap-5 overflow-x-auto overscroll-x-contain snap-x scrollbar-none pb-1">
        {artists.map(artist => <ArtistResult key={artist.id} artist={artist} />)}
      </div>
    </section>
  );
}
