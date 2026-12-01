'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { releaseSubtitle, renderWindow } from '@/lib/artistDiscography.mjs';

const SLOT = 'w-[144px] sm:w-[168px] md:w-[calc((100%-5rem)/5)] shrink-0 snap-start';

function AlbumCard({ album }) {
  return (
    <article>
      <Link href={`/album/${album.id}`} prefetch={false} className="group block" title={album.title}>
        <div className="aspect-square rounded-md md:rounded-lg overflow-hidden border border-[#2a3645] bg-[#131e2c] group-hover:border-[#7cc7e8]/50 transition-colors">
          {album.coverUrl ? (
            <Image src={album.coverUrl} alt={album.title} width={300} height={300}
              sizes="(max-width: 640px) 144px, (max-width: 767px) 168px, 20vw" unoptimized
              className="w-full h-full object-contain" />
          ) : <div className="h-full flex items-center justify-center text-stone-500 text-xs">No cover</div>}
        </div>
        <p className="text-xs sm:text-sm font-semibold leading-snug break-words mt-2 line-clamp-2 group-hover:text-[#7cc7e8] transition-colors">{album.title}</p>
      </Link>
      <p className="text-[11px] sm:text-xs text-stone-400 leading-relaxed mt-1">{releaseSubtitle(album) || album.artist}</p>
    </article>
  );
}

function Arrow({ direction, disabled, onClick, label }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label}
      className="w-8 h-8 rounded-full border border-[#2a3645] bg-[#131e2c] text-stone-200 hover:border-[#7cc7e8]/60 disabled:opacity-30 flex items-center justify-center">
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d={direction < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
      </svg>
    </button>
  );
}

// One horizontal shelf: arrows on desktop, native swipe and snap on touch.
// `position` outlives the component so each filter returns where it was left.
export default function ReleaseRow({ albums, label, position }) {
  const ref = useRef(null);
  const [view, setView] = useState({ first: 0, left: false, right: false });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el?.firstElementChild) return;
    const step = el.firstElementChild.offsetWidth + (parseFloat(getComputedStyle(el).columnGap) || 0);
    const first = Math.max(0, Math.round(el.scrollLeft / step));
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    const anchor = el.children[first]?.dataset.id;
    // At the start there is nothing to hold: newer releases should show first.
    position.current = left ? { id: anchor, offset: el.scrollLeft - first * step } : null;
    setView(old => old.first === first && old.left === left && old.right === right ? old : { first, left, right });
  }, [position]);

  // Keep the same release in place when newer ones are merged before it.
  useLayoutEffect(() => {
    const el = ref.current;
    const saved = position.current;
    if (el) {
      const target = saved?.id && [...el.children].find(child => child.dataset.id === saved.id);
      // Explicit 0 also undoes the browser re-snapping to the previous first card.
      el.scrollLeft = target ? target.offsetLeft - el.firstElementChild.offsetLeft + saved.offset : 0;
    }
    measure();
  }, [albums, measure, position]);

  useEffect(() => {
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);

  const scroll = direction => {
    const el = ref.current;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: direction * (el.clientWidth + gap), behavior: reduced ? 'auto' : 'smooth' });
  };

  const { start, end } = renderWindow(view.first, albums.length);
  return (
    <div className="min-w-0">
      <div className="hidden md:flex justify-end gap-2 h-8 mb-3">
        {(view.left || view.right) && <>
          <Arrow direction={-1} disabled={!view.left} onClick={() => scroll(-1)} label={`Previous ${label}`} />
          <Arrow direction={1} disabled={!view.right} onClick={() => scroll(1)} label={`Next ${label}`} />
        </>}
      </div>
      <div ref={ref} onScroll={measure} tabIndex={0} role="group" aria-label={label}
        className="flex gap-3 md:gap-5 mt-4 md:mt-0 overflow-x-auto overscroll-x-contain snap-x snap-mandatory scrollbar-none pb-2 focus-visible:outline-[#7cc7e8]">
        {albums.map((album, index) => (
          <div key={album.id} data-id={album.id} className={SLOT}>
            {index >= start && index < end ? <AlbumCard album={album} /> : <div className="aspect-square" aria-hidden="true" />}
          </div>
        ))}
      </div>
    </div>
  );
}
