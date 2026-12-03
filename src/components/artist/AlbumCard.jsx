'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { releaseSubtitle } from '@/lib/artistDiscography.mjs';

export default function AlbumCard({ album }) {
  // Remembers which link failed, so a refreshed link is tried again.
  const [failedUrl, setFailedUrl] = useState(null);
  return (
    <article>
      <Link href={`/album/${album.id}`} prefetch={false} className="group block" title={album.title}>
        <div className="aspect-square rounded-md md:rounded-lg overflow-hidden border border-[#2a3645] bg-[#131e2c] group-hover:border-[#7cc7e8]/50 transition-colors">
          {album.coverUrl && album.coverUrl !== failedUrl ? (
            <Image src={album.coverUrl} alt={album.title} width={300} height={300}
              sizes="(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 20vw" unoptimized onError={() => setFailedUrl(album.coverUrl)}
              className="w-full h-full object-contain" />
          ) : <div className="h-full flex items-center justify-center text-stone-500 text-xs">No cover</div>}
        </div>
        <p className="text-xs sm:text-sm font-semibold leading-snug break-words mt-2 line-clamp-2 group-hover:text-[#7cc7e8] transition-colors">{album.title}</p>
      </Link>
      <p className="text-[11px] sm:text-xs text-stone-400 leading-relaxed mt-1">{releaseSubtitle(album) || album.artist}</p>
    </article>
  );
}
