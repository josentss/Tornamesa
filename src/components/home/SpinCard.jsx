"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { panel, primaryButton, secondaryButton } from "@/components/ui";
import { buildSpinPool } from "@/lib/spinPool.mjs";

// One album at a time that friends rate highly and you have not logged recently.
// Nothing to suggest, nothing shown.
export default function SpinCard({ feed, friendsReviews, ownHistory }) {
  const pool = useMemo(
    () => buildSpinPool({ feed, friendsReviews, ownHistory }),
    [feed, friendsReviews, ownHistory]
  );
  const [step, setStep] = useState(() => Math.floor(Math.random() * 1000));
  const [turns, setTurns] = useState(0);

  if (pool.length === 0) return null;

  const pick = pool[step % pool.length];
  const href = `/album/${pick.id}`;

  const spin = () => {
    setTurns((t) => t + 1);
    // Always a different album when there is more than one.
    if (pool.length > 1) {
      setStep((s) => s + 1 + Math.floor(Math.random() * (pool.length - 1)));
    }
  };

  const buttons = (
    <>
      <Link href={href} className={primaryButton}>
        Open album
      </Link>
      <button type="button" onClick={spin} className={secondaryButton}>
        Spin again
      </button>
    </>
  );

  return (
    <section aria-labelledby="spin-heading" className="min-w-0">
      <h2
        id="spin-heading"
        className="mb-3 text-xl font-bold tracking-tight text-[#f0f9ff]"
      >
        Spin something new
      </h2>
      <div
        className={`${panel} flex flex-col gap-4 p-4 md:flex-row md:items-center md:gap-6 md:p-5`}
      >
        <div className="flex items-center gap-4 md:contents">
          {/* The cover, with a record peeking out from behind it. */}
          <div className="relative h-[104px] w-[136px] shrink-0 md:h-[132px] md:w-[172px]">
            <div
              aria-hidden="true"
              className="absolute right-0 top-1/2 aspect-square h-[90%] -translate-y-1/2"
            >
              <div
                className="relative h-full w-full rounded-full ring-1 ring-[#2a3645] transition-transform duration-700 ease-out motion-reduce:transition-none"
                style={{
                  transform: `rotate(${turns * 360}deg)`,
                  background:
                    "repeating-radial-gradient(circle, #0a121c 0 2px, #131e2c 2px 3px)",
                }}
              >
                <span className="absolute left-1/2 top-[7%] h-[16%] w-px bg-[#7cc7e8]/50" />
                <span className="absolute left-1/2 top-1/2 h-[28%] w-[28%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#7cc7e8]/80" />
              </div>
            </div>
            <Link
              href={href}
              aria-label={`Open ${pick.title}`}
              className="absolute left-0 top-0 z-10 block aspect-square h-full overflow-hidden rounded-lg bg-[#1f2b3a] shadow-lg shadow-black/40"
            >
              {pick.cover && (
                <Image
                  src={pick.cover}
                  alt=""
                  fill
                  sizes="132px"
                  className="object-cover"
                />
              )}
            </Link>
          </div>

          <div className="min-w-0 flex-1" aria-live="polite">
            <div
              key={pick.id}
              className="animate-in fade-in duration-300 motion-reduce:animate-none"
            >
              <p className="text-[13px] text-stone-400">
                {pick.username ? `@${pick.username} rated it ` : "Rated "}
                <span className="font-semibold text-yellow-400">
                  ★ {pick.rating}
                </span>
              </p>
              <Link
                href={href}
                className="mt-1 block truncate text-base font-semibold text-[#f0f9ff] transition-colors hover:text-[#7cc7e8] md:text-lg"
              >
                {pick.title}
              </Link>
              <p className="truncate text-sm text-stone-400">{pick.artist}</p>
              {pick.text && (
                <div className="mt-2 hidden sm:block">
                  <p className="line-clamp-2 text-sm text-stone-300">
                    “{pick.text}”
                  </p>
                </div>
              )}
            </div>
            <div className="mt-4 hidden gap-2 md:flex">{buttons}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 md:hidden">{buttons}</div>
      </div>
    </section>
  );
}
