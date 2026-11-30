'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { ambientColor } from '@/lib/artistAmbient.mjs';

const BRAND_AMBIENT = [40, 71, 93];

function useAmbientColor(imageUrl) {
  const [color, setColor] = useState(BRAND_AMBIENT);
  useEffect(() => {
    setColor(BRAND_AMBIENT);
    if (!imageUrl) return;
    let cancelled = false;
    const image = new window.Image();
    image.crossOrigin = 'anonymous';
    image.referrerPolicy = 'no-referrer';
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 24;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        context.drawImage(image, 0, 0, 24, 24);
        const sampled = ambientColor(context.getImageData(0, 0, 24, 24).data);
        if (!cancelled && sampled) setColor(sampled);
      } catch { /* No pixel access: keep the brand gradient. */ }
    };
    image.src = imageUrl;
    return () => { cancelled = true; };
  }, [imageUrl]);
  return color;
}

export default function ArtistHeader({ artist }) {
  const color = useAmbientColor(artist.imageUrl).join(',');
  return (
    <>
      {/* Page-top ambience, same language as the album page. */}
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[380px] sm:h-[440px] -z-10 pointer-events-none transition-colors duration-500"
        style={{ backgroundColor: `rgb(${color})`, maskImage: 'linear-gradient(to bottom, #000 25%, transparent)', WebkitMaskImage: 'linear-gradient(to bottom, #000 25%, transparent)' }} />
      <section className="flex items-center gap-4 sm:gap-8 py-4 sm:py-8">
        <div className="w-28 h-28 sm:w-40 sm:h-40 lg:w-48 lg:h-48 shrink-0 rounded-full overflow-hidden bg-[#131e2c] shadow-2xl shadow-black/50 flex items-center justify-center">
          {artist.imageUrl ? (
            <Image src={artist.imageUrl} alt={artist.name} width={400} height={400} unoptimized priority
              sizes="(max-width: 640px) 112px, (max-width: 1024px) 160px, 192px" className="w-full h-full object-cover rounded-full" />
          ) : <div className="text-3xl sm:text-5xl font-semibold text-[#7cc7e8]" aria-hidden="true">{artist.name.slice(0, 1)}</div>}
        </div>
        <div className="min-w-0">
          <h1 className="text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight break-words leading-tight">{artist.name}</h1>
          <a href={artist.spotifyUrl} target="_blank" rel="noopener noreferrer"
            className="inline-block text-sm text-stone-300 hover:text-white hover:underline mt-2">Open in Spotify ↗</a>
        </div>
      </section>
    </>
  );
}
