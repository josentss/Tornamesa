"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { clientTimeZone } from "@/lib/timezone";
import { announcedYear } from "@/lib/yearReady";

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
      className="relative overflow-hidden rounded-2xl border border-[#7cc7e8]/40 bg-[#131e2c] p-5 pr-14 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-6 sm:pr-16"
    >
      <div className="min-w-0">
        <h2 className="text-lg font-bold tracking-tight text-[#f0f9ff] sm:text-xl">
          Your {ready.year} is ready
        </h2>
        <p className="mt-1 text-sm text-stone-400">
          {ready.listens.toLocaleString("en")} album {ready.listens === 1 ? "listen" : "listens"},
          your top records and a Wrapped to share.
        </p>
      </div>
      <Link
        href={`/${encodeURIComponent(username)}/yearly-top?year=${ready.year}`}
        className={"mt-4 inline-block shrink-0 rounded-full bg-[#7cc7e8] px-5 py-2.5 text-sm font-semibold text-[#0a0f16] transition-colors hover:bg-[#a5d8f0] sm:mt-0" + focus}
      >
        See your year
      </Link>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className={"absolute right-2 top-2 h-10 w-10 rounded-full text-xl text-stone-500 hover:bg-white/10 hover:text-white" + focus}
      >
        ×
      </button>
    </section>
  );
}
