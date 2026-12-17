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

// If the saved photo link no longer loads, ask once for a newer one. The server
// decides whether Spotify is actually consulted (at most once a day).
function usePhoto(artist) {
  const [failedUrl, setFailedUrl] = useState(null);
  const [replacement, setReplacement] = useState(null);
  const url = replacement?.id === artist.id ? replacement.url : artist.imageUrl;
  const onError = () => {
    setFailedUrl(url);
    if (replacement?.id === artist.id) return;
    fetch(`/api/artists/${encodeURIComponent(artist.id)}?offset=0&source=profile&broken=1`, { cache: 'no-store' })
      .then(response => (response.ok ? response.json() : null))
      .then(result => {
        const next = result?.artist?.imageUrl;
        if (next && next !== url) setReplacement({ id: artist.id, url: next });
      })
      .catch(() => {});
  };
  return { url: url && url !== failedUrl ? url : null, onError };
}

export default function ArtistHeader({ artist }) {
  const photo = usePhoto(artist);
  const color = useAmbientColor(photo.url).join(',');
  return (
    <>
      {/* A soft accent over the app background, not a colour block. */}
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[340px] sm:h-[460px] -z-10 pointer-events-none"
        style={{ backgroundImage: `radial-gradient(75% 100% at 28% 0%, rgba(${color},0.5) 0%, rgba(${color},0.18) 50%, transparent 100%)` }} />
      <section className="flex items-center gap-4 sm:gap-8 py-4 sm:py-8">
        <div className="w-28 h-28 sm:w-44 sm:h-44 lg:w-56 lg:h-56 shrink-0 rounded-full overflow-hidden bg-[#131e2c] shadow-2xl shadow-black/50 flex items-center justify-center">
          {photo.url ? (
            <Image src={photo.url} onError={photo.onError} alt={artist.name} width={400} height={400} unoptimized priority
              sizes="(max-width: 640px) 112px, (max-width: 1024px) 176px, 224px" className="w-full h-full object-cover rounded-full" />
          ) : <div className="text-3xl sm:text-5xl font-semibold text-[#7cc7e8]" aria-hidden="true">{artist.name.slice(0, 1)}</div>}
        </div>
        <div className="min-w-0">
          <h1 className="text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight break-words leading-tight">{artist.name}</h1>
          <a href={artist.spotifyUrl} target="_blank" rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center text-sm text-stone-400 hover:text-stone-200 hover:underline mt-1">Open in Spotify ↗</a>
        </div>
      </section>
    </>
  );
}
