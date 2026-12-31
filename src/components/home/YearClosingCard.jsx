"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Vinyl from "@/components/yearly/Vinyl";
import { closingYear } from "@/lib/yearReady";
import { primaryButton } from "@/components/ui";

// Only on December 31st: the last hours to log what belongs to this year.
export default function YearClosingCard() {
  const [left, setLeft] = useState(null);

  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    const tick = () => setLeft(closingYear(new Date(), zone));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  if (!left) return null;
  const two = (value) => String(value).padStart(2, "0");
  const clock = [Math.floor(left.seconds / 3600), Math.floor(left.seconds / 60) % 60, left.seconds % 60].map(two).join(":");

  return (
    <section aria-label={`Your ${left.year} closes at midnight`}
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-[#2a3645] bg-[#131e2c] px-4 py-3">
      <Vinyl label={"’" + String(left.year).slice(2)} className="relative w-12 shrink-0" />
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-semibold text-white">Your {left.year} closes at midnight</h2>
        <p className="text-xs text-stone-400">
          <span role="timer" className="font-semibold tabular-nums text-[#7cc7e8]">{clock}</span> left to log today’s records
        </p>
      </div>
      <Link href="/search" className={primaryButton + " w-full sm:w-auto"}>Log an album</Link>
    </section>
  );
}
