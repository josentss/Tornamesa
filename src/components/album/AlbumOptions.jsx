"use client";

import { useState } from "react";
import AlbumDialog from "./AlbumDialog";
import AlbumIcon from "./AlbumIcon";
import { albumShareUrl, copyAlbumLink, shareAlbumLink } from "@/lib/albumPresentation.mjs";

const row = "flex min-h-[48px] md:min-h-[56px] w-full items-center gap-3 md:gap-4 border-t border-[#2a3645] py-2 md:py-3 text-left text-[15px] md:text-base font-medium md:font-semibold text-[#f0f9ff] hover:text-[#7cc7e8] focus-visible:outline focus-visible:outline-[#7cc7e8]";

export default function AlbumOptions({ album, onClose, onToast }) {
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const url = () => albumShareUrl(window.location.origin, album.id);

  const copy = (link) => copyAlbumLink(link, navigator, (value) => {
    const active = document.activeElement;
    const field = document.createElement("textarea");
    field.value = value;
    field.setAttribute("readonly", "");
    field.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
    (active?.closest("dialog") || document.body).append(field);
    try {
      field.select();
      return document.execCommand("copy");
    } finally {
      field.remove();
      active?.focus({ preventScroll: true });
    }
  });

  async function handleCopy() {
    setNotice("");
    setBusy(true);
    try {
      if (await copy(url())) {
        onClose();
        onToast({ message: "Link copied!", type: "success" });
      } else setNotice("Could not copy the link. Select it below to copy manually.");
    } finally { setBusy(false); }
  }

  async function handleShare() {
    setNotice("");
    setBusy(true);
    try {
      const result = await shareAlbumLink({ title: album.title, url: url() }, navigator, copy);
      if (result === "shared" || result === "cancelled") onClose();
      else if (result === "copied") {
        onClose();
        onToast({ message: "Link copied for sharing.", type: "success" });
      } else setNotice("Sharing is unavailable. Select the link below to copy manually.");
    } finally { setBusy(false); }
  }

  return (
    <AlbumDialog title="Album options" onClose={onClose} busy={busy}>
      <button type="button" className={row} disabled={busy} onClick={handleShare}>
        <AlbumIcon name="share" className="w-[18px] h-[18px] md:w-5 md:h-5 shrink-0 text-[#7cc7e8]" /> Share album
      </button>
      <button type="button" className={row} disabled={busy} onClick={handleCopy}>
        <AlbumIcon name="link" className="w-[18px] h-[18px] md:w-5 md:h-5 shrink-0 text-[#7cc7e8]" /> Copy link
      </button>
      {album.spotifyUrl && <a className={row} href={album.spotifyUrl} target="_blank" rel="noopener noreferrer" onClick={onClose}>
        <AlbumIcon name="external" className="w-[18px] h-[18px] md:w-5 md:h-5 shrink-0 text-[#7cc7e8]" /> Open in Spotify
      </a>}
      {notice && <div className="mt-3 space-y-2"><p role="alert" className="text-sm text-stone-300">{notice}</p>
        <input aria-label="Album link" readOnly value={url()} onFocus={(e) => e.currentTarget.select()} className="w-full min-w-0" />
      </div>}
    </AlbumDialog>
  );
}
