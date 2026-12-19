"use client";

import { useEffect, useRef } from "react";
import AlbumIcon from "./AlbumIcon";

// Native modal dialogs make the background inert and trap focus, including
// Android's bottom nav. The original trigger gets focus back on dismissal.
export default function AlbumDialog({ title, onClose, children, wide = false, busy = false, heading }) {
  const ref = useRef(null);
  const closeRef = useRef(null);
  const dragStart = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    closeRef.current?.focus({ preventScroll: true });
    const viewport = window.visualViewport;
    const adjustViewport = () => {
      if (!viewport) return;
      dialog.style.setProperty("--album-dialog-bottom", `${Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)}px`);
      dialog.style.setProperty("--album-dialog-max", `${Math.floor(viewport.height * 0.9)}px`);
    };
    adjustViewport();
    viewport?.addEventListener("resize", adjustViewport);
    viewport?.addEventListener("scroll", adjustViewport);
    return () => {
      viewport?.removeEventListener("resize", adjustViewport);
      viewport?.removeEventListener("scroll", adjustViewport);
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, []);

  const dismiss = () => { if (!busy) onClose(); };
  // Action sheets are inset on phones; the full review retains its reading width.
  const mobileSurface = wide
    ? "bottom-[var(--album-dialog-bottom,0px)] m-0 w-full max-w-none rounded-t-[24px] max-h-[var(--album-dialog-max,90dvh)]"
    : "bottom-[calc(var(--album-dialog-bottom,0px)_+_max(8px,env(safe-area-inset-bottom)))] mx-auto my-0 w-[calc(100%_-_24px)] max-w-[420px] rounded-xl max-h-[calc(var(--album-dialog-max,90dvh)_-_max(8px,env(safe-area-inset-bottom)))]";
  return (
    <dialog ref={ref} aria-label={title} aria-modal="true"
      onCancel={(event) => { event.preventDefault(); dismiss(); }}
      onClick={(event) => { if (event.target === event.currentTarget) dismiss(); }}
      className={`fixed inset-x-0 top-auto ${mobileSurface} overflow-y-auto overscroll-contain border border-[#2a3645] bg-[#131e2c] text-[#f0f9ff] p-0 shadow-2xl backdrop:bg-black/65 md:inset-0 md:m-auto md:w-[calc(100%_-_2rem)] md:max-h-[85dvh] md:rounded-xl ${wide ? "md:max-w-2xl" : "md:max-w-md"}`}>
      <div>
        <div aria-hidden="true" className={`md:hidden touch-none flex items-center justify-center ${wide ? "h-5" : "h-4"}`}
          onPointerDown={(event) => { dragStart.current = event.clientY; event.currentTarget.setPointerCapture(event.pointerId); }}
          onPointerUp={(event) => { if (dragStart.current !== null && event.clientY - dragStart.current > 60) dismiss(); dragStart.current = null; }}
          onPointerCancel={() => { dragStart.current = null; }}>
          <span className={`${wide ? "w-10 h-1.5" : "w-8 h-1"} bg-[#2a3645] rounded-full`} />
        </div>
        <div className={wide ? "px-5 pt-3 md:pt-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:px-6 md:pb-6" : "px-4 pt-1.5 pb-4 md:px-6 md:pt-5 md:pb-6"}>
        <div className={`flex items-center justify-between gap-3 ${wide ? "mb-4" : "mb-2.5 md:mb-4"}`}>
          {heading || <h2 className={`font-semibold leading-snug break-words ${wide ? "text-xl font-bold" : "text-lg md:text-xl"}`}>{title}</h2>}
          <button ref={closeRef} type="button" disabled={busy} onClick={dismiss} aria-label="Close dialog" title="Close"
            className={`shrink-0 inline-flex h-11 w-11 items-center justify-center rounded-full text-[#f0f9ff] hover:text-[#7cc7e8] focus-visible:outline focus-visible:outline-[#7cc7e8] ${wide ? "bg-[#1f2b3a]" : "bg-transparent md:bg-[#1f2b3a]"}`}>
            <span className={`inline-flex items-center justify-center ${wide ? "" : "w-8 h-8 rounded-full bg-[#1f2b3a] md:bg-transparent"}`}><AlbumIcon name="close" className={wide ? "w-5 h-5" : "w-[18px] h-[18px] md:w-5 md:h-5"} /></span>
          </button>
        </div>
          {children}
        </div>
      </div>
    </dialog>
  );
}
