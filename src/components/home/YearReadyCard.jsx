"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { api } from "@/lib/api";
import { clientTimeZone } from "@/lib/timezone";
import { announcedYear } from "@/lib/yearReady";
import { primaryButton } from "@/components/ui";
import Vinyl from "@/components/yearly/Vinyl";

const storageKey = (username, year) => `tornamesa:year-ready:${username}:${year}`;
const focus =
  " focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc7e8]";

export default function YearReadyCard({ username }) {
  const [ready, setReady] = useState(null); // { year, listens }

  const [covers, setCovers] = useState([]);

  useEffect(() => {
    setReady(null);
    const year = announcedYear(new Date(), clientTimeZone());
    if (!username || !year) return;
    let watched = false;
    try {
      if (window.localStorage.getItem(storageKey(username, year))) return;
      // Once the story was watched on this device, the card invites to share it.
      watched = !!window.localStorage.getItem(`tornamesa:wrapped-seen:${username.toLowerCase()}:${year}`);
    } catch {
      /* storage blocked: the card can still be shown */
    }
    let cancelled = false;
    // Only announce a year that has something in it.
    api.getYearlyTop(username, { year })
      .then((data) => {
        const listens = Number(data?.summary?.totalListens) || 0;
        if (!cancelled && listens > 0) setReady({ year, listens, watched });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [username]);

  // The background: the most played records on all of Tornamesa, as on the landing page.
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    fetch("/api/stats/popular-albums?limit=24")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled) setCovers((json?.albums || []).filter((album) => album.cover));
      })
      .catch(() => {}); // The card works without them.
    return () => {
      cancelled = true;
    };
  }, [ready]);

  if (!ready) return null;

  const dismiss = () => {
    try {
      window.localStorage.setItem(storageKey(username, ready.year), "1");
    } catch {
      /* it will come back on the next visit */
    }
    setReady(null);
  };

  return (
    <section
      aria-label={`Your ${ready.year} in albums`}
      className="relative overflow-hidden rounded-xl border border-[#7cc7e8]/40 bg-[#131e2c] text-center motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-2 motion-safe:duration-700"
    >
      {covers.length > 0 && <div aria-hidden="true" className="absolute -inset-3 grid grid-cols-4 content-start opacity-75 blur-[5px] sm:grid-cols-8">
        {covers.map((album) => <div key={album.id} className="relative aspect-square">
          <Image src={album.cover} alt="" fill sizes="(min-width: 640px) 130px, 25vw" className="object-cover" />
        </div>)}
      </div>}
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-[#0a0f16]/35 via-[#0a0f16]/70 to-[#0a0f16]/90" />
      <div className="relative flex flex-col items-center px-5 py-7 sm:py-9">
        <Vinyl label={"’" + String(ready.year).slice(2)} className="relative w-20" />
        <p className="mt-4 text-xs font-semibold uppercase tracking-[0.3em] text-[#7cc7e8]">Liner Notes</p>
        <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          {ready.watched ? `Share your ${ready.year}` : `Your ${ready.year} is ready`}
        </h2>
        <p className="mt-2 text-sm text-stone-200">
          {ready.listens.toLocaleString("en")} album {ready.listens === 1 ? "listen" : "listens"},
          {ready.watched ? " ready to send to a friend." : " and the story behind them."}
        </p>
        <Link
          href={`/${encodeURIComponent(username)}/yearly-top?year=${ready.year}`}
          className={primaryButton + " mt-5" + focus}
        >
          {ready.watched ? "Open and share" : "See your year"}
        </Link>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className={"absolute right-2 top-2 h-11 w-11 rounded-full bg-[#0a0f16]/60 text-xl text-stone-200 hover:bg-[#0a0f16] hover:text-white" + focus}
      >
        ×
      </button>
    </section>
  );
}

