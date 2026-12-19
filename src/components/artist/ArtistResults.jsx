'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';

function ArtistResult({ artist }) {
  const [broken, setBroken] = useState(false);
  return (
    <Link href={`/artist/${artist.id}`} prefetch={false}
      className="group min-w-0 text-center rounded-lg focus-visible:outline focus-visible:outline-[#7cc7e8] focus-visible:outline-offset-2">
      <div className="w-full max-w-[112px] mx-auto aspect-square rounded-full overflow-hidden bg-[#131e2c] border border-[#2a3645]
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
      <p className="mt-2 text-xs sm:text-sm font-medium text-[#f0f9ff] leading-snug break-words [overflow-wrap:anywhere] group-hover:text-[#7cc7e8] transition-colors">
        {artist.name}
      </p>
    </Link>
  );
}

export default function ArtistResults({ artists }) {
  if (!artists.length) return null;
  return (
    <section aria-label="Artists" className="mb-7 sm:mb-9 min-w-0">
      <h2 className="text-lg sm:text-xl font-semibold text-[#f0f9ff] mb-4">Artists</h2>
      <div className="grid grid-cols-2 min-[360px]:grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-x-3 gap-y-5 sm:gap-x-5 min-w-0">
        {artists.map(artist => <ArtistResult key={artist.id} artist={artist} />)}
      </div>
    </section>
  );
}
