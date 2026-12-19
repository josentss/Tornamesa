"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AlbumIcon from "./AlbumIcon";

const control = "inline-flex w-11 h-11 items-center justify-center rounded-full relative text-[#f0f9ff] before:absolute before:inset-[3px] before:rounded-full before:bg-[#0a121c]/75 hover:before:bg-[#131e2c] focus-visible:outline focus-visible:outline-[#7cc7e8]";

// Replaces the global header only on mobile album pages.
export default function AlbumMobileHeader({ onOptions }) {
  const router = useRouter();
  function goBack() {
    // Prefer the browser's same-origin navigation history when available.
    // Older browsers still support the normal Back action.
    if (window.navigation?.canGoBack ?? (window.history.length > 1)) router.back();
    else router.replace("/search");
  }
  return (
    <header className="md:hidden grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2 mb-3">
      <button type="button" onClick={goBack} aria-label="Go back" title="Go back" className={control}>
        <AlbumIcon name="back" className="relative w-[18px] h-[18px]" />
      </button>
      <Link href="/" aria-label="Tornamesa home" className="justify-self-center flex items-center justify-center min-w-0 min-h-[44px] focus-visible:outline focus-visible:outline-[#7cc7e8]">
        <Image src="/brand/tornamesa-wordmark.svg" alt="Tornamesa" width={112} height={15} className="w-[112px] max-w-full h-auto" />
      </Link>
      {onOptions ? (
        <button type="button" onClick={onOptions} aria-label="Album options" title="Album options" aria-haspopup="dialog" className={control}>
          <AlbumIcon name="more" className="relative w-[18px] h-[18px]" />
        </button>
      ) : <span aria-hidden="true" />}
    </header>
  );
}
