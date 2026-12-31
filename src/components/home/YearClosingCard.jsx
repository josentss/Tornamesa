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
  const units = [
    [Math.floor(left.seconds / 3600), "hours"],
    [Math.floor(left.seconds / 60) % 60, "min"],
    [left.seconds % 60, "sec"],
  ];

  return (
    <section aria-label={`Your ${left.year} closes at midnight`}
      className="rounded-xl border border-[#7cc7e8]/40 bg-gradient-to-br from-[#183143] to-[#131e2c] px-5 py-6 text-center">
      <Vinyl label={"’" + String(left.year).slice(2)} className="relative mx-auto w-16" />
      <h2 className="mt-3 text-xl font-extrabold tracking-tight text-white">Your {left.year} closes at midnight</h2>
      <p className="mt-1 text-sm text-stone-300">Log today’s records so they count.</p>
      <div role="timer" className="mt-4 flex justify-center gap-2">
        {units.map(([value, label]) => <div key={label} className="w-20 rounded-[10px] bg-[#0a0f16] py-2">
          <span className="block text-2xl font-extrabold tabular-nums text-[#7cc7e8]">{String(value).padStart(2, "0")}</span>
          <span className="block text-xs text-stone-400">{label}</span>
        </div>)}
      </div>
      <Link href="/search" className={primaryButton + " mt-4"}>Log an album</Link>
    </section>
  );
}
