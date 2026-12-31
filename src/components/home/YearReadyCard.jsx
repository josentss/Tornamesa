"use client";

import { useEffect, useState } from "react";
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

  useEffect(() => {
    setReady(null);
    const year = announcedYear(new Date(), clientTimeZone());
    if (!username || !year) return;
    try {
      if (window.localStorage.getItem(storageKey(username, year))) return;
    } catch {
      /* storage blocked: the card can still be shown */
    }
    let cancelled = false;
    // Only announce a year that has something in it.
    api.getYearlyTop(username, { year })
      .then((data) => {
        const listens = Number(data?.summary?.totalListens) || 0;
        if (!cancelled && listens > 0) setReady({ year, listens });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [username]);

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
      className="relative overflow-hidden rounded-xl border border-[#7cc7e8]/40 bg-gradient-to-br from-[#183143] to-[#131e2c] p-5 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-2 motion-safe:duration-700 sm:flex sm:items-center sm:gap-5 sm:p-6 sm:pr-20"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3 pr-8 sm:gap-5 sm:pr-0">
        <Vinyl label={"’" + String(ready.year).slice(2)} className="relative w-14 shrink-0 sm:w-24" />
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#7cc7e8]">Liner Notes</p>
          <h2 className="mt-1 text-lg font-bold sm:text-xl tracking-tight text-[#f0f9ff]">
            Your {ready.year} is ready
          </h2>
          <p className="mt-1 text-[15px] text-stone-300">
            {ready.listens.toLocaleString("en")} album {ready.listens === 1 ? "listen" : "listens"},
            and the story behind them.
          </p>
        </div>
      </div>
      <Link
        href={`/${encodeURIComponent(username)}/yearly-top?year=${ready.year}`}
        className={primaryButton + " mt-4 w-full shrink-0 sm:mt-0 sm:w-auto" + focus}
      >
        See your year
      </Link>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className={"absolute right-2 top-2 h-11 w-11 rounded-full text-xl text-stone-400 hover:bg-white/10 hover:text-white" + focus}
      >
        ×
      </button>
    </section>
  );
}

