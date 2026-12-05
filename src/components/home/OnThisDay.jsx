"use client";

import Image from "next/image";
import Link from "next/link";

// Compact: a row of 48px chips that scrolls sideways.
export default function OnThisDay({ data }) {
  if (!data?.years?.length) return null;

  const { label, years } = data;
  const flat = years.flatMap((block) =>
    (block.items || []).map((item) => ({
      ...item,
      year: block.year,
      yearsAgo: block.yearsAgo,
    }))
  );
  if (!flat.length) return null;

  const shown = flat.slice(0, 8);
  const extra = flat.length - shown.length;

  return (
    <section>
      <div className="flex items-baseline justify-between gap-3 mb-3">
        <h2 className="text-xl font-bold tracking-tight text-[#f0f9ff]">
          On this day
        </h2>
        <p className="text-sm text-stone-400 truncate">
          {label}
          {flat.length === 1 && flat[0].yearsAgo != null && (
            <span>
              {" "}
              ·{" "}
              {flat[0].yearsAgo === 1
                ? "1 year ago"
                : `${flat[0].yearsAgo}y ago`}
            </span>
          )}
        </p>
      </div>

      <div className="flex items-center gap-2.5 min-w-0 overflow-x-auto scrollbar-none -mx-5 px-5 md:mx-0 md:px-0">
        {shown.map((item) => (
          <Link
            key={item.listenId}
            href={`/album/${item.album.id}`}
            title={`${item.album.title}${item.yearsAgo ? ` · ${item.yearsAgo}y ago` : ""}`}
            className="group flex h-12 max-w-[220px] flex-shrink-0 items-center gap-2.5 rounded-[14px] bg-[#131e2c] pr-3 transition-colors hover:bg-[#1f2b3a]"
          >
            <div className="relative h-12 w-12 flex-shrink-0 overflow-hidden rounded-[14px] bg-[#1f2b3a]">
              {item.album.cover ? (
                <Image
                  src={item.album.cover}
                  alt=""
                  fill
                  sizes="48px"
                  className="object-cover"
                  loading="lazy"
                />
              ) : null}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#f0f9ff] truncate group-hover:text-[#7cc7e8] transition-colors">
                {item.album.title}
              </p>
              <p className="text-xs text-stone-400 truncate">
                {item.album.artist}
              </p>
            </div>
          </Link>
        ))}
        {extra > 0 && (
          <span className="flex-shrink-0 px-1 text-sm text-stone-400">
            +{extra}
          </span>
        )}
      </div>
    </section>
  );
}
